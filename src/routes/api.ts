import { Router, type Response } from 'express';
import { and, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { checkDatabaseConnection, db, redactDatabaseSecrets } from '../db/index.ts';
import {
  aiConversations,
  aiMemories,
  aiMessages,
  alarmHistory,
  alarms,
  bodyMetrics,
  budgets,
  calendarEvents,
  focusSessions,
  goals,
  habits,
  journalEntries,
  lifeItems,
  notes,
  notifications,
  reminders,
  studySubjects,
  tasks,
  transactions,
  userPreferences,
  workouts,
  type ProposedAiAction,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  aiProvider,
  classifyAiError,
  CONTEXT_LIMITS,
  FALLBACK_AI_MODEL,
  getAiPerformanceStats,
  normalizeMode,
  PRIMARY_AI_MODEL,
  runBackgroundCompaction,
  type AiUserContext,
} from '../lib/ai-provider.ts';
import { healthRouter } from './healthApi.ts';

export const apiRouter = Router();

const activeStreams = new Set<string>();
const completedClientRequests = new Map<
  string,
  { timestamp: number; payload: Record<string, unknown> }
>();

function pruneClientRequestCache(): void {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [key, entry] of completedClientRequests.entries()) {
    if (entry.timestamp < cutoff) {
      completedClientRequests.delete(key);
    }
  }
}

apiRouter.get('/health', async (_req, res) => {
  const dbCheck = await checkDatabaseConnection();
  res.json({
    status: dbCheck.status === 'error' ? 'degraded' : 'ok',
    database: dbCheck.status,
    aiConfigured: Boolean(process.env['GEMINI_API_KEY'] && process.env['GEMINI_API_KEY'] !== 'MY_GEMINI_API_KEY'),
    aiModel: PRIMARY_AI_MODEL,
    fallbackModel: FALLBACK_AI_MODEL,
    streaming: true,
    modes: ['quick', 'smart', 'deep'],
    contextLimits: CONTEXT_LIMITS,
  });
});

apiRouter.use(requireAuth);
apiRouter.use('/health-centre', healthRouter);

apiRouter.get('/ai/metrics', (_req: AuthRequest, res) => {
  res.json({
    ...getAiPerformanceStats(),
    contextLimits: CONTEXT_LIMITS,
  });
});

const AI_CONTEXT_CACHE_TTL_MS = 15_000;
const aiContextCache = new Map<string, { expiresAt: number; value: AiUserContext }>();

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? `${uid}@starkcore.local`;
  const displayName = req.user!.name ?? null;
  const photoUrl = req.user!.picture ?? null;
  return getOrCreateUser(uid, email, displayName, photoUrl);
}

function handleError(res: Response, err: unknown, fallback: string) {
  const safeMsg = redactDatabaseSecrets(err instanceof Error ? err.message : fallback);
  console.error(fallback, safeMsg);
  res.status(500).json({ error: process.env['NODE_ENV'] === 'production' ? fallback : safeMsg });
}

function handleAiError(res: Response, err: unknown, fallback: string) {
  const classified = classifyAiError(err);
  console.error(`${fallback} [${classified.code}]:`, classified.message);
  res.status(classified.status).json({
    error: classified.message,
    code: classified.code,
    retryable: classified.retryable,
  });
}

function sanitizeDayArray(input: unknown): number[] {
  if (!Array.isArray(input)) return [];
  const unique = new Set<number>();
  for (const item of input) {
    const n = Number(item);
    if (Number.isInteger(n) && n >= 0 && n <= 6) unique.add(n);
  }
  return Array.from(unique).sort((a, b) => a - b);
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function advanceReminderIso(currentIso: string, recurring: string, recurrenceDays: number[]): string | null {
  if (!recurring || recurring === 'none') return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(currentIso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const d = new Date(year, month, day, hour, minute, 0, 0);

  if (recurring === 'daily') {
    d.setDate(d.getDate() + 1);
  } else if (recurring === 'weekly') {
    d.setDate(d.getDate() + 7);
  } else if (recurring === 'custom' && recurrenceDays.length > 0) {
    let found = false;
    for (let offset = 1; offset <= 7; offset += 1) {
      const candidate = new Date(d.getTime());
      candidate.setDate(d.getDate() + offset);
      if (recurrenceDays.includes(candidate.getDay())) {
        d.setTime(candidate.getTime());
        found = true;
        break;
      }
    }
    if (!found) return null;
  } else {
    return null;
  }
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

async function buildAiContext(
  userId: number,
  displayName: string,
  options?: { timezone?: string; localNowIso?: string },
): Promise<AiUserContext> {
  const localNow = options?.localNowIso || new Date().toISOString().slice(0, 16);
  const todayDate = localNow.slice(0, 10);
  const tz = options?.timezone || 'UTC';
  const cacheKey = `${userId}:${tz}:${todayDate}`;
  const cached = aiContextCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }

  const [prefsRows, memRows, allTaskRows, remRows, alarmRows, evtRows, habitRows, studyRows] = await Promise.all([
    db.select({ aiPersona: userPreferences.aiPersona }).from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1),
    db.select({ category: aiMemories.category, content: aiMemories.content }).from(aiMemories).where(eq(aiMemories.userId, userId)).orderBy(desc(aiMemories.createdAt)).limit(60),
    db.select({ title: tasks.title, priority: tasks.priority, status: tasks.status, dueDate: tasks.dueDate, dueTime: tasks.dueTime, completedAt: tasks.completedAt }).from(tasks).where(eq(tasks.userId, userId)).limit(120),
    db.select({ title: reminders.title, remindAt: reminders.remindAt, recurring: reminders.recurring }).from(reminders).where(and(eq(reminders.userId, userId), eq(reminders.isCompleted, false))).limit(40),
    db.select({ label: alarms.label, hour: alarms.hour, minute: alarms.minute, repeatDays: alarms.repeatDays, enabled: alarms.enabled, sound: alarms.sound }).from(alarms).where(eq(alarms.userId, userId)).limit(25),
    db.select({ title: calendarEvents.title, eventDate: calendarEvents.eventDate, startTime: calendarEvents.startTime }).from(calendarEvents).where(eq(calendarEvents.userId, userId)).orderBy(calendarEvents.eventDate).limit(40),
    db.select({ title: habits.title, streak: habits.streak }).from(habits).where(eq(habits.userId, userId)).limit(30),
    db.select({ title: studySubjects.title, progressPercent: studySubjects.progressPercent }).from(studySubjects).where(eq(studySubjects.userId, userId)).limit(30),
  ]);

  const weekAgo = new Date(Date.now() - 7 * 86400000);

  const pendingTasks = allTaskRows.filter((t) => t.status !== 'completed');
  const pendingTasksToday = pendingTasks.filter((t) => t.dueDate === todayDate);
  const tasksCompletedToday = allTaskRows.filter((t) => {
    if (t.status !== 'completed' || !t.completedAt) return false;
    return t.completedAt.toISOString().slice(0, 10) === todayDate;
  }).length;
  const tasksCompletedThisWeek = allTaskRows.filter((t) => {
    if (t.status !== 'completed' || !t.completedAt) return false;
    return t.completedAt >= weekAgo;
  }).length;

  const overdueReminders = remRows.filter((r) => r.remindAt < localNow);
  const upcomingReminders = remRows
    .filter((r) => r.remindAt >= localNow)
    .sort((a, b) => a.remindAt.localeCompare(b.remindAt));

  const value: AiUserContext = {
    displayName,
    persona: prefsRows[0]?.aiPersona ?? 'jarvis',
    timezone: tz,
    tasksCompletedToday,
    tasksCompletedThisWeek,
    pendingTasksToday: pendingTasksToday.map((t) => ({
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
    })),
    memories: memRows.map((m) => ({ category: m.category, content: m.content })),
    pendingTasks: pendingTasks.map((t) => ({
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
    })),
    upcomingReminders: upcomingReminders.map((r) => ({
      title: r.title,
      remindAt: r.remindAt,
      recurring: r.recurring,
    })),
    overdueReminders: overdueReminders.map((r) => ({ title: r.title, remindAt: r.remindAt })),
    alarms: alarmRows.map((a) => ({
      label: a.label,
      hour: a.hour,
      minute: a.minute,
      repeatDays: Array.isArray(a.repeatDays) ? a.repeatDays : [],
      enabled: a.enabled,
      sound: a.sound,
    })),
    todayEvents: evtRows.map((e) => ({ title: e.title, eventDate: e.eventDate, startTime: e.startTime })),
    activeHabits: habitRows.map((h) => ({ title: h.title, streak: h.streak })),
    studySubjects: studyRows.map((s) => ({ title: s.title, progressPercent: s.progressPercent })),
  };

  aiContextCache.set(cacheKey, { expiresAt: Date.now() + AI_CONTEXT_CACHE_TTL_MS, value });
  return value;
}

// --- User Profile, Preferences & Export ---
apiRouter.get('/me', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const prefs = await db.select().from(userPreferences).where(eq(userPreferences.userId, user.id)).limit(1);
    res.json({ user, preferences: prefs[0] });
  } catch (err) {
    handleError(res, err, 'Failed to load profile');
  }
});

