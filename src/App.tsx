import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { AnimatePresence, motion } from 'framer-motion';
import { AlarmClock, BellOff, Clock } from 'lucide-react';
import { auth, authFetch, logOut } from './lib/firebase';
import { createDemoDashboardState } from './lib/demoData';
import {
  formatTimeDisplay,
  getAlarmTriggerKey,
  getLocalNowIsoMinute,
  getUserTimezone,
  startAlarmLoop,
  stopAlarmLoop,
  unlockAlarmAudio,
} from './lib/alarmAudio';
import type {
  AlarmItem,
  DashboardState,
  ModuleId,
  NotificationItem,
  ReminderItem,
  UserPreferences,
  WorkoutExercise,
} from './types/starkcore';
import { IronManVideoBackdrop } from './components/IronManVideoBackdrop';
import { StartupSequence } from './components/StartupSequence';
import { AuthScreen } from './components/AuthScreen';
import { NavShell } from './components/NavShell';
import { OfflineIndicator } from './components/PWAInstallButton';
import { AvengersTowerHome } from './modules/AvengersTowerHome';
import { StarkAiModule } from './modules/StarkAiModule';
import { MissionControlModule } from './modules/MissionControlModule';
import { AlarmsModule } from './modules/AlarmsModule';
import { RemindersModule } from './modules/RemindersModule';
import { TimePlannerModule } from './modules/TimePlannerModule';
import { DisciplineCentreModule, GammaFitnessModule } from './modules/FitnessDisciplineModule';
import { IntelligenceCentreModule, KnowledgeCentreModule } from './modules/IntelKnowledgeModule';
import { FinanceModule, JournalModule } from './modules/FinanceJournalModule';
import { LifeUtilitiesModule, SettingsModule } from './modules/AnalyticsUtilitiesSettings';
import { HealthCentreModule } from './modules/HealthCentreModule';

