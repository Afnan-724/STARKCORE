import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlarmClock,
  Bell,
  BellRing,
  BookOpen,
  Briefcase,
  Calendar,
  CheckCircle2,
  Circle,
  Cpu,
  Dumbbell,
  FileText,
  Flame,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Shield,
  Sparkles,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type { DashboardState, ModuleId } from '../types/starkcore';
import { ArcReactor, StarkLogo } from '../components/StarkBrand';
import { RichMarkdown } from '../components/RichMarkdown';
import {
  formatCountdown,
  formatTimeDisplay,
  getLocalDateStr,
  getNextEnabledAlarm,
} from '../lib/alarmAudio';

interface AvengersTowerHomeProps {
  data: DashboardState;
  isDemo: boolean;
  onNavigate: (module: ModuleId) => void;
  onToggleTask: (id: number, currentStatus: string) => Promise<void>;
  onCreateTask: (payload: {
    title: string;
    description: string;
    priority: string;
    category: string;
    dueDate: string;
    dueTime: string;
    recurring: string;
  }) => Promise<void>;
  onQuickAskJarvis: (prompt: string) => void;
  onGenerateBriefing: () => Promise<string>;
}

export const AvengersTowerHome: React.FC<AvengersTowerHomeProps> = ({
  data,
  isDemo,
  onNavigate,
  onToggleTask,
  onCreateTask,
  onQuickAskJarvis,
  onGenerateBriefing,
}) => {
  const [now, setNow] = useState(new Date());
  const [briefing, setBriefing] = useState<string | null>(null);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState<string | null>(null);
  const [quickChat, setQuickChat] = useState('');

  // Quick-add task modal state
  const [quickTaskOpen, setQuickTaskOpen] = useState(false);
  const [qtTitle, setQtTitle] = useState('');
  const [qtDesc, setQtDesc] = useState('');
  const [qtPriority, setQtPriority] = useState('high');
  const [qtCategory, setQtCategory] = useState('mission');
  const [qtDate, setQtDate] = useState(() => getLocalDateStr());
  const [qtTime, setQtTime] = useState('');
  const [qtSaving, setQtSaving] = useState(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(t);
  }, []);

  const hour = now.getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const name = data.user.displayName || data.user.email.split('@')[0];

  const todayStr = getLocalDateStr(now);
  const pendingTasks = data.tasks.filter((t) => t.status !== 'completed');
  const completedTasks = data.tasks.filter((t) => t.status === 'completed');
  const totalTasks = data.tasks.length;
  const taskCompletionRate =
    totalTasks > 0 ? Math.round((completedTasks.length / totalTasks) * 100) : 0;
  const nextAlarm = getNextEnabledAlarm(data.alarms ?? [], now);

  const avgHabitStreak = data.habits.length
    ? Math.round(data.habits.reduce((acc, h) => acc + h.streak, 0) / data.habits.length)
    : 0;
  const habitsDoneToday = data.habits.filter((h) => h.lastCompletedDate === todayStr).length;
  const habitRate = data.habits.length
    ? Math.round((habitsDoneToday / data.habits.length) * 100)
    : 0;
  const focusMinutesTotal = data.focusSessions.reduce((acc, f) => acc + f.durationMinutes, 0);
  const productivityScore = Math.min(
    100,
    Math.round(
      taskCompletionRate * 0.55 +
        Math.min(30, avgHabitStreak * 2) +
        Math.min(15, focusMinutesTotal / 10),
    ),
  );

  const avgStudyProgress = data.studySubjects.length
    ? Math.round(
        data.studySubjects.reduce((acc, s) => acc + s.progressPercent, 0) / data.studySubjects.length,
      )
    : 0;

  const latestMetric = data.bodyMetrics[0];
  const upcomingReminders = data.reminders.filter((r) => !r.isCompleted).slice(0, 4);
  const upcomingEvents = data.calendarEvents
    .filter((e) => e.eventDate >= todayStr)
    .slice(0, 3);

  const handleRequestBriefing = async () => {
    setBriefingError(null);
    setBriefingLoading(true);
    try {
      const text = await onGenerateBriefing();
      setBriefing(text);
    } catch (err) {
      setBriefingError(err instanceof Error ? err.message : 'Could not generate briefing.');
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleQuickTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qtTitle.trim() || qtSaving) return;
    setQtSaving(true);
    try {
      await onCreateTask({
        title: qtTitle.trim(),
        description: qtDesc.trim(),
        priority: qtPriority,
        category: qtCategory,
        dueDate: qtDate,
        dueTime: qtTime,
        recurring: 'none',
      });
      setQtTitle('');
      setQtDesc('');
      setQtTime('');
      setQuickTaskOpen(false);
    } finally {
      setQtSaving(false);
    }
  };

  const handleQuickChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickChat.trim()) return;
    onQuickAskJarvis(quickChat.trim());
    setQuickChat('');
  };

  const quickModules: Array<{
    id: ModuleId;
    label: string;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }> = [
    { id: 'ai', label: 'JARVIS', detail: 'AI Assistant', icon: Cpu, accent: 'text-cyan-400' },
    { id: 'missions', label: 'Mission Control', detail: `${pendingTasks.length} pending`, icon: Target, accent: 'text-red-400' },
    { id: 'alarms', label: 'Stark Alarms', detail: `${(data.alarms ?? []).filter((a) => a.enabled).length} enabled`, icon: AlarmClock, accent: 'text-amber-300' },
    { id: 'reminders', label: 'Reminders', detail: `${upcomingReminders.length} active`, icon: BellRing, accent: 'text-cyan-300' },
    { id: 'fitness', label: 'Armor Protocol', detail: `${data.workouts.length} workouts`, icon: Dumbbell, accent: 'text-amber-400' },
    { id: 'discipline', label: 'Habit Protocol', detail: `${avgHabitStreak}d streak`, icon: Shield, accent: 'text-cyan-300' },
    { id: 'planner', label: 'Stark Calendar', detail: `${data.calendarEvents.length} events`, icon: Calendar, accent: 'text-amber-300' },
    { id: 'intelligence', label: 'Stark Notes', detail: `${data.notes.length} notes`, icon: FileText, accent: 'text-red-400' },
    { id: 'knowledge', label: 'Learning', detail: `${avgStudyProgress}% avg`, icon: BookOpen, accent: 'text-cyan-300' },
    { id: 'finance', label: 'Stark Finance', detail: `${data.transactions.length} entries`, icon: Wallet, accent: 'text-amber-400' },
    { id: 'journal', label: 'Memory Core', detail: `${data.journalEntries.length} logs`, icon: Activity, accent: 'text-red-300' },
    { id: 'utilities', label: 'Stark Ops', detail: 'Comms & Vault', icon: Briefcase, accent: 'text-slate-200' },
    { id: 'settings', label: 'Settings', detail: 'System config', icon: Settings, accent: 'text-amber-200' },
  ];

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Open Hero Section floating over the live Iron Man video */}
      <section className="relative pt-4 pb-6 lg:pt-8 lg:pb-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
        <div className="max-w-2xl">
          <div className="flex flex-wrap items-center gap-3">
            <StarkLogo size={32} compact />
            <span className="text-amber-500/45" aria-hidden="true">·</span>
            <span className="text-xs font-mono text-amber-300 tabular-nums">
              {now.toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}{' '}
              · {now.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          <h1 className="mt-4 font-display text-4xl sm:text-5xl font-bold tracking-tight text-white [text-wrap:balance] drop-shadow-[0_4px_24px_rgba(0,0,0,0.9)]">
            {greeting}, {name}.
          </h1>

          <p className="mt-3 text-sm sm:text-base text-slate-200/90 leading-relaxed max-w-xl drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
            {pendingTasks.length} active missions queued · {upcomingReminders.length} pending
            reminders · {data.habits.length} daily habit protocols online.
            {isDemo ? ' Demo Mode active — sign in to persist data.' : ''}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setQuickTaskOpen(true)}
              className="stark-btn-primary min-h-[44px] px-4 py-2 rounded-xl font-semibold text-sm flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Task</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('alarms')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-amber-400/40 bg-[#140d07]/75 backdrop-blur-md text-amber-200 font-medium text-sm hover:bg-amber-500/15 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <AlarmClock className="w-4 h-4 text-amber-300" />
              <span>Set Alarm</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-cyan-400/35 bg-[#060c14]/75 backdrop-blur-md text-cyan-200 font-medium text-sm hover:bg-cyan-500/15 transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <BellRing className="w-4 h-4 text-cyan-300" />
              <span>Create Reminder</span>
            </button>

            <button
              type="button"
              onClick={handleRequestBriefing}
              disabled={briefingLoading}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-white/15 bg-black/50 backdrop-blur-md text-slate-200 font-medium text-sm hover:border-amber-400/40 transition-colors flex items-center gap-2 whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {briefingLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 text-amber-300" />
              )}
              <span>{briefingLoading ? 'Briefing...' : 'Daily Briefing'}</span>
            </button>
          </div>

          {/* Inline JARVIS Quick Chat */}
          <form onSubmit={handleQuickChatSubmit} className="mt-4 flex items-center gap-2 max-w-xl">
            <input
              type="text"
              value={quickChat}
              onChange={(e) => setQuickChat(e.target.value)}
              placeholder="Ask JARVIS anything or say: remind me to study Java at 7 PM..."
              className="stark-input flex-1 min-h-[44px] rounded-xl px-4 text-sm placeholder:text-slate-400/80"
            />
            <button
              type="submit"
              disabled={!quickChat.trim()}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-100 text-sm font-semibold flex items-center gap-1.5 disabled:opacity-45 shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Ask JARVIS</span>
            </button>
          </form>
        </div>

        {/* Interactive Arc Reactor Centerpiece */}
        <div className="flex flex-col items-center lg:items-end shrink-0">
          <div className="flex flex-col items-center gap-3">
            <ArcReactor
              size="lg"
              state={briefingLoading ? 'thinking' : 'idle'}
              interactive
              onClick={() => onNavigate('ai')}
              label="Open JARVIS AI Assistant"
            />
            <div className="text-center">
              <div className="font-display text-sm font-bold tracking-[0.14em] text-amber-300 uppercase">
                Productivity Score · {productivityScore}%
              </div>
              <div className="text-[11px] text-slate-300/80">Tap reactor to chat with JARVIS</div>
            </div>
          </div>
        </div>
      </section>

      {/* AI Daily Briefing Output Panel */}
      {(briefing || briefingError) && (
        <section className="stark-panel-cyan rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 border-b border-cyan-400/20 pb-3 mb-4">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <h2 className="font-display text-lg font-bold text-white">Daily Mission Briefing</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setBriefing(null);
                setBriefingError(null);
              }}
              className="text-xs text-slate-300 hover:text-white px-2.5 py-1 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
          {briefingError ? (
            <p className="text-sm text-red-300">{briefingError}</p>
          ) : (
            <RichMarkdown content={briefing || ''} />
          )}
        </section>
      )}

      {/* 4-Column Translucent HUD Diagnostic Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('missions')}
          className="stark-panel-hero text-left rounded-2xl p-5 hover:border-amber-400/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Pending Tasks</span>
            <Target className="w-4 h-4 text-red-400" />
          </div>
          <div className="mt-2.5 font-display text-3xl font-bold text-amber-300 tabular-nums">
            {pendingTasks.length}
          </div>
          <div className="mt-2 text-xs text-slate-300/80 tabular-nums">
            {completedTasks.length} completed · {taskCompletionRate}% done
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('alarms')}
          className="stark-panel-hero text-left rounded-2xl p-5 hover:border-amber-400/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Next Alarm</span>
            <AlarmClock className="w-4 h-4 text-amber-400" />
          </div>
          {nextAlarm ? (
            <>
              <div className="mt-2.5 flex items-baseline gap-1.5 tabular-nums">
                <span className="font-display text-3xl font-bold text-white">
                  {formatTimeDisplay(nextAlarm.alarm.hour, nextAlarm.alarm.minute).main}
                </span>
                <span className="text-xs font-semibold text-amber-300">
                  {formatTimeDisplay(nextAlarm.alarm.hour, nextAlarm.alarm.minute).meridiem}
                </span>
              </div>
              <div className="mt-1.5 text-xs text-cyan-300/90 truncate">
                {nextAlarm.alarm.label} · {formatCountdown(nextAlarm.at, now)}
              </div>
            </>
          ) : (
            <>
              <div className="mt-2.5 font-display text-2xl font-bold text-zinc-400">None Set</div>
              <div className="mt-1.5 text-xs text-slate-400">Tap to configure alarm</div>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => onNavigate('discipline')}
          className="stark-panel-hero text-left rounded-2xl p-5 hover:border-cyan-400/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Habit Protocol</span>
            <Flame className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="mt-2.5 font-display text-3xl font-bold text-white tabular-nums">
            {avgHabitStreak}d <span className="text-base font-normal text-slate-300">avg streak</span>
          </div>
          <div className="mt-2 h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-amber-300"
              style={{ width: `${habitRate}%` }}
            />
          </div>
          <div className="mt-2 text-xs text-slate-300/80 tabular-nums">
            {habitsDoneToday}/{data.habits.length} completed today
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('missions')}
          className="stark-panel-hero text-left rounded-2xl p-5 hover:border-cyan-400/45 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Daily Productivity</span>
            <Sparkles className="w-4 h-4 text-cyan-300" />
          </div>
          <div className="mt-2.5 font-display text-3xl font-bold text-cyan-300 tabular-nums">
            {productivityScore}%
          </div>
          <div className="mt-2 text-xs text-slate-300/85 tabular-nums">
            {completedTasks.length} cleared · {focusMinutesTotal}m focus · {latestMetric?.proteinGrams ? `${latestMetric.proteinGrams}g protein` : `${avgStudyProgress}% study`}
          </div>
        </button>
      </section>

      {/* Main Command Grid: Today's Tasks + Reminders & Schedule */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 stark-panel-hero rounded-2xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
            <div>
              <h2 className="font-display text-xl font-bold text-white">Today&apos;s Missions</h2>
              <p className="text-xs text-slate-300/80">
                Active objectives awaiting execution
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('missions')}
              className="min-h-[40px] px-3.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs font-medium text-amber-200 hover:bg-amber-500/20 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Mission Control</span>
            </button>
          </div>

          <div className="mt-3 divide-y divide-white/8">
            {pendingTasks.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-300">
                All missions cleared. Create a task or ask JARVIS to plan your next objective.
              </div>
            ) : (
              pendingTasks.slice(0, 6).map((task) => (
                <div key={task.id} className="py-3.5 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onToggleTask(task.id, task.status)}
                    className="flex items-start gap-3 text-left min-w-0 flex-1 group cursor-pointer"
                  >
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-5 h-5 text-amber-400/70 group-hover:text-amber-300 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-white truncate">{task.title}</div>
                      <div className="mt-0.5 text-xs text-slate-300/80">
                        <span
                          className={`capitalize ${
                            task.priority === 'critical'
                              ? 'text-red-400'
                              : task.priority === 'high'
                              ? 'text-amber-300'
                              : ''
                          }`}
                        >
                          {task.priority}
                        </span>
                        <span aria-hidden="true"> · </span>
                        <span className="capitalize">{task.category}</span>
                        {task.dueDate && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {task.dueDate}
                              {task.dueTime ? ` ${task.dueTime}` : ''}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right Column: Reminders & Calendar Overview */}
        <div className="space-y-6">
          <div className="stark-panel-hero rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-red-400" />
                <h2 className="font-display text-lg font-bold text-white">Upcoming Reminders</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('reminders')}
                className="text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                Open
              </button>
            </div>
            <div className="mt-3 space-y-3">
              {upcomingReminders.length === 0 ? (
                <p className="text-xs text-slate-300/80 py-2">No active reminders queued.</p>
              ) : (
                upcomingReminders.map((rem) => (
                  <div key={rem.id} className="text-sm">
                    <div className="text-slate-100 font-medium truncate">{rem.title}</div>
                    <div className="text-xs text-cyan-300/80 font-mono tabular-nums mt-0.5">
                      {rem.remindAt.replace('T', ' ')}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="stark-panel-hero rounded-2xl p-6">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-amber-400" />
                <h2 className="font-display text-lg font-bold text-white">Schedule</h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('planner')}
                className="text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                Calendar
              </button>
            </div>
            <div className="mt-3 space-y-3">
              {upcomingEvents.length === 0 ? (
                <p className="text-xs text-slate-300/80 py-2">No upcoming events scheduled.</p>
              ) : (
                upcomingEvents.map((evt) => (
                  <div key={evt.id} className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-slate-100 font-medium truncate">{evt.title}</span>
                    <span className="text-xs text-slate-300 font-mono tabular-nums shrink-0">
                      {evt.eventDate} {evt.startTime}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Quick Access Modules + Recent Activity */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-xl font-bold text-white">Operating Modules</h2>
            <span className="text-xs text-slate-300/80">Direct access across STARKCORE</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {quickModules.map((mod) => {
              const Icon = mod.icon;
              return (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onNavigate(mod.id)}
                  className="stark-panel-hero rounded-xl p-4 text-left hover:border-amber-400/50 transition-all flex items-center gap-3 cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                    <Icon className={`w-4 h-4 ${mod.accent}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{mod.label}</div>
                    <div className="text-[11px] text-slate-300/75 truncate">{mod.detail}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="stark-panel-hero rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white pb-3 border-b border-white/10">
              Recent Activity
            </h2>
            <div className="mt-4 space-y-3 text-xs text-slate-200/90">
              {data.workouts[0] && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Workout: {data.workouts[0].title}</span>
                  <span className="font-mono text-amber-300 tabular-nums shrink-0">
                    {data.workouts[0].workoutDate}
                  </span>
                </div>
              )}
              {data.notes[0] && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Note: {data.notes[0].title}</span>
                  <span className="text-cyan-300 shrink-0">Stark Notes</span>
                </div>
              )}
              {data.journalEntries[0] && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Log: {data.journalEntries[0].title}</span>
                  <span className="font-mono text-slate-300 tabular-nums shrink-0">
                    {data.journalEntries[0].entryDate}
                  </span>
                </div>
              )}
              {data.transactions[0] && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Finance: {data.transactions[0].description}</span>
                  <span
                    className={`font-mono tabular-nums shrink-0 ${
                      data.transactions[0].type === 'income' ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {data.transactions[0].type === 'income' ? '+' : '-'}$
                    {data.transactions[0].amount.toFixed(0)}
                  </span>
                </div>
              )}
              {data.focusSessions[0] && (
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">Focus: {data.focusSessions[0].taskTitle}</span>
                  <span className="font-mono text-amber-300 tabular-nums shrink-0">
                    {data.focusSessions[0].durationMinutes}m
                  </span>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('journal')}
            className="mt-6 w-full min-h-[42px] rounded-xl border border-amber-500/25 bg-white/[0.04] text-xs font-medium text-amber-200 hover:bg-amber-500/12 transition-colors cursor-pointer"
          >
            Open Memory Core Timeline
          </button>
        </div>
      </section>

      {/* Quick-Add Task Modal */}
      {quickTaskOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setQuickTaskOpen(false)}
        >
          <form
            onSubmit={handleQuickTaskSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md stark-panel rounded-2xl p-6 space-y-4 border border-amber-400/35"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-red-400" />
                Quick Add Task
              </h3>
              <button
                type="button"
                onClick={() => setQuickTaskOpen(false)}
                className="text-zinc-400 hover:text-white p-1 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Task Title</label>
              <input
                type="text"
                required
                autoFocus
                value={qtTitle}
                onChange={(e) => setQtTitle(e.target.value)}
                placeholder="e.g., Complete Java OOP assignment"
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Description (optional)</label>
              <input
                type="text"
                value={qtDesc}
                onChange={(e) => setQtDesc(e.target.value)}
                placeholder="Notes or deadline context"
                className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Priority</label>
                <select
                  value={qtPriority}
                  onChange={(e) => setQtPriority(e.target.value)}
                  className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                >
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Category</label>
                <select
                  value={qtCategory}
                  onChange={(e) => setQtCategory(e.target.value)}
                  className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm"
                >
                  <option value="mission">Mission</option>
                  <option value="work">Work</option>
                  <option value="study">Study</option>
                  <option value="fitness">Fitness</option>
                  <option value="finance">Finance</option>
                  <option value="personal">Personal</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Due Date</label>
                <input
                  type="date"
                  value={qtDate}
                  onChange={(e) => setQtDate(e.target.value)}
                  className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Due Time</label>
                <input
                  type="time"
                  value={qtTime}
                  onChange={(e) => setQtTime(e.target.value)}
                  className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setQuickTaskOpen(false)}
                className="min-h-[44px] px-4 rounded-xl border border-white/15 text-sm text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={qtSaving || !qtTitle.trim()}
                className="stark-btn-primary min-h-[44px] px-5 rounded-xl text-sm font-semibold disabled:opacity-50 cursor-pointer"
              >
                {qtSaving ? 'Saving...' : 'Add Task'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