apiRouter.patch('/me/preferences', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['aiPersona'] === 'string') updates['aiPersona'] = body['aiPersona'];
    if (typeof body['voiceEnabled'] === 'boolean') updates['voiceEnabled'] = body['voiceEnabled'];
    if (typeof body['voiceRate'] === 'number') updates['voiceRate'] = body['voiceRate'];
    if (typeof body['themeAccent'] === 'string') updates['themeAccent'] = body['themeAccent'];
    if (typeof body['notificationsEnabled'] === 'boolean') updates['notificationsEnabled'] = body['notificationsEnabled'];
    if (typeof body['briefingTime'] === 'string') updates['briefingTime'] = body['briefingTime'];
    if (body['characterArtOverrides'] && typeof body['characterArtOverrides'] === 'object') {
      updates['characterArtOverrides'] = body['characterArtOverrides'];
    }

    const updated = await db
      .update(userPreferences)
      .set(updates)
      .where(eq(userPreferences.userId, user.id))
      .returning();
    res.json({ preferences: updated[0] });
  } catch (err) {
    handleError(res, err, 'Failed to update preferences');
  }
});

apiRouter.get('/me/export', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [
      userTasks,
      userReminders,
      userAlarms,
      userAlarmHistory,
      userEvents,
      userHabits,
      userGoals,
      userWorkouts,
      userMetrics,
      userTransactions,
      userNotes,
      userJournal,
      userStudy,
      userMemories,
      userLife,
    ] = await Promise.all([
      db.select().from(tasks).where(eq(tasks.userId, user.id)),
      db.select().from(reminders).where(eq(reminders.userId, user.id)),
      db.select().from(alarms).where(eq(alarms.userId, user.id)),
      db.select().from(alarmHistory).where(eq(alarmHistory.userId, user.id)),
      db.select().from(calendarEvents).where(eq(calendarEvents.userId, user.id)),
      db.select().from(habits).where(eq(habits.userId, user.id)),
      db.select().from(goals).where(eq(goals.userId, user.id)),
      db.select().from(workouts).where(eq(workouts.userId, user.id)),
      db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, user.id)),
      db.select().from(transactions).where(eq(transactions.userId, user.id)),
      db.select().from(notes).where(eq(notes.userId, user.id)),
      db.select().from(journalEntries).where(eq(journalEntries.userId, user.id)),
      db.select().from(studySubjects).where(eq(studySubjects.userId, user.id)),
      db.select().from(aiMemories).where(eq(aiMemories.userId, user.id)),
      db.select().from(lifeItems).where(eq(lifeItems.userId, user.id)),
    ]);

    res.json({
      exportedAt: new Date().toISOString(),
      user: { email: user.email, displayName: user.displayName },
      tasks: userTasks,
      reminders: userReminders,
      alarms: userAlarms,
      alarmHistory: userAlarmHistory,
      calendarEvents: userEvents,
      habits: userHabits,
      goals: userGoals,
      workouts: userWorkouts,
      bodyMetrics: userMetrics,
      transactions: userTransactions,
      notes: userNotes,
      journalEntries: userJournal,
      studySubjects: userStudy,
      aiMemories: userMemories,
      lifeItems: userLife,
    });
  } catch (err) {
    handleError(res, err, 'Failed to export user data');
  }
});

// --- Dashboard Aggregator ---
apiRouter.get('/dashboard', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [
      prefsRows,
      userTasks,
      userReminders,
      userAlarms,
      userAlarmHistory,
      userEvents,
      userHabits,
      userGoals,
      userFocus,
      userWorkouts,
      userMetrics,
      userTransactions,
      userBudgets,
      userNotes,
      userJournal,
      userStudy,
      userNotifications,
      userMemories,
      userLife,
    ] = await Promise.all([
      db.select().from(userPreferences).where(eq(userPreferences.userId, user.id)).limit(1),
      db.select().from(tasks).where(eq(tasks.userId, user.id)).orderBy(desc(tasks.createdAt)),
      db.select().from(reminders).where(eq(reminders.userId, user.id)).orderBy(reminders.remindAt),
      db.select().from(alarms).where(eq(alarms.userId, user.id)).orderBy(alarms.hour, alarms.minute),
      db.select().from(alarmHistory).where(eq(alarmHistory.userId, user.id)).orderBy(desc(alarmHistory.triggeredAt)).limit(50),
      db.select().from(calendarEvents).where(eq(calendarEvents.userId, user.id)).orderBy(calendarEvents.eventDate),
      db.select().from(habits).where(eq(habits.userId, user.id)).orderBy(desc(habits.createdAt)),
      db.select().from(goals).where(eq(goals.userId, user.id)).orderBy(desc(goals.createdAt)),
      db.select().from(focusSessions).where(eq(focusSessions.userId, user.id)).orderBy(desc(focusSessions.completedAt)),
      db.select().from(workouts).where(eq(workouts.userId, user.id)).orderBy(desc(workouts.workoutDate)),
      db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, user.id)).orderBy(desc(bodyMetrics.recordedDate)),
      db.select().from(transactions).where(eq(transactions.userId, user.id)).orderBy(desc(transactions.txDate)),
      db.select().from(budgets).where(eq(budgets.userId, user.id)),
      db.select().from(notes).where(eq(notes.userId, user.id)).orderBy(desc(notes.isPinned), desc(notes.updatedAt)),
      db.select().from(journalEntries).where(eq(journalEntries.userId, user.id)).orderBy(desc(journalEntries.entryDate), desc(journalEntries.createdAt)),
      db.select().from(studySubjects).where(eq(studySubjects.userId, user.id)).orderBy(desc(studySubjects.createdAt)),
      db.select().from(notifications).where(eq(notifications.userId, user.id)).orderBy(desc(notifications.createdAt)),
      db.select().from(aiMemories).where(eq(aiMemories.userId, user.id)).orderBy(desc(aiMemories.createdAt)),
      db.select().from(lifeItems).where(eq(lifeItems.userId, user.id)).orderBy(desc(lifeItems.createdAt)),
    ]);

    res.json({
      user,
      preferences: prefsRows[0],
      tasks: userTasks,
      reminders: userReminders,
      alarms: userAlarms,
      alarmHistory: userAlarmHistory,
      calendarEvents: userEvents,
      habits: userHabits,
      goals: userGoals,
      focusSessions: userFocus,
      workouts: userWorkouts,
      bodyMetrics: userMetrics,
      transactions: userTransactions,
      budgets: userBudgets,
      notes: userNotes,
      journalEntries: userJournal,
      studySubjects: userStudy,
      notifications: userNotifications,
      aiMemories: userMemories,
      lifeItems: userLife,
    });
  } catch (err) {
    handleError(res, err, 'Failed to fetch dashboard state');
  }
});

