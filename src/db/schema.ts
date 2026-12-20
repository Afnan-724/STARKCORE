import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  aiPersona: text('ai_persona').default('jarvis').notNull(),
  voiceEnabled: boolean('voice_enabled').default(true).notNull(),
  voiceRate: real('voice_rate').default(1.0).notNull(),
  themeAccent: text('theme_accent').default('stark').notNull(),
  notificationsEnabled: boolean('notifications_enabled').default(true).notNull(),
  briefingTime: text('briefing_time').default('08:00').notNull(),
  characterArtOverrides: jsonb('character_art_overrides').$type<Record<string, string>>().default({}).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const aiConversations = pgTable('ai_conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  lastInteractionId: text('last_interaction_id'),
  contextSummary: text('context_summary'),
  summaryMessageCount: integer('summary_message_count').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export interface ProposedAiAction {
  id: string;
  type:
    | 'create_task'
    | 'create_alarm'
    | 'schedule_reminder'
    | 'add_calendar_event'
    | 'create_habit'
    | 'save_note'
    | 'save_memory';
  summary: string;
  payload: Record<string, unknown>;
}

export const aiMessages = pgTable('ai_messages', {
  id: serial('id').primaryKey(),
  conversationId: integer('conversation_id')
    .references(() => aiConversations.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  proposedActions: jsonb('proposed_actions').$type<ProposedAiAction[]>().default([]).notNull(),
  actionsStatus: text('actions_status').default('none').notNull(), // 'none' | 'pending' | 'confirmed' | 'cancelled'
  attachmentName: text('attachment_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiMemories = pgTable('ai_memories', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(), // 'goal' | 'preference' | 'routine' | 'plan'
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tasks = pgTable('tasks', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').default('').notNull(),
  priority: text('priority').default('medium').notNull(), // 'critical' | 'high' | 'medium' | 'low'
  category: text('category').default('mission').notNull(),
  status: text('status').default('pending').notNull(), // 'pending' | 'in_progress' | 'completed'
  dueDate: text('due_date'),
  dueTime: text('due_time'),
  recurring: text('recurring').default('none').notNull(), // 'none' | 'daily' | 'weekly' | 'monthly'
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const reminders = pgTable('reminders', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  description: text('description').default('').notNull(),
  remindAt: text('remind_at').notNull(),
  recurring: text('recurring').default('none').notNull(), // 'none' | 'daily' | 'weekly' | 'custom'
  recurrenceDays: jsonb('recurrence_days').$type<number[]>().default([]).notNull(),
  isTriggered: boolean('is_triggered').default(false).notNull(),
  isCompleted: boolean('is_completed').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const alarms = pgTable('alarms', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull(),
  hour: integer('hour').notNull(), // 0-23
  minute: integer('minute').notNull(), // 0-59
  repeatDays: jsonb('repeat_days').$type<number[]>().default([]).notNull(), // 0=Sun..6=Sat
  sound: text('sound').default('arc_chime').notNull(), // 'arc_chime' | 'repulsor_pulse' | 'jarvis_tone' | 'classic_bell'
  timezone: text('timezone').default('UTC').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  snoozeUntil: text('snooze_until'),
  lastTriggeredKey: text('last_triggered_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const alarmHistory = pgTable('alarm_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  alarmId: integer('alarm_id').references(() => alarms.id, { onDelete: 'set null' }),
  label: text('label').notNull(),
  eventType: text('event_type').notNull(), // 'triggered' | 'snoozed' | 'dismissed'
  triggeredAt: timestamp('triggered_at').defaultNow().notNull(),
});

export const calendarEvents = pgTable('calendar_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  eventDate: text('event_date').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time'),
  category: text('category').default('command').notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const habits = pgTable('habits', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  frequency: text('frequency').default('daily').notNull(),
  streak: integer('streak').default(0).notNull(),
  bestStreak: integer('best_streak').default(0).notNull(),
  lastCompletedDate: text('last_completed_date'),
  totalCompletions: integer('total_completions').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const goals = pgTable('goals', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  domain: text('domain').default('discipline').notNull(),
  targetValue: real('target_value').default(100).notNull(),
  currentValue: real('current_value').default(0).notNull(),
  unit: text('unit').default('%').notNull(),
  deadline: text('deadline'),
  status: text('status').default('active').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const focusSessions = pgTable('focus_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  taskTitle: text('task_title').notNull(),
  durationMinutes: integer('duration_minutes').notNull(),
  mode: text('mode').default('pomodoro').notNull(),
  completedAt: timestamp('completed_at').defaultNow().notNull(),
});

export interface WorkoutExercise {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
}

export const workouts = pgTable('workouts', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  workoutDate: text('workout_date').notNull(),
  durationMinutes: integer('duration_minutes').default(45).notNull(),
  exercises: jsonb('exercises').$type<WorkoutExercise[]>().default([]).notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bodyMetrics = pgTable('body_metrics', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recordedDate: text('recorded_date').notNull(),
  weightKg: real('weight_kg'),
  calories: integer('calories'),
  proteinGrams: integer('protein_grams'),
  waterLiters: real('water_liters'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const transactions = pgTable('transactions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  type: text('type').notNull(), // 'income' | 'expense'
  amount: real('amount').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  txDate: text('tx_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgets = pgTable('budgets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  monthlyLimit: real('monthly_limit').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notes = pgTable('notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  tags: text('tags').default('').notNull(),
  sourceUrl: text('source_url'),
  kind: text('kind').default('note').notNull(), // 'note' | 'link' | 'document'
  isPinned: boolean('is_pinned').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const journalEntries = pgTable('journal_entries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  entryDate: text('entry_date').notNull(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  mood: text('mood').default('focused').notNull(),
  isPrivate: boolean('is_private').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const studySubjects = pgTable('study_subjects', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  roadmap: text('roadmap').default('').notNull(),
  progressPercent: integer('progress_percent').default(0).notNull(),
  hoursLogged: real('hours_logged').default(0).notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').default('info').notNull(),
  isRead: boolean('is_read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const lifeItems = pgTable('life_items', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  module: text('module').notNull(), // 'birthday' | 'shopping' | 'travel' | 'emergency' | 'document'
  title: text('title').notNull(),
  subtitle: text('subtitle').default('').notNull(),
  metaDate: text('meta_date'),
  isDone: boolean('is_done').default(false).notNull(),
  details: jsonb('details').$type<Record<string, string>>().default({}).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- STARKCORE Health Centre Tables ---
export const healthProfiles = pgTable('health_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  age: integer('age'),
  heightCm: real('height_cm'),
  weightKg: real('weight_kg'),
  targetWeightKg: real('target_weight_kg'),
  sex: text('sex').default('unspecified').notNull(),
  activityLevel: text('activity_level').default('moderate').notNull(), // 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete'
  dailyStepsGoal: integer('daily_steps_goal').default(8000).notNull(),
  dailyCaloriesGoal: integer('daily_calories_goal').default(2200).notNull(),
  dailyProteinGoalG: integer('daily_protein_goal_g').default(140).notNull(),
  dailyCarbsGoalG: integer('daily_carbs_goal_g').default(230).notNull(),
  dailyFatGoalG: integer('daily_fat_goal_g').default(70).notNull(),
  dailyWaterLitersGoal: real('daily_water_liters_goal').default(2.5).notNull(),
  dailySleepHoursGoal: real('daily_sleep_hours_goal').default(8).notNull(),
  fitnessGoal: text('fitness_goal').default('maintain').notNull(), // 'lose' | 'maintain' | 'gain' | 'endurance'
  bloodType: text('blood_type').default('').notNull(),
  allergies: text('allergies').default('').notNull(),
  emergencyContact: text('emergency_contact').default('').notNull(),
  aiConsentGiven: boolean('ai_consent_given').default(false).notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const healthActivityLogs = pgTable('health_activity_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  steps: integer('steps').default(0).notNull(),
  activeMinutes: integer('active_minutes').default(0).notNull(),
  caloriesBurned: integer('calories_burned').default(0).notNull(),
  distanceKm: real('distance_km').default(0).notNull(),
  source: text('source').default('manual').notNull(), // 'manual' | 'device'
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthNutritionLogs = pgTable('health_nutrition_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  mealType: text('meal_type').default('lunch').notNull(), // 'breakfast' | 'lunch' | 'snack' | 'dinner'
  foodName: text('food_name').notNull(),
  servingSize: text('serving_size').default('1 serving').notNull(),
  calories: integer('calories').default(0).notNull(),
  proteinG: real('protein_g').default(0).notNull(),
  carbsG: real('carbs_g').default(0).notNull(),
  fatG: real('fat_g').default(0).notNull(),
  waterMl: integer('water_ml').default(0).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthSleepLogs = pgTable('health_sleep_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  sleepDate: text('sleep_date').notNull(),
  bedTime: text('bed_time').notNull(),
  wakeTime: text('wake_time').notNull(),
  durationHours: real('duration_hours').notNull(),
  quality: integer('quality').default(3).notNull(), // 1-5
  awakenings: integer('awakenings').default(0).notNull(),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthVitalsLogs = pgTable('health_vitals_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recordedAt: text('recorded_at').notNull(), // YYYY-MM-DDTHH:MM
  heartRateBpm: integer('heart_rate_bpm'),
  systolicMmhg: integer('systolic_mmhg'),
  diastolicMmhg: integer('diastolic_mmhg'),
  spo2Percent: real('spo2_percent'),
  temperatureC: real('temperature_c'),
  source: text('source').default('manual').notNull(), // 'manual' | 'device'
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthBodyMeasurements = pgTable('health_body_measurements', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recordedDate: text('recorded_date').notNull(),
  weightKg: real('weight_kg'),
  bodyFatPercent: real('body_fat_percent'),
  waistCm: real('waist_cm'),
  chestCm: real('chest_cm'),
  armCm: real('arm_cm'),
  hipCm: real('hip_cm'),
  notes: text('notes').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthMedicalRecords = pgTable('health_medical_records', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  recordType: text('record_type').default('report').notNull(), // 'report' | 'prescription' | 'lab' | 'imaging' | 'vaccination' | 'other'
  title: text('title').notNull(),
  recordDate: text('record_date').notNull(),
  provider: text('provider').default('').notNull(),
  summary: text('summary').default('').notNull(),
  fileName: text('file_name'),
  mimeType: text('mime_type'),
  fileBase64: text('file_base64'),
  fileSizeBytes: integer('file_size_bytes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthMedications = pgTable('health_medications', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  dosage: text('dosage').default('').notNull(),
  frequency: text('frequency').default('daily').notNull(),
  scheduleTimes: jsonb('schedule_times').$type<string[]>().default(['08:00']).notNull(),
  startDate: text('start_date'),
  endDate: text('end_date'),
  instructions: text('instructions').default('').notNull(),
  enabled: boolean('enabled').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const healthMedicationLogs = pgTable('health_medication_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  medicationId: integer('medication_id')
    .references(() => healthMedications.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  scheduledTime: text('scheduled_time').default('08:00').notNull(),
  status: text('status').notNull(), // 'taken' | 'skipped'
  loggedAt: timestamp('logged_at').defaultNow().notNull(),
});

export const healthMoodLogs = pgTable('health_mood_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  logDate: text('log_date').notNull(),
  mood: text('mood').default('focused').notNull(),
  stressLevel: integer('stress_level').default(4).notNull(), // 1-10
  energyLevel: integer('energy_level').default(7).notNull(), // 1-10
  exerciseDone: text('exercise_done').default('').notNull(),
  journalNote: text('journal_note').default('').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  preferences: one(userPreferences),
  healthProfile: one(healthProfiles),
  tasks: many(tasks),
  reminders: many(reminders),
  alarms: many(alarms),
  alarmHistory: many(alarmHistory),
  calendarEvents: many(calendarEvents),
  habits: many(habits),
  goals: many(goals),
  focusSessions: many(focusSessions),
  workouts: many(workouts),
  bodyMetrics: many(bodyMetrics),
  transactions: many(transactions),
  budgets: many(budgets),
  notes: many(notes),
  journalEntries: many(journalEntries),
  studySubjects: many(studySubjects),
  notifications: many(notifications),
  aiConversations: many(aiConversations),
  aiMemories: many(aiMemories),
  lifeItems: many(lifeItems),
  healthActivityLogs: many(healthActivityLogs),
  healthNutritionLogs: many(healthNutritionLogs),
  healthSleepLogs: many(healthSleepLogs),
  healthVitalsLogs: many(healthVitalsLogs),
  healthBodyMeasurements: many(healthBodyMeasurements),
  healthMedicalRecords: many(healthMedicalRecords),
  healthMedications: many(healthMedications),
  healthMedicationLogs: many(healthMedicationLogs),
  healthMoodLogs: many(healthMoodLogs),
}));