export default function App() {
  const [booted, setBooted] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isDemo, setIsDemo] = useState(false);
  const [activeModule, setActiveModule] = useState<ModuleId>('home');
  const [dashboard, setDashboard] = useState<DashboardState | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [ringingAlarm, setRingingAlarm] = useState<AlarmItem | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));

  const handleRequestNotifications = useCallback(async () => {
    if (typeof Notification === 'undefined') return 'unsupported' as const;
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
      return result;
    } catch {
      return Notification.permission;
    }
  }, []);

  const loadDashboard = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const res = await authFetch('/api/dashboard');
      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        const errBody = contentType.includes('application/json')
          ? ((await res.json().catch(() => ({}))) as { error?: string })
          : {};
        throw new Error(
          errBody.error ||
            (res.status === 404
              ? 'STARKCORE API endpoint not found. Set VITE_API_BASE_URL to your deployed Render backend URL.'
              : 'Failed to load STARKCORE command data.'),
        );
      }
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Received non-JSON response from /api/dashboard. Ensure VITE_API_BASE_URL points to your Render backend URL.',
        );
      }
      const data = (await res.json()) as DashboardState;
      setDashboard({
        ...data,
        alarms: data.alarms ?? [],
        alarmHistory: data.alarmHistory ?? [],
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to connect to STARKCORE server.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setAuthReady(true);
      if (firebaseUser) {
        setIsAuthenticated(true);
        setIsDemo(false);
        void loadDashboard();
      } else {
        setIsAuthenticated(false);
        if (!isDemo) {
          setDashboard(null);
        }
      }
    });
    return () => unsub();
  }, [loadDashboard, isDemo]);

  // Background due-reminder checker (timezone-aware, advances recurring reminders)
  useEffect(() => {
    if (!isAuthenticated || isDemo || !dashboard?.preferences?.notificationsEnabled) return;
    const checkDue = async () => {
      try {
        const res = await authFetch('/api/reminders/check-due', {
          method: 'POST',
          body: JSON.stringify({
            timezone: getUserTimezone(),
            localNowIso: getLocalNowIsoMinute(),
          }),
        });
        if (!res.ok) return;
        const json = (await res.json()) as { triggered?: NotificationItem[] };
        if (json.triggered && json.triggered.length > 0) {
          for (const n of json.triggered) {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification('STARKCORE Reminder', {
                body: n.message,
                icon: '/pwa-192x192.png',
              });
            }
          }
          await loadDashboard();
        }
      } catch {
        // Silent background check failure
      }
    };
    void checkDue();
    const id = window.setInterval(checkDue, 30000);
    return () => window.clearInterval(id);
  }, [isAuthenticated, isDemo, dashboard?.preferences?.notificationsEnabled, loadDashboard]);

  // Global active-tab Stark Alarm checker (local timezone)
  useEffect(() => {
    if (!dashboard?.alarms?.length || ringingAlarm) return;
    const checkAlarms = () => {
      const now = new Date();
      const currentKey = getAlarmTriggerKey(now);
      const currentDay = now.getDay();

      for (const alarm of dashboard.alarms) {
        if (!alarm.enabled) continue;
        if (alarm.lastTriggeredKey === currentKey) continue;

        let shouldFire = false;
        if (alarm.snoozeUntil) {
          const snoozeTime = new Date(alarm.snoozeUntil).getTime();
          if (!Number.isNaN(snoozeTime) && now.getTime() >= snoozeTime) {
            shouldFire = true;
          }
        } else {
          const days = Array.isArray(alarm.repeatDays) ? alarm.repeatDays : [];
          const dayMatch = days.length === 0 || days.includes(currentDay);
          if (dayMatch && now.getHours() === alarm.hour && now.getMinutes() === alarm.minute) {
            shouldFire = true;
          }
        }

        if (shouldFire) {
          setRingingAlarm({ ...alarm, lastTriggeredKey: currentKey, snoozeUntil: null });
          startAlarmLoop(alarm.sound || 'arc_chime');
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              new Notification('STARKCORE Alarm', {
                body: alarm.label,
                icon: '/pwa-192x192.png',
              });
            } catch {
              // Ignore notification error
            }
          }

          if (isDemo) {
            setDashboard((prev) =>
              prev
                ? {
                    ...prev,
                    alarms: prev.alarms.map((a) =>
                      a.id === alarm.id ? { ...a, lastTriggeredKey: currentKey, snoozeUntil: null } : a,
                    ),
                    alarmHistory: [
                      {
                        id: Date.now(),
                        alarmId: alarm.id,
                        label: alarm.label,
                        eventType: 'triggered',
                        triggeredAt: new Date().toISOString(),
                      },
                      ...prev.alarmHistory,
                    ],
                  }
                : prev,
            );
          } else {
            void authFetch(`/api/alarms/${alarm.id}/log`, {
              method: 'POST',
              body: JSON.stringify({
                eventType: 'triggered',
                lastTriggeredKey: currentKey,
                snoozeUntil: null,
              }),
            }).then(() => loadDashboard());
          }
          break;
        }
      }
    };

    checkAlarms();
    const id = window.setInterval(checkAlarms, 5000);
    return () => window.clearInterval(id);
  }, [dashboard?.alarms, ringingAlarm, isDemo, loadDashboard]);

  const handleSnoozeAlarm = async (minutes: number) => {
    const alarm = ringingAlarm;
    stopAlarmLoop();
    setRingingAlarm(null);
    if (!alarm) return;
    const snoozeIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
    if (isDemo) {
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              alarms: prev.alarms.map((a) =>
                a.id === alarm.id ? { ...a, snoozeUntil: snoozeIso, enabled: true } : a,
              ),
              alarmHistory: [
                {
                  id: Date.now(),
                  alarmId: alarm.id,
                  label: alarm.label,
                  eventType: 'snoozed',
                  triggeredAt: new Date().toISOString(),
                },
                ...prev.alarmHistory,
              ],
            }
          : prev,
      );
      return;
    }
    await mutateAndRefresh(`/api/alarms/${alarm.id}/log`, {
      method: 'POST',
      body: JSON.stringify({ eventType: 'snoozed', snoozeUntil: snoozeIso, enabled: true }),
    });
  };

  const handleDismissAlarm = async () => {
    const alarm = ringingAlarm;
    stopAlarmLoop();
    setRingingAlarm(null);
    if (!alarm) return;
    const isOneTime = !alarm.repeatDays || alarm.repeatDays.length === 0;
    if (isDemo) {
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              alarms: prev.alarms.map((a) =>
                a.id === alarm.id
                  ? { ...a, snoozeUntil: null, enabled: isOneTime ? false : a.enabled }
                  : a,
              ),
              alarmHistory: [
                {
                  id: Date.now(),
                  alarmId: alarm.id,
                  label: alarm.label,
                  eventType: 'dismissed',
                  triggeredAt: new Date().toISOString(),
                },
                ...prev.alarmHistory,
              ],
            }
          : prev,
      );
      return;
    }
    await mutateAndRefresh(`/api/alarms/${alarm.id}/log`, {
      method: 'POST',
      body: JSON.stringify({
        eventType: 'dismissed',
        snoozeUntil: null,
        ...(isOneTime ? { enabled: false } : {}),
      }),
    });
  };

  const handleQuickAskJarvis = useCallback((prompt: string) => {
    setPendingAiPrompt(prompt);
    setActiveModule('ai');
  }, []);

  const handleConsumeInitialPrompt = useCallback(() => {
    setPendingAiPrompt(null);
  }, []);

  const handleEnterDemo = () => {
    setIsDemo(true);
    setDashboard(createDemoDashboardState());
    setActiveModule('home');
  };

  const handleSignOut = async () => {
    if (isDemo) {
      setIsDemo(false);
      setDashboard(null);
      return;
    }
    await logOut();
    setDashboard(null);
  };

  const mutateAndRefresh = async (url: string, init: RequestInit) => {
    const res = await authFetch(url, init);
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Operation failed.');
    }
    await loadDashboard();
  };

  // --- Task Handlers ---
  const handleCreateTask = async (payload: {
    title: string;
    description: string;
    priority: string;
    category: string;
    dueDate: string;
    dueTime: string;
    recurring: string;
  }) => {
    if (isDemo) {
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              tasks: [
                {
                  id: Date.now(),
                  ...payload,
                  status: 'pending',
                  completedAt: null,
                  createdAt: new Date().toISOString(),
                },
                ...prev.tasks,
              ],
            }
          : prev,
      );
      return;
    }
    await mutateAndRefresh('/api/tasks', { method: 'POST', body: JSON.stringify(payload) });
  };

  const handleUpdateTask = async (
    id: number,
    payload: {
      title: string;
      description: string;
      priority: string;
      category: string;
      dueDate: string | null;
      dueTime: string | null;
      recurring: string;
    },
  ) => {
    if (isDemo) {
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === id ? { ...t, ...payload, updatedAt: new Date().toISOString() } : t,
              ),
            }
          : prev,
      );
      return;
    }
    await mutateAndRefresh(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  };

  const handleToggleTask = async (id: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'completed' ? 'pending' : 'completed';
    if (isDemo) {
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === id
                  ? {
                      ...t,
                      status: nextStatus,
                      completedAt: nextStatus === 'completed' ? new Date().toISOString() : null,
                    }
                  : t,
              ),
            }
          : prev,
      );
      return;
    }
    await mutateAndRefresh(`/api/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
  };

  const handleDeleteTask = async (id: number) => {
    if (isDemo) {
      setDashboard((prev) =>
        prev ? { ...prev, tasks: prev.tasks.filter((t) => t.id !== id) } : prev,
      );
      return;
    }
    await mutateAndRefresh(`/api/tasks/${id}`, { method: 'DELETE' });
  };

  const handleGenerateBriefing = async () => {
    if (isDemo) {
      return [
        'Good day, Commander.',
        '',
        'Priority Missions:',
        '• Finalize Q4 Architecture Blueprint (Critical · 14:00)',
        '• Armor Protocol Strength Session (High · 18:00)',
        '',
        'Reminders & Deadlines:',
        '• Review Distributed Systems Chapter 4 at 20:00',
        '',
        'Recommended Top 3 Priorities:',
        '1. Complete architecture review during your morning deep focus window.',
        '2. Maintain your daily Habit Protocol streak.',
        '3. Hit 165g protein target alongside tonight’s training session.',
      ].join('\n');
    }
    const res = await authFetch('/api/ai/briefing', {
      method: 'POST',
      body: JSON.stringify({
        timezone: getUserTimezone(),
        localNowIso: getLocalNowIsoMinute(),
      }),
    });
    const json = (await res.json()) as { briefing?: string; error?: string };
    if (!res.ok) throw new Error(json.error || 'Failed to generate daily briefing.');
    return json.briefing || 'No briefing returned.';
  };

  const videoEnabled = dashboard?.preferences?.characterArtOverrides?.videoEnabled !== 'false';

  const renderContent = () => {
    if (!dashboard) return null;

    switch (activeModule) {
      case 'home':
        return (
          <AvengersTowerHome
            data={dashboard}
            isDemo={isDemo}
            onNavigate={setActiveModule}
            onToggleTask={handleToggleTask}
            onCreateTask={handleCreateTask}
            onQuickAskJarvis={handleQuickAskJarvis}
            onGenerateBriefing={handleGenerateBriefing}
          />
        );
      case 'ai':
        return (
          <StarkAiModule
            isDemo={isDemo}
            memories={dashboard.aiMemories}
            preferences={dashboard.preferences}
            initialPrompt={pendingAiPrompt}
            onConsumeInitialPrompt={handleConsumeInitialPrompt}
            onRefreshDashboard={loadDashboard}
            onAddMemory={async (category, content) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        aiMemories: [
                          {
                            id: Date.now(),
                            category,
                            content,
                            createdAt: new Date().toISOString(),
                          },
                          ...prev.aiMemories,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/ai/memories', {
                method: 'POST',
                body: JSON.stringify({ category, content }),
              });
            }}
            onUpdateMemory={async (id, category, content) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        aiMemories: prev.aiMemories.map((m) =>
                          m.id === id ? { ...m, category, content } : m,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/ai/memories/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ category, content }),
              });
            }}
            onDeleteMemory={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, aiMemories: prev.aiMemories.filter((m) => m.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/ai/memories/${id}`, { method: 'DELETE' });
            }}
            onClearMemories={async () => {
              if (isDemo) {
                setDashboard((prev) => (prev ? { ...prev, aiMemories: [] } : prev));
                return;
              }
              await mutateAndRefresh('/api/ai/memories', { method: 'DELETE' });
            }}
          />
        );
      case 'health':
        return (
          <HealthCentreModule
            isDemo={isDemo}
            userLabel={dashboard.user.displayName || dashboard.user.email}
            workouts={dashboard.workouts}
            bodyMetrics={dashboard.bodyMetrics}
          />
        );
      case 'missions':
        return (
          <MissionControlModule
            tasks={dashboard.tasks}
            onCreateTask={handleCreateTask}
            onUpdateTask={handleUpdateTask}
            onToggleTask={handleToggleTask}
            onDeleteTask={handleDeleteTask}
          />
        );
      case 'alarms':
        return (
          <AlarmsModule
            alarms={dashboard.alarms ?? []}
            alarmHistory={dashboard.alarmHistory ?? []}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onTestAlarm={(alarm) => {
              unlockAlarmAudio();
              setRingingAlarm(alarm);
              startAlarmLoop(alarm.sound || 'arc_chime');
            }}
            onCreateAlarm={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        alarms: [
                          {
                            id: Date.now(),
                            ...payload,
                            snoozeUntil: null,
                            lastTriggeredKey: null,
                            createdAt: new Date().toISOString(),
                          },
                          ...prev.alarms,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/alarms', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateAlarm={async (id, updates) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        alarms: prev.alarms.map((a) =>
                          a.id === id ? { ...a, ...updates, updatedAt: new Date().toISOString() } : a,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/alarms/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(updates),
              });
            }}
            onDeleteAlarm={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, alarms: prev.alarms.filter((a) => a.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/alarms/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'reminders':
        return (
          <RemindersModule
            reminders={dashboard.reminders}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onAskJarvis={handleQuickAskJarvis}
            onCreateReminder={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        reminders: [
                          {
                            id: Date.now(),
                            ...payload,
                            isTriggered: false,
                            isCompleted: false,
                            createdAt: new Date().toISOString(),
                            updatedAt: new Date().toISOString(),
                          },
                          ...prev.reminders,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/reminders', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateReminder={async (id, updates: Partial<ReminderItem>) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        reminders: prev.reminders.map((r) =>
                          r.id === id ? { ...r, ...updates, updatedAt: new Date().toISOString() } : r,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/reminders/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(updates),
              });
            }}
            onDeleteReminder={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, reminders: prev.reminders.filter((r) => r.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/reminders/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'planner':
        return (
          <TimePlannerModule
            events={dashboard.calendarEvents}
            reminders={dashboard.reminders}
            tasks={dashboard.tasks}
            focusSessions={dashboard.focusSessions}
            onCreateEvent={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        calendarEvents: [{ id: Date.now(), ...payload }, ...prev.calendarEvents],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/events', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateEvent={async (id, payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        calendarEvents: prev.calendarEvents.map((e) =>
                          e.id === id ? { ...e, ...payload, updatedAt: new Date().toISOString() } : e,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/events/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(payload),
              });
            }}
            onDeleteEvent={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, calendarEvents: prev.calendarEvents.filter((e) => e.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/events/${id}`, { method: 'DELETE' });
            }}
            onCreateReminder={async (title, remindAt, recurring) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        reminders: [
                          {
                            id: Date.now(),
                            title,
                            remindAt,
                            recurring,
                            isTriggered: false,
                            isCompleted: false,
                            createdAt: new Date().toISOString(),
                          },
                          ...prev.reminders,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/reminders', {
                method: 'POST',
                body: JSON.stringify({ title, remindAt, recurring }),
              });
            }}
            onToggleReminder={async (id, isCompleted) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        reminders: prev.reminders.map((r) =>
                          r.id === id ? { ...r, isCompleted } : r,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/reminders/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ isCompleted }),
              });
            }}
            onDeleteReminder={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, reminders: prev.reminders.filter((r) => r.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/reminders/${id}`, { method: 'DELETE' });
            }}
            onLogSession={async (taskTitle, durationMinutes, mode) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        focusSessions: [
                          {
                            id: Date.now(),
                            taskTitle,
                            durationMinutes,
                            mode,
                            completedAt: new Date().toISOString(),
                          },
                          ...prev.focusSessions,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/focus', {
                method: 'POST',
                body: JSON.stringify({ taskTitle, durationMinutes, mode }),
              });
            }}
          />
        );
      case 'fitness':
        return (
          <GammaFitnessModule
            workouts={dashboard.workouts}
            bodyMetrics={dashboard.bodyMetrics}
            onCreateWorkout={async (payload: {
              title: string;
              workoutDate: string;
              durationMinutes: number;
              exercises: WorkoutExercise[];
              notes: string;
            }) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, workouts: [{ id: Date.now(), ...payload }, ...prev.workouts] }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/workouts', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onDeleteWorkout={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, workouts: prev.workouts.filter((w) => w.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/workouts/${id}`, { method: 'DELETE' });
            }}
            onLogMetric={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        bodyMetrics: [
                          {
                            id: Date.now(),
                            recordedDate: payload.recordedDate,
                            weightKg: payload.weightKg ?? null,
                            calories: payload.calories ?? null,
                            proteinGrams: payload.proteinGrams ?? null,
                            waterLiters: payload.waterLiters ?? null,
                          },
                          ...prev.bodyMetrics,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/metrics', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
          />
        );
      case 'discipline':
        return (
          <DisciplineCentreModule
            habits={dashboard.habits}
            goals={dashboard.goals}
            onCreateHabit={async (title, frequency) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        habits: [
                          {
                            id: Date.now(),
                            title,
                            frequency,
                            streak: 0,
                            bestStreak: 0,
                            lastCompletedDate: null,
                            totalCompletions: 0,
                          },
                          ...prev.habits,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/habits', {
                method: 'POST',
                body: JSON.stringify({ title, frequency }),
              });
            }}
            onCheckinHabit={async (id) => {
              const today = new Date().toISOString().slice(0, 10);
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        habits: prev.habits.map((h) =>
                          h.id === id
                            ? {
                                ...h,
                                streak: h.streak + 1,
                                bestStreak: Math.max(h.bestStreak, h.streak + 1),
                                totalCompletions: h.totalCompletions + 1,
                                lastCompletedDate: today,
                              }
                            : h,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/habits/${id}/checkin`, { method: 'POST' });
            }}
            onDeleteHabit={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, habits: prev.habits.filter((h) => h.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/habits/${id}`, { method: 'DELETE' });
            }}
            onCreateGoal={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        goals: [
                          {
                            id: Date.now(),
                            ...payload,
                            currentValue: 0,
                            deadline: null,
                            status: 'active',
                          },
                          ...prev.goals,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/goals', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateGoal={async (id, currentValue) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        goals: prev.goals.map((g) => (g.id === id ? { ...g, currentValue } : g)),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/goals/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ currentValue }),
              });
            }}
            onDeleteGoal={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, goals: prev.goals.filter((g) => g.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/goals/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'intelligence':
        return (
          <IntelligenceCentreModule
            notes={dashboard.notes}
            isDemo={isDemo}
            onCreateNote={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        notes: [
                          {
                            id: Date.now(),
                            title: payload.title,
                            content: payload.content,
                            tags: payload.tags,
                            sourceUrl: payload.sourceUrl ?? null,
                            kind: payload.kind,
                            isPinned: false,
                            createdAt: new Date().toISOString(),
                          },
                          ...prev.notes,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/notes', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateNote={async (id, payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        notes: prev.notes.map((n) =>
                          n.id === id ? { ...n, ...payload, updatedAt: new Date().toISOString() } : n,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/notes/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(payload),
              });
            }}
            onDeleteNote={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, notes: prev.notes.filter((n) => n.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/notes/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'knowledge':
        return (
          <KnowledgeCentreModule
            subjects={dashboard.studySubjects}
            isDemo={isDemo}
            onCreateSubject={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        studySubjects: [
                          { id: Date.now(), ...payload, progressPercent: 0, hoursLogged: 0 },
                          ...prev.studySubjects,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/study', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateSubject={async (id, progressPercent, hoursLogged, title) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        studySubjects: prev.studySubjects.map((s) =>
                          s.id === id
                            ? { ...s, progressPercent, hoursLogged, ...(title ? { title } : {}) }
                            : s,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/study/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ progressPercent, hoursLogged, ...(title ? { title } : {}) }),
              });
            }}
            onDeleteSubject={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, studySubjects: prev.studySubjects.filter((s) => s.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/study/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'finance':
        return (
          <FinanceModule
            transactions={dashboard.transactions}
            budgets={dashboard.budgets}
            onCreateTransaction={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        transactions: [{ id: Date.now(), ...payload }, ...prev.transactions],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/transactions', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onDeleteTransaction={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, transactions: prev.transactions.filter((t) => t.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/transactions/${id}`, { method: 'DELETE' });
            }}
            onCreateBudget={async (category, monthlyLimit) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        budgets: [{ id: Date.now(), category, monthlyLimit }, ...prev.budgets],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/budgets', {
                method: 'POST',
                body: JSON.stringify({ category, monthlyLimit }),
              });
            }}
            onDeleteBudget={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, budgets: prev.budgets.filter((b) => b.id !== id) } : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/budgets/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'journal':
        return (
          <JournalModule
            entries={dashboard.journalEntries}
            onCreateEntry={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        journalEntries: [
                          { id: Date.now(), ...payload, createdAt: new Date().toISOString() },
                          ...prev.journalEntries,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/journal', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onUpdateEntry={async (id, payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        journalEntries: prev.journalEntries.map((e) =>
                          e.id === id ? { ...e, ...payload, updatedAt: new Date().toISOString() } : e,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/journal/${id}`, {
                method: 'PATCH',
                body: JSON.stringify(payload),
              });
            }}
            onDeleteEntry={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        journalEntries: prev.journalEntries.filter((e) => e.id !== id),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/journal/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'utilities':
        return (
          <LifeUtilitiesModule
            data={dashboard}
            isDemo={isDemo}
            onCreateLifeItem={async (payload) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        lifeItems: [
                          { id: Date.now(), ...payload, isDone: false, details: {} },
                          ...prev.lifeItems,
                        ],
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/life-items', {
                method: 'POST',
                body: JSON.stringify(payload),
              });
            }}
            onToggleLifeItem={async (id, isDone) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        lifeItems: prev.lifeItems.map((i) =>
                          i.id === id ? { ...i, isDone } : i,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/life-items/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ isDone }),
              });
            }}
            onDeleteLifeItem={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? { ...prev, lifeItems: prev.lifeItems.filter((i) => i.id !== id) }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/life-items/${id}`, { method: 'DELETE' });
            }}
          />
        );
      case 'settings':
        return (
          <SettingsModule
            data={dashboard}
            isDemo={isDemo}
            onUpdatePreferences={async (updates: Partial<UserPreferences>) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev ? { ...prev, preferences: { ...prev.preferences, ...updates } } : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/me/preferences', {
                method: 'PATCH',
                body: JSON.stringify(updates),
              });
            }}
            onSignOut={handleSignOut}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <AnimatePresence>
        {!booted && <StartupSequence onComplete={() => setBooted(true)} />}
      </AnimatePresence>

      <OfflineIndicator />

      {!authReady ? (
        <div className="min-h-screen bg-[#040507] flex items-center justify-center text-sm text-amber-200/80">
          Initializing STARKCORE...
        </div>
      ) : !isAuthenticated && !isDemo ? (
        <AuthScreen onEnterDemo={handleEnterDemo} />
      ) : loadingData && !dashboard ? (
        <div className="min-h-screen bg-[#040507] flex items-center justify-center text-sm text-amber-200/85">
          Synchronizing Stark Command Center...
        </div>
      ) : loadError && !dashboard ? (
        <div className="min-h-screen bg-[#040507] flex flex-col items-center justify-center p-6 text-center">
          <p className="text-sm text-red-300 max-w-md">{loadError}</p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="px-5 py-2.5 rounded-xl border border-white/15 text-sm text-slate-300 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      ) : dashboard ? (
        <div className="relative min-h-screen bg-[#040507]">
          <IronManVideoBackdrop
            intensity={activeModule === 'home' ? 'hero' : 'workspace'}
            enabled={videoEnabled}
          />
          <NavShell
            activeModule={activeModule}
            onSelectModule={setActiveModule}
            user={dashboard.user}
            isDemo={isDemo}
            notifications={dashboard.notifications}
            onMarkNotificationRead={async (id) => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        notifications: prev.notifications.map((n) =>
                          n.id === id ? { ...n, isRead: true } : n,
                        ),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh(`/api/notifications/${id}/read`, { method: 'PATCH' });
            }}
            onMarkAllNotificationsRead={async () => {
              if (isDemo) {
                setDashboard((prev) =>
                  prev
                    ? {
                        ...prev,
                        notifications: prev.notifications.map((n) => ({ ...n, isRead: true })),
                      }
                    : prev,
                );
                return;
              }
              await mutateAndRefresh('/api/notifications/read-all', { method: 'POST' });
            }}
            onSignOut={handleSignOut}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={activeModule}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              >
                {renderContent()}
              </motion.div>
            </AnimatePresence>
          </NavShell>

          {/* Global Ringing Alarm Overlay */}
          {ringingAlarm && (
            <div className="fixed inset-0 z-[100] bg-black/85 backdrop-blur-lg flex items-center justify-center p-4">
              <div className="w-full max-w-md rounded-3xl border border-amber-400/60 bg-gradient-to-b from-[#1a0a0a] via-[#0c0d14] to-[#05060b] p-7 text-center shadow-[0_0_80px_rgba(245,158,11,0.3)] space-y-5">
                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-red-600/40 to-amber-500/30 border border-amber-300/60 mx-auto flex items-center justify-center animate-pulse">
                  <AlarmClock className="w-8 h-8 text-amber-200" />
                </div>
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-[0.28em] text-amber-400">
                    STARKCORE ALARM
                  </div>
                  <div className="mt-2 flex items-baseline justify-center gap-2 tabular-nums">
                    <span className="font-display text-5xl font-bold text-white">
                      {formatTimeDisplay(ringingAlarm.hour, ringingAlarm.minute).main}
                    </span>
                    <span className="text-lg font-semibold text-amber-300">
                      {formatTimeDisplay(ringingAlarm.hour, ringingAlarm.minute).meridiem}
                    </span>
                  </div>
                  <div className="text-base font-medium text-slate-200 mt-2">{ringingAlarm.label}</div>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => void handleSnoozeAlarm(5)}
                    className="min-h-[48px] rounded-xl border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-100 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    Snooze 5m
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSnoozeAlarm(10)}
                    className="min-h-[48px] rounded-xl border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-100 font-semibold text-sm flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-4 h-4" />
                    Snooze 10m
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDismissAlarm()}
                  className="stark-btn-primary w-full min-h-[50px] rounded-xl font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <BellOff className="w-4 h-4" />
                  Dismiss Alarm
                </button>
              </div>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