// --- Tasks ---
apiRouter.post('/tasks', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, description, priority, category, dueDate, dueTime, recurring } = req.body as Record<string, string>;
    if (!title?.trim()) {
      res.status(400).json({ error: 'Task title is required' });
      return;
    }
    const [created] = await db
      .insert(tasks)
      .values({
        userId: user.id,
        title: title.trim(),
        description: description?.trim() ?? '',
        priority: priority || 'medium',
        category: category || 'mission',
        dueDate: dueDate || null,
        dueTime: dueTime || null,
        recurring: recurring || 'none',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create task');
  }
});

apiRouter.patch('/tasks/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (typeof body['title'] === 'string') updates['title'] = body['title'].trim();
    if (typeof body['description'] === 'string') updates['description'] = body['description'];
    if (typeof body['priority'] === 'string') updates['priority'] = body['priority'];
    if (typeof body['category'] === 'string') updates['category'] = body['category'];
    if (typeof body['status'] === 'string') {
      updates['status'] = body['status'];
      updates['completedAt'] = body['status'] === 'completed' ? new Date() : null;
    }
    if (body['dueDate'] !== undefined) updates['dueDate'] = body['dueDate'];
    if (body['dueTime'] !== undefined) updates['dueTime'] = body['dueTime'];
    if (typeof body['recurring'] === 'string') updates['recurring'] = body['recurring'];
    updates['updatedAt'] = new Date();

    const [updated] = await db
      .update(tasks)
      .set(updates)
      .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Task not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update task');
  }
});

apiRouter.delete('/tasks/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete task');
  }
});

// --- Stark Alarms ---
apiRouter.post('/alarms', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const label = typeof body['label'] === 'string' && body['label'].trim() ? body['label'].trim() : 'Stark Alarm';
    const hour = Math.max(0, Math.min(23, Math.round(Number(body['hour']))));
    const minute = Math.max(0, Math.min(59, Math.round(Number(body['minute']))));
    if (Number.isNaN(hour) || Number.isNaN(minute)) {
      res.status(400).json({ error: 'Valid hour (0-23) and minute (0-59) are required' });
      return;
    }
    const [created] = await db
      .insert(alarms)
      .values({
        userId: user.id,
        label,
        hour,
        minute,
        repeatDays: sanitizeDayArray(body['repeatDays']),
        sound: typeof body['sound'] === 'string' ? body['sound'] : 'arc_chime',
        timezone: typeof body['timezone'] === 'string' && body['timezone'].trim() ? body['timezone'].trim() : 'UTC',
        enabled: body['enabled'] !== false,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create alarm');
  }
});

apiRouter.patch('/alarms/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['label'] === 'string' && body['label'].trim()) updates['label'] = body['label'].trim();
    if (body['hour'] !== undefined) updates['hour'] = Math.max(0, Math.min(23, Math.round(Number(body['hour']) || 0)));
    if (body['minute'] !== undefined) updates['minute'] = Math.max(0, Math.min(59, Math.round(Number(body['minute']) || 0)));
    if (body['repeatDays'] !== undefined) updates['repeatDays'] = sanitizeDayArray(body['repeatDays']);
    if (typeof body['sound'] === 'string') updates['sound'] = body['sound'];
    if (typeof body['timezone'] === 'string' && body['timezone'].trim()) updates['timezone'] = body['timezone'].trim();
    if (typeof body['enabled'] === 'boolean') updates['enabled'] = body['enabled'];
    if (body['snoozeUntil'] !== undefined) updates['snoozeUntil'] = body['snoozeUntil'] ? String(body['snoozeUntil']) : null;
    if (body['lastTriggeredKey'] !== undefined) updates['lastTriggeredKey'] = body['lastTriggeredKey'] ? String(body['lastTriggeredKey']) : null;

    const [updated] = await db
      .update(alarms)
      .set(updates)
      .where(and(eq(alarms.id, id), eq(alarms.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Alarm not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update alarm');
  }
});

apiRouter.post('/alarms/:id/log', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const eventType = typeof body['eventType'] === 'string' ? body['eventType'] : 'triggered';
    const [existing] = await db
      .select()
      .from(alarms)
      .where(and(eq(alarms.id, id), eq(alarms.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Alarm not found' });
      return;
    }

    const alarmUpdates: Record<string, unknown> = { updatedAt: new Date() };
    if (body['snoozeUntil'] !== undefined) alarmUpdates['snoozeUntil'] = body['snoozeUntil'] ? String(body['snoozeUntil']) : null;
    if (body['lastTriggeredKey'] !== undefined) alarmUpdates['lastTriggeredKey'] = body['lastTriggeredKey'] ? String(body['lastTriggeredKey']) : null;
    if (typeof body['enabled'] === 'boolean') alarmUpdates['enabled'] = body['enabled'];

    const [updatedAlarm] = await db
      .update(alarms)
      .set(alarmUpdates)
      .where(eq(alarms.id, id))
      .returning();

    const [historyEntry] = await db
      .insert(alarmHistory)
      .values({
        userId: user.id,
        alarmId: existing.id,
        label: existing.label,
        eventType: ['triggered', 'snoozed', 'dismissed'].includes(eventType) ? eventType : 'triggered',
      })
      .returning();

    if (eventType === 'triggered') {
      await db.insert(notifications).values({
        userId: user.id,
        title: 'Stark Alarm Triggered',
        message: `${existing.label} (${pad2(existing.hour)}:${pad2(existing.minute)})`,
        type: 'alarm',
      });
    }

    res.status(201).json({ alarm: updatedAlarm, historyEntry });
  } catch (err) {
    handleError(res, err, 'Failed to log alarm event');
  }
});

apiRouter.delete('/alarms/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(alarms).where(and(eq(alarms.id, id), eq(alarms.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete alarm');
  }
});

// --- Reminders ---
apiRouter.post('/reminders', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const title = typeof body['title'] === 'string' ? body['title'].trim() : '';
    const remindAt = typeof body['remindAt'] === 'string' ? body['remindAt'].trim() : '';
    if (!title || !remindAt) {
      res.status(400).json({ error: 'Reminder title and remindAt time are required' });
      return;
    }
    const [created] = await db
      .insert(reminders)
      .values({
        userId: user.id,
        title,
        description: typeof body['description'] === 'string' ? body['description'].trim() : '',
        remindAt,
        recurring: typeof body['recurring'] === 'string' ? body['recurring'] : 'none',
        recurrenceDays: sanitizeDayArray(body['recurrenceDays']),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create reminder');
  }
});

apiRouter.patch('/reminders/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['isCompleted'] === 'boolean') updates['isCompleted'] = body['isCompleted'];
    if (typeof body['isTriggered'] === 'boolean') updates['isTriggered'] = body['isTriggered'];
    if (typeof body['title'] === 'string' && body['title'].trim()) updates['title'] = body['title'].trim();
    if (typeof body['description'] === 'string') updates['description'] = body['description'].trim();
    if (typeof body['remindAt'] === 'string' && body['remindAt'].trim()) {
      updates['remindAt'] = body['remindAt'].trim();
      if (body['isTriggered'] === undefined) updates['isTriggered'] = false;
    }
    if (typeof body['recurring'] === 'string') updates['recurring'] = body['recurring'];
    if (body['recurrenceDays'] !== undefined) updates['recurrenceDays'] = sanitizeDayArray(body['recurrenceDays']);

    const [updated] = await db
      .update(reminders)
      .set(updates)
      .where(and(eq(reminders.id, id), eq(reminders.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Reminder not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update reminder');
  }
});

apiRouter.post('/reminders/check-due', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nowIso =
      typeof body['localNowIso'] === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(body['localNowIso'])
        ? body['localNowIso'].slice(0, 16)
        : new Date().toISOString().slice(0, 16);

    const pending = await db
      .select()
      .from(reminders)
      .where(and(eq(reminders.userId, user.id), eq(reminders.isCompleted, false), eq(reminders.isTriggered, false)));

    const due = pending.filter((r) => r.remindAt <= nowIso);
    const createdNotifications = [];
    const updatedReminders = [];

    for (const r of due) {
      const nextIso = advanceReminderIso(
        r.remindAt,
        r.recurring,
        Array.isArray(r.recurrenceDays) ? r.recurrenceDays : [],
      );
      const [updatedRem] = await db
        .update(reminders)
        .set(
          nextIso
            ? { remindAt: nextIso, isTriggered: false, updatedAt: new Date() }
            : { isTriggered: true, updatedAt: new Date() },
        )
        .where(eq(reminders.id, r.id))
        .returning();
      if (updatedRem) updatedReminders.push(updatedRem);

      const [notif] = await db
        .insert(notifications)
        .values({
          userId: user.id,
          title: r.recurring !== 'none' ? 'Recurring Reminder' : 'Scheduled Reminder',
          message: r.description ? `${r.title} — ${r.description}` : r.title,
          type: 'reminder',
        })
        .returning();
      createdNotifications.push(notif);
    }
    res.json({ triggered: createdNotifications, updatedReminders });
  } catch (err) {
    handleError(res, err, 'Failed to check reminders');
  }
});

apiRouter.delete('/reminders/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(reminders).where(and(eq(reminders.id, id), eq(reminders.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete reminder');
  }
});

// --- Calendar Events ---
apiRouter.post('/events', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, eventDate, startTime, endTime, category, notes: evtNotes } = req.body as Record<string, string>;
    if (!title?.trim() || !eventDate?.trim() || !startTime?.trim()) {
      res.status(400).json({ error: 'Title, date, and start time are required' });
      return;
    }
    const [created] = await db
      .insert(calendarEvents)
      .values({
        userId: user.id,
        title: title.trim(),
        eventDate,
        startTime,
        endTime: endTime || null,
        category: category || 'command',
        notes: evtNotes || '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create event');
  }
});

apiRouter.patch('/events/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['title'] === 'string' && body['title'].trim()) updates['title'] = body['title'].trim();
    if (typeof body['eventDate'] === 'string') updates['eventDate'] = body['eventDate'];
    if (typeof body['startTime'] === 'string') updates['startTime'] = body['startTime'];
    if (body['endTime'] !== undefined) updates['endTime'] = body['endTime'] || null;
    if (typeof body['category'] === 'string') updates['category'] = body['category'];
    if (typeof body['notes'] === 'string') updates['notes'] = body['notes'];

    const [updated] = await db
      .update(calendarEvents)
      .set(updates)
      .where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update event');
  }
});

apiRouter.delete('/events/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(calendarEvents).where(and(eq(calendarEvents.id, id), eq(calendarEvents.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete event');
  }
});

// --- Habits & Goals (Discipline) ---
apiRouter.post('/habits', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, frequency } = req.body as Record<string, string>;
    if (!title?.trim()) {
      res.status(400).json({ error: 'Habit title is required' });
      return;
    }
    const [created] = await db
      .insert(habits)
      .values({
        userId: user.id,
        title: title.trim(),
        frequency: frequency || 'daily',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create habit');
  }
});

apiRouter.post('/habits/:id/checkin', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const today = new Date().toISOString().slice(0, 10);
    const [existing] = await db
      .select()
      .from(habits)
      .where(and(eq(habits.id, id), eq(habits.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Habit not found' });
      return;
    }
    if (existing.lastCompletedDate === today) {
      res.json(existing);
      return;
    }
    const newStreak = existing.streak + 1;
    const [updated] = await db
      .update(habits)
      .set({
        streak: newStreak,
        bestStreak: Math.max(existing.bestStreak, newStreak),
        totalCompletions: existing.totalCompletions + 1,
        lastCompletedDate: today,
      })
      .where(eq(habits.id, id))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to check in habit');
  }
});

apiRouter.delete('/habits/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(habits).where(and(eq(habits.id, id), eq(habits.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete habit');
  }
});

apiRouter.post('/goals', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, domain, targetValue, currentValue, unit, deadline } = req.body as Record<string, unknown>;
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Goal title is required' });
      return;
    }
    const [created] = await db
      .insert(goals)
      .values({
        userId: user.id,
        title: title.trim(),
        domain: typeof domain === 'string' ? domain : 'discipline',
        targetValue: Number(targetValue) || 100,
        currentValue: Number(currentValue) || 0,
        unit: typeof unit === 'string' ? unit : '%',
        deadline: typeof deadline === 'string' ? deadline : null,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create goal');
  }
});

apiRouter.patch('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (body['currentValue'] !== undefined) updates['currentValue'] = Number(body['currentValue']);
    if (typeof body['status'] === 'string') updates['status'] = body['status'];
    const [updated] = await db
      .update(goals)
      .set(updates)
      .where(and(eq(goals.id, id), eq(goals.userId, user.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update goal');
  }
});

apiRouter.delete('/goals/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(goals).where(and(eq(goals.id, id), eq(goals.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete goal');
  }
});

// --- Focus Sessions ---
apiRouter.post('/focus', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { taskTitle, durationMinutes, mode } = req.body as Record<string, unknown>;
    const [created] = await db
      .insert(focusSessions)
      .values({
        userId: user.id,
        taskTitle: typeof taskTitle === 'string' && taskTitle.trim() ? taskTitle.trim() : 'Deep Focus Block',
        durationMinutes: Number(durationMinutes) || 25,
        mode: typeof mode === 'string' ? mode : 'pomodoro',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log focus session');
  }
});

// --- Gamma Fitness Lab ---
apiRouter.post('/workouts', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, workoutDate, durationMinutes, exercises, notes: wNotes } = req.body as Record<string, unknown>;
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Workout title is required' });
      return;
    }
    const [created] = await db
      .insert(workouts)
      .values({
        userId: user.id,
        title: title.trim(),
        workoutDate: typeof workoutDate === 'string' ? workoutDate : new Date().toISOString().slice(0, 10),
        durationMinutes: Number(durationMinutes) || 45,
        exercises: Array.isArray(exercises) ? exercises : [],
        notes: typeof wNotes === 'string' ? wNotes : '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save workout');
  }
});

apiRouter.delete('/workouts/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(workouts).where(and(eq(workouts.id, id), eq(workouts.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete workout');
  }
});

apiRouter.post('/metrics', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { recordedDate, weightKg, calories, proteinGrams, waterLiters } = req.body as Record<string, unknown>;
    const [created] = await db
      .insert(bodyMetrics)
      .values({
        userId: user.id,
        recordedDate: typeof recordedDate === 'string' ? recordedDate : new Date().toISOString().slice(0, 10),
        weightKg: weightKg !== undefined && weightKg !== '' ? Number(weightKg) : null,
        calories: calories !== undefined && calories !== '' ? Number(calories) : null,
        proteinGrams: proteinGrams !== undefined && proteinGrams !== '' ? Number(proteinGrams) : null,
        waterLiters: waterLiters !== undefined && waterLiters !== '' ? Number(waterLiters) : null,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log body metric');
  }
});

// --- Stark Industries Finance ---
apiRouter.post('/transactions', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { type, amount, category, description, txDate } = req.body as Record<string, unknown>;
    if (!amount || Number(amount) <= 0 || typeof description !== 'string' || !description.trim()) {
      res.status(400).json({ error: 'Valid amount and description are required' });
      return;
    }
    const [created] = await db
      .insert(transactions)
      .values({
        userId: user.id,
        type: type === 'income' ? 'income' : 'expense',
        amount: Number(amount),
        category: typeof category === 'string' ? category : 'Operations',
        description: description.trim(),
        txDate: typeof txDate === 'string' ? txDate : new Date().toISOString().slice(0, 10),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to add transaction');
  }
});

apiRouter.delete('/transactions/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(transactions).where(and(eq(transactions.id, id), eq(transactions.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete transaction');
  }
});

apiRouter.post('/budgets', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { category, monthlyLimit } = req.body as Record<string, unknown>;
    if (typeof category !== 'string' || !category.trim() || !monthlyLimit) {
      res.status(400).json({ error: 'Category and monthly limit are required' });
      return;
    }
    const [created] = await db
      .insert(budgets)
      .values({
        userId: user.id,
        category: category.trim(),
        monthlyLimit: Number(monthlyLimit),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save budget');
  }
});

apiRouter.delete('/budgets/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(budgets).where(and(eq(budgets.id, id), eq(budgets.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete budget');
  }
});

// --- Intelligence Notes & Links ---
apiRouter.post('/notes', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, content, tags, sourceUrl, kind } = req.body as Record<string, string>;
    if (!title?.trim() || !content?.trim()) {
      res.status(400).json({ error: 'Title and content are required' });
      return;
    }
    const [created] = await db
      .insert(notes)
      .values({
        userId: user.id,
        title: title.trim(),
        content: content.trim(),
        tags: tags ?? '',
        sourceUrl: sourceUrl || null,
        kind: kind || 'note',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save note');
  }
});

apiRouter.patch('/notes/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['title'] === 'string' && body['title'].trim()) updates['title'] = body['title'].trim();
    if (typeof body['content'] === 'string') updates['content'] = body['content'].trim();
    if (typeof body['tags'] === 'string') updates['tags'] = body['tags'];
    if (body['sourceUrl'] !== undefined) updates['sourceUrl'] = body['sourceUrl'] || null;
    if (typeof body['kind'] === 'string') updates['kind'] = body['kind'];
    if (typeof body['isPinned'] === 'boolean') updates['isPinned'] = body['isPinned'];

    const [updated] = await db
      .update(notes)
      .set(updates)
      .where(and(eq(notes.id, id), eq(notes.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Note not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update note');
  }
});

apiRouter.delete('/notes/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(notes).where(and(eq(notes.id, id), eq(notes.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete note');
  }
});

// --- Personal Journal ---
apiRouter.post('/journal', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { entryDate, title, content, mood, isPrivate } = req.body as Record<string, unknown>;
    if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Journal title and entry text are required' });
      return;
    }
    const [created] = await db
      .insert(journalEntries)
      .values({
        userId: user.id,
        entryDate: typeof entryDate === 'string' ? entryDate : new Date().toISOString().slice(0, 10),
        title: title.trim(),
        content: content.trim(),
        mood: typeof mood === 'string' ? mood : 'focused',
        isPrivate: typeof isPrivate === 'boolean' ? isPrivate : true,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save journal entry');
  }
});

apiRouter.patch('/journal/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (typeof body['title'] === 'string' && body['title'].trim()) updates['title'] = body['title'].trim();
    if (typeof body['content'] === 'string') updates['content'] = body['content'].trim();
    if (typeof body['mood'] === 'string') updates['mood'] = body['mood'];
    if (typeof body['entryDate'] === 'string') updates['entryDate'] = body['entryDate'];

    const [updated] = await db
      .update(journalEntries)
      .set(updates)
      .where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Journal entry not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update journal entry');
  }
});

apiRouter.delete('/journal/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(journalEntries).where(and(eq(journalEntries.id, id), eq(journalEntries.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete journal entry');
  }
});

// --- Knowledge Centre (Study Subjects) ---
apiRouter.post('/study', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title, roadmap, progressPercent, hoursLogged, notes: sNotes } = req.body as Record<string, unknown>;
    if (typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Subject title is required' });
      return;
    }
    const [created] = await db
      .insert(studySubjects)
      .values({
        userId: user.id,
        title: title.trim(),
        roadmap: typeof roadmap === 'string' ? roadmap : '',
        progressPercent: Number(progressPercent) || 0,
        hoursLogged: Number(hoursLogged) || 0,
        notes: typeof sNotes === 'string' ? sNotes : '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create study subject');
  }
});

apiRouter.patch('/study/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (typeof body['title'] === 'string' && body['title'].trim()) updates['title'] = body['title'].trim();
    if (body['progressPercent'] !== undefined) updates['progressPercent'] = Number(body['progressPercent']);
    if (body['hoursLogged'] !== undefined) updates['hoursLogged'] = Number(body['hoursLogged']);
    if (typeof body['roadmap'] === 'string') updates['roadmap'] = body['roadmap'];
    if (typeof body['notes'] === 'string') updates['notes'] = body['notes'];

    const [updated] = await db
      .update(studySubjects)
      .set(updates)
      .where(and(eq(studySubjects.id, id), eq(studySubjects.userId, user.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update study subject');
  }
});

apiRouter.delete('/study/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(studySubjects).where(and(eq(studySubjects.id, id), eq(studySubjects.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete study subject');
  }
});

// --- Notifications ---
apiRouter.patch('/notifications/:id/read', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const [updated] = await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, user.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update notification');
  }
});

apiRouter.post('/notifications/read-all', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, user.id));
    res.json({ updated: true });
  } catch (err) {
    handleError(res, err, 'Failed to mark notifications read');
  }
});

// --- Additional Life Utilities (Birthdays, Shopping, Travel, Emergency, Documents) ---
apiRouter.post('/life-items', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { module, title, subtitle, metaDate, details } = req.body as Record<string, unknown>;
    if (typeof module !== 'string' || typeof title !== 'string' || !title.trim()) {
      res.status(400).json({ error: 'Module and title are required' });
      return;
    }
    const [created] = await db
      .insert(lifeItems)
      .values({
        userId: user.id,
        module,
        title: title.trim(),
        subtitle: typeof subtitle === 'string' ? subtitle : '',
        metaDate: typeof metaDate === 'string' ? metaDate : null,
        details: details && typeof details === 'object' ? (details as Record<string, string>) : {},
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create item');
  }
});

apiRouter.patch('/life-items/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const [updated] = await db
      .update(lifeItems)
      .set({ isDone: Boolean(body['isDone']) })
      .where(and(eq(lifeItems.id, id), eq(lifeItems.userId, user.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to toggle item');
  }
});

apiRouter.delete('/life-items/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(lifeItems).where(and(eq(lifeItems.id, id), eq(lifeItems.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete item');
  }
});

// --- AI Memories ---
apiRouter.post('/ai/memories', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { category, content } = req.body as Record<string, string>;
    if (!content?.trim()) {
      res.status(400).json({ error: 'Memory content is required' });
      return;
    }
    const [created] = await db
      .insert(aiMemories)
      .values({
        userId: user.id,
        category: category || 'preference',
        content: content.trim(),
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save AI memory');
  }
});

apiRouter.patch('/ai/memories/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const { category, content } = req.body as Record<string, string>;
    const [updated] = await db
      .update(aiMemories)
      .set({
        ...(category ? { category } : {}),
        ...(content ? { content: content.trim() } : {}),
      })
      .where(and(eq(aiMemories.id, id), eq(aiMemories.userId, user.id)))
      .returning();
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update AI memory');
  }
});

apiRouter.delete('/ai/memories', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    await db.delete(aiMemories).where(eq(aiMemories.userId, user.id));
    res.json({ cleared: true });
  } catch (err) {
    handleError(res, err, 'Failed to clear AI memories');
  }
});

apiRouter.delete('/ai/memories/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(aiMemories).where(and(eq(aiMemories.id, id), eq(aiMemories.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete AI memory');
  }
});

// --- AI Conversations & Chat ---
apiRouter.get('/ai/conversations', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const query = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

    let matchedIds: number[] | null = null;
    if (query) {
      const pattern = `%${query}%`;
      const [titleMatches, msgMatches] = await Promise.all([
        db
          .select({ id: aiConversations.id })
          .from(aiConversations)
          .where(and(eq(aiConversations.userId, user.id), ilike(aiConversations.title, pattern))),
        db
          .selectDistinct({ conversationId: aiMessages.conversationId })
          .from(aiMessages)
          .where(and(eq(aiMessages.userId, user.id), ilike(aiMessages.content, pattern))),
      ]);
      const idSet = new Set<number>([
        ...titleMatches.map((r) => r.id),
        ...msgMatches.map((r) => r.conversationId),
      ]);
      matchedIds = Array.from(idSet);
      if (matchedIds.length === 0) {
        res.json({ conversations: [] });
        return;
      }
    }

    const convos = await db
      .select()
      .from(aiConversations)
      .where(
        matchedIds
          ? and(eq(aiConversations.userId, user.id), inArray(aiConversations.id, matchedIds))
          : eq(aiConversations.userId, user.id),
      )
      .orderBy(desc(aiConversations.updatedAt), desc(aiConversations.id));

    const statsRows = convos.length > 0
      ? await db
          .select({
            conversationId: aiMessages.conversationId,
            messageCount: sql<number>`count(*)::int`,
          })
          .from(aiMessages)
          .where(
            and(
              eq(aiMessages.userId, user.id),
              inArray(aiMessages.conversationId, convos.map((c) => c.id)),
            ),
          )
          .groupBy(aiMessages.conversationId)
      : [];

    const countMap = new Map<number, number>();
    for (const row of statsRows) {
      countMap.set(row.conversationId, Number(row.messageCount) || 0);
    }

    res.json({
      conversations: convos.map((c) => ({
        id: c.id,
        title: c.title,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        messageCount: countMap.get(c.id) ?? 0,
        hasSummary: Boolean(c.contextSummary && c.contextSummary.trim()),
      })),
    });
  } catch (err) {
    handleError(res, err, 'Failed to fetch conversations');
  }
});

apiRouter.post('/ai/conversations', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const { title } = req.body as { title?: string };
    const [convo] = await db
      .insert(aiConversations)
      .values({
        userId: user.id,
        title: title?.trim() || 'New JARVIS Session',
      })
      .returning();
    res.status(201).json({
      ...convo,
      messageCount: 0,
      hasSummary: false,
    });
  } catch (err) {
    handleError(res, err, 'Failed to create conversation');
  }
});

apiRouter.patch('/ai/conversations/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const { title } = req.body as { title?: string };
    const trimmed = title?.trim();
    if (!trimmed) {
      res.status(400).json({ error: 'Conversation title is required' });
      return;
    }
    const [updated] = await db
      .update(aiConversations)
      .set({ title: trimmed.slice(0, 120), updatedAt: new Date() })
      .where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to rename conversation');
  }
});

apiRouter.delete('/ai/conversations/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(aiConversations).where(and(eq(aiConversations.id, id), eq(aiConversations.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete conversation');
  }
});

apiRouter.get('/ai/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const conversationId = Number(req.params['id']);
    const msgs = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, conversationId), eq(aiMessages.userId, user.id)))
      .orderBy(aiMessages.createdAt, aiMessages.id);
    res.json({ messages: msgs });
  } catch (err) {
    handleError(res, err, 'Failed to fetch messages');
  }
});

function writeSseEvent(res: Response, event: string, data: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

apiRouter.post('/ai/conversations/:id/stream', async (req: AuthRequest, res) => {
  const reqStartMs = Date.now();
  const user = await resolveUser(req).catch((err) => {
    handleError(res, err, 'Authentication failed');
    return null;
  });
  if (!user) return;

  const conversationId = Number(req.params['id']);
  const lockKey = `${user.id}:${conversationId}`;
  if (activeStreams.has(lockKey)) {
    res.status(409).json({
      error: 'A response is already generating for this conversation. Stop it or wait a moment.',
      code: 'RATE_LIMITED',
      retryable: false,
    });
    return;
  }

  const { message, mode, attachment, timezone, localNowIso, regenerateFromMessageId, clientRequestId } = req.body as {
    message?: string;
    mode?: string;
    attachment?: { name: string; mimeType: string; base64Data: string } | null;
    timezone?: string;
    localNowIso?: string;
    regenerateFromMessageId?: number | null;
    clientRequestId?: string;
  };

  if (!message?.trim()) {
    res.status(400).json({ error: 'Message text is required' });
    return;
  }

  // Idempotency guard: if a network retry replays an already-completed request ID, return cached completion cleanly
  pruneClientRequestCache();
  const reqIdKey =
    clientRequestId && clientRequestId.trim()
      ? `${user.id}:${conversationId}:${clientRequestId.trim()}`
      : null;
  if (reqIdKey && completedClientRequests.has(reqIdKey)) {
    const cached = completedClientRequests.get(reqIdKey)!;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    writeSseEvent(res, 'done', cached.payload);
    res.end();
    return;
  }

  const responseMode = normalizeMode(mode);
  const trimmedMessage = message.trim();

  // Fetch conversation, lean message history projection, and cached operational context in parallel
  const [convoRows, priorMsgsRaw, context] = await Promise.all([
    db
      .select({
        id: aiConversations.id,
        title: aiConversations.title,
        lastInteractionId: aiConversations.lastInteractionId,
        contextSummary: aiConversations.contextSummary,
        summaryMessageCount: aiConversations.summaryMessageCount,
      })
      .from(aiConversations)
      .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, user.id)))
      .limit(1),
    db
      .select({
        id: aiMessages.id,
        conversationId: aiMessages.conversationId,
        userId: aiMessages.userId,
        role: aiMessages.role,
        content: aiMessages.content,
        attachmentName: aiMessages.attachmentName,
        createdAt: aiMessages.createdAt,
      })
      .from(aiMessages)
      .where(and(eq(aiMessages.conversationId, conversationId), eq(aiMessages.userId, user.id)))
      .orderBy(desc(aiMessages.createdAt), desc(aiMessages.id))
      .limit(160),
    buildAiContext(user.id, user.displayName || user.email.split('@')[0], {
      timezone,
      localNowIso,
    }),
  ]).catch((err) => {
    handleError(res, err, 'Failed to prepare conversation context');
    return [null, null, null] as const;
  });

  if (!convoRows || !priorMsgsRaw || !context) return;
  const convo = convoRows[0];
  if (!convo) {
    res.status(404).json({ error: 'Conversation not found' });
    return;
  }

  // Reverse back to chronological order (oldest -> newest)
  const priorMsgsChronological = [...priorMsgsRaw].reverse();

  // Handle regenerate mode without duplicating the user message
  let isRegenerate = false;
  let reusedUserMsg: typeof priorMsgsChronological[number] | null = null;
  let historyForAi = priorMsgsChronological;

  if (typeof regenerateFromMessageId === 'number' && Number.isFinite(regenerateFromMessageId)) {
    const targetIdx = priorMsgsChronological.findIndex(
      (m) => m.id === regenerateFromMessageId && m.role === 'assistant',
    );
    if (targetIdx !== -1) {
      isRegenerate = true;
      await db
        .delete(aiMessages)
        .where(and(eq(aiMessages.id, regenerateFromMessageId), eq(aiMessages.userId, user.id)));
      const preceding = targetIdx > 0 && priorMsgsChronological[targetIdx - 1]?.role === 'user'
        ? priorMsgsChronological[targetIdx - 1]
        : null;
      reusedUserMsg = preceding;
      historyForAi = preceding
        ? priorMsgsChronological.slice(0, targetIdx - 1)
        : priorMsgsChronological.slice(0, targetIdx);
    }
  }

  activeStreams.add(lockKey);
  const abortController = new AbortController();

  // Configure real-time SSE response headers and flush immediately
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  const backendPrepMs = Date.now() - reqStartMs;

  writeSseEvent(res, 'status', {
    status: 'thinking',
    label: responseMode === 'deep' ? 'Initializing deep reasoning...' : 'JARVIS is thinking...',
  });

  res.on('close', () => {
    if (!res.writableEnded) {
      abortController.abort();
    }
  });

  let partialText = '';

  try {
    const mappedHistory = historyForAi.map((m) => ({
      role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
      content: m.content,
    }));

    const aiResponse = await aiProvider.streamChat(
      {
        message: trimmedMessage,
        mode: responseMode,
        history: mappedHistory,
        previousInteractionId: isRegenerate ? null : convo.lastInteractionId,
        contextSummary: convo.contextSummary,
        summaryMessageCount: convo.summaryMessageCount,
        attachment: attachment ?? null,
        context,
        currentDateIso: localNowIso || new Date().toISOString(),
        signal: abortController.signal,
        backendPrepMs,
        endpointLabel: 'chat',
      },
      {
        onStatus: (status, label) => {
          writeSseEvent(res, 'status', { status, label });
        },
        onDelta: (text) => {
          partialText += text;
          writeSseEvent(res, 'delta', { text });
        },
        onActions: (actions) => {
          writeSseEvent(res, 'actions', { proposedActions: actions });
        },
      },
    );

    const finalReply = (aiResponse.reply || partialText).trim();
    const wasAborted = abortController.signal.aborted;

    // If user aborted before any text arrived, keep DB clean and end quietly
    if (wasAborted && !finalReply) {
      writeSseEvent(res, 'aborted', { persisted: false });
      res.end();
      return;
    }

    let userMsg = reusedUserMsg;
    if (!userMsg) {
      const [insertedUser] = await db
        .insert(aiMessages)
        .values({
          conversationId,
          userId: user.id,
          role: 'user',
          content: trimmedMessage,
          attachmentName: attachment?.name ?? null,
        })
        .returning();
      userMsg = insertedUser;
    }

    const [assistantMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId,
        userId: user.id,
        role: 'assistant',
        content: finalReply,
        proposedActions: aiResponse.proposedActions,
        actionsStatus: aiResponse.proposedActions.length > 0 ? 'pending' : 'none',
      })
      .returning();

    const shouldRename = convo.title === 'New Command Session' || convo.title === 'New JARVIS Session';
    const nextTitle = shouldRename ? trimmedMessage.slice(0, 48) : convo.title;

    await db
      .update(aiConversations)
      .set({
        lastInteractionId: aiResponse.interactionId,
        updatedAt: new Date(),
        ...(shouldRename ? { title: nextTitle } : {}),
      })
      .where(eq(aiConversations.id, conversationId));

    const donePayload = {
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      modelUsed: aiResponse.modelUsed,
      fallbackUsed: aiResponse.fallbackUsed,
      mode: responseMode,
      conversationTitle: nextTitle,
      aborted: wasAborted,
      metrics: aiResponse.metrics,
      contextStats: aiResponse.contextStats,
    };

    if (reqIdKey && !wasAborted) {
      completedClientRequests.set(reqIdKey, { timestamp: Date.now(), payload: donePayload });
    }

    writeSseEvent(res, 'done', donePayload);
    res.end();

    // Non-blocking background compaction AFTER response finishes — adds 0 ms to user TTFT!
    if (!wasAborted && finalReply) {
      const nextHistory = [
        ...mappedHistory,
        { role: 'user' as const, content: trimmedMessage },
        { role: 'assistant' as const, content: finalReply },
      ];
      void runBackgroundCompaction({
        history: nextHistory,
        existingSummary: convo.contextSummary,
        summaryMessageCount: convo.summaryMessageCount,
      })
        .then(async (compacted) => {
          if (!compacted) return;
          await db
            .update(aiConversations)
            .set({
              contextSummary: compacted.contextSummary,
              summaryMessageCount: compacted.summaryMessageCount,
            })
            .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, user.id)));
        })
        .catch(() => {
          // Non-fatal background maintenance
        });
    }
  } catch (err) {
    if (abortController.signal.aborted) {
      writeSseEvent(res, 'aborted', { persisted: false });
      res.end();
      return;
    }
    const classified = classifyAiError(err);
    console.error(`JARVIS stream error [${classified.code}]:`, classified.message);
    writeSseEvent(res, 'error', {
      error: classified.message,
      code: classified.code,
      retryable: classified.retryable,
    });
    res.end();
  } finally {
    activeStreams.delete(lockKey);
  }
});

apiRouter.post('/ai/conversations/:id/messages', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const conversationId = Number(req.params['id']);
    const { message, mode, attachment, timezone, localNowIso } = req.body as {
      message?: string;
      mode?: string;
      attachment?: { name: string; mimeType: string; base64Data: string } | null;
      timezone?: string;
      localNowIso?: string;
    };

    if (!message?.trim()) {
      res.status(400).json({ error: 'Message text is required' });
      return;
    }

    const [convoRows, priorMsgs, context] = await Promise.all([
      db
        .select()
        .from(aiConversations)
        .where(and(eq(aiConversations.id, conversationId), eq(aiConversations.userId, user.id)))
        .limit(1),
      db
        .select()
        .from(aiMessages)
        .where(and(eq(aiMessages.conversationId, conversationId), eq(aiMessages.userId, user.id)))
        .orderBy(aiMessages.createdAt, aiMessages.id),
      buildAiContext(user.id, user.displayName || user.email.split('@')[0], {
        timezone,
        localNowIso,
      }),
    ]);

    const convo = convoRows[0];
    if (!convo) {
      res.status(404).json({ error: 'Conversation not found' });
      return;
    }

    const aiResponse = await aiProvider.chat({
      message: message.trim(),
      mode: normalizeMode(mode),
      history: priorMsgs.map((m) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: m.content,
      })),
      previousInteractionId: convo.lastInteractionId,
      contextSummary: convo.contextSummary,
      summaryMessageCount: convo.summaryMessageCount,
      attachment: attachment ?? null,
      context,
      currentDateIso: localNowIso || new Date().toISOString(),
    });

    const [userMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId,
        userId: user.id,
        role: 'user',
        content: message.trim(),
        attachmentName: attachment?.name ?? null,
      })
      .returning();

    const [assistantMsg] = await db
      .insert(aiMessages)
      .values({
        conversationId,
        userId: user.id,
        role: 'assistant',
        content: aiResponse.reply,
        proposedActions: aiResponse.proposedActions,
        actionsStatus: aiResponse.proposedActions.length > 0 ? 'pending' : 'none',
      })
      .returning();

    await db
      .update(aiConversations)
      .set({
        lastInteractionId: aiResponse.interactionId,
        contextSummary: aiResponse.contextSummary ?? convo.contextSummary,
        summaryMessageCount: aiResponse.summaryMessageCount ?? convo.summaryMessageCount,
        updatedAt: new Date(),
        ...(convo.title === 'New Command Session' || convo.title === 'New JARVIS Session'
          ? { title: message.trim().slice(0, 48) }
          : {}),
      })
      .where(eq(aiConversations.id, conversationId));

    res.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
      modelUsed: aiResponse.modelUsed,
      fallbackUsed: aiResponse.fallbackUsed,
      metrics: aiResponse.metrics,
    });
  } catch (err) {
    handleAiError(res, err, 'JARVIS failed to respond');
  }
});

// --- Confirm / Cancel Proposed AI Actions ---
apiRouter.post('/ai/messages/:id/confirm', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const msgId = Number(req.params['id']);
    const [msg] = await db
      .select()
      .from(aiMessages)
      .where(and(eq(aiMessages.id, msgId), eq(aiMessages.userId, user.id)))
      .limit(1);

    if (!msg) {
      res.status(404).json({ error: 'Message not found' });
      return;
    }
    if (msg.actionsStatus !== 'pending') {
      res.status(400).json({ error: 'Actions already processed' });
      return;
    }

    const body = (req.body ?? {}) as { timezone?: string };
    const executed: string[] = [];
    const actions = (msg.proposedActions ?? []) as ProposedAiAction[];

    for (const action of actions) {
      const p = action.payload;
      if (action.type === 'create_task') {
        await db.insert(tasks).values({
          userId: user.id,
          title: String(p['title'] ?? 'Mission Task'),
          description: String(p['description'] ?? ''),
          priority: String(p['priority'] ?? 'medium'),
          category: String(p['category'] ?? 'mission'),
          dueDate: p['dueDate'] ? String(p['dueDate']) : null,
          dueTime: p['dueTime'] ? String(p['dueTime']) : null,
          recurring: String(p['recurring'] ?? 'none'),
        });
        executed.push(action.summary);
      } else if (action.type === 'create_alarm') {
        await db.insert(alarms).values({
          userId: user.id,
          label: String(p['label'] ?? 'Stark Alarm'),
          hour: Math.max(0, Math.min(23, Math.round(Number(p['hour']) || 0))),
          minute: Math.max(0, Math.min(59, Math.round(Number(p['minute']) || 0))),
          repeatDays: sanitizeDayArray(p['repeatDays']),
          sound: typeof p['sound'] === 'string' ? p['sound'] : 'arc_chime',
          timezone: typeof body.timezone === 'string' && body.timezone.trim() ? body.timezone.trim() : 'UTC',
          enabled: true,
        });
        executed.push(action.summary);
      } else if (action.type === 'schedule_reminder') {
        await db.insert(reminders).values({
          userId: user.id,
          title: String(p['title'] ?? 'Reminder'),
          description: String(p['description'] ?? ''),
          remindAt: String(p['remindAt'] ?? new Date().toISOString().slice(0, 16)),
          recurring: String(p['recurring'] ?? 'none'),
          recurrenceDays: sanitizeDayArray(p['recurrenceDays']),
        });
        executed.push(action.summary);
      } else if (action.type === 'add_calendar_event') {
        await db.insert(calendarEvents).values({
          userId: user.id,
          title: String(p['title'] ?? 'Event'),
          eventDate: String(p['eventDate'] ?? new Date().toISOString().slice(0, 10)),
          startTime: String(p['startTime'] ?? '09:00'),
          endTime: p['endTime'] ? String(p['endTime']) : null,
          category: String(p['category'] ?? 'command'),
          notes: String(p['notes'] ?? ''),
        });
        executed.push(action.summary);
      } else if (action.type === 'create_habit') {
        await db.insert(habits).values({
          userId: user.id,
          title: String(p['title'] ?? 'Habit'),
          frequency: String(p['frequency'] ?? 'daily'),
        });
        executed.push(action.summary);
      } else if (action.type === 'save_note') {
        await db.insert(notes).values({
          userId: user.id,
          title: String(p['title'] ?? 'Intelligence Note'),
          content: String(p['content'] ?? ''),
          tags: String(p['tags'] ?? 'ai'),
        });
        executed.push(action.summary);
      } else if (action.type === 'save_memory') {
        await db.insert(aiMemories).values({
          userId: user.id,
          category: String(p['category'] ?? 'preference'),
          content: String(p['content'] ?? ''),
        });
        executed.push(action.summary);
      }
    }

    const [updated] = await db
      .update(aiMessages)
      .set({ actionsStatus: 'confirmed' })
      .where(eq(aiMessages.id, msgId))
      .returning();

    res.json({ message: updated, executed });
  } catch (err) {
    handleError(res, err, 'Failed to execute AI actions');
  }
});

apiRouter.post('/ai/messages/:id/cancel', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const msgId = Number(req.params['id']);
    const [updated] = await db
      .update(aiMessages)
      .set({ actionsStatus: 'cancelled' })
      .where(and(eq(aiMessages.id, msgId), eq(aiMessages.userId, user.id)))
      .returning();
    res.json({ message: updated });
  } catch (err) {
    handleError(res, err, 'Failed to cancel AI actions');
  }
});

// --- Specialized AI Endpoints ---
apiRouter.post('/ai/briefing', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = (req.body ?? {}) as { timezone?: string; localNowIso?: string };
    const context = await buildAiContext(user.id, user.displayName || user.email.split('@')[0], {
      timezone: body.timezone,
      localNowIso: body.localNowIso,
    });
    const briefing = await aiProvider.generateBriefing(context, body.localNowIso || new Date().toISOString());
    res.json({ briefing, generatedAt: new Date().toISOString() });
  } catch (err) {
    handleAiError(res, err, 'Failed to generate daily briefing');
  }
});

apiRouter.post('/ai/quiz', async (req: AuthRequest, res) => {
  try {
    await resolveUser(req);
    const { subjectTitle, notes: subjectNotes } = req.body as { subjectTitle?: string; notes?: string };
    if (!subjectTitle?.trim()) {
      res.status(400).json({ error: 'Subject title is required' });
      return;
    }
    const questions = await aiProvider.generateQuiz(subjectTitle.trim(), subjectNotes ?? '');
    res.json({ questions });
  } catch (err) {
    handleAiError(res, err, 'Failed to generate quiz');
  }
});

apiRouter.post('/ai/research', async (req: AuthRequest, res) => {
  try {
    await resolveUser(req);
    const { prompt, attachment, useWebSearch } = req.body as {
      prompt?: string;
      attachment?: { name: string; mimeType: string; base64Data: string } | null;
      useWebSearch?: boolean;
    };
    if (!prompt?.trim() && !attachment) {
      res.status(400).json({ error: 'Prompt or file attachment is required' });
      return;
    }
    const result = await aiProvider.researchAndSummarize({
      prompt: prompt?.trim() || 'Summarize this document with key takeaways.',
      attachment,
      useWebSearch: Boolean(useWebSearch),
    });
    res.json(result);
  } catch (err) {
    handleAiError(res, err, 'Failed to run research synthesis');
  }
});

apiRouter.post('/ai/email-draft', async (req: AuthRequest, res) => {
  try {
    await resolveUser(req);
    const { recipient, subject, keyPoints, tone } = req.body as Record<string, string>;
    if (!keyPoints?.trim()) {
      res.status(400).json({ error: 'Key points are required' });
      return;
    }
    const draft = await aiProvider.draftEmail({
      recipient: recipient || 'Recipient',
      subject: subject || 'Follow-up',
      keyPoints: keyPoints.trim(),
      tone: tone || 'Executive & concise',
    });
    res.json(draft);
  } catch (err) {
    handleAiError(res, err, 'Failed to draft email');
  }
});
