import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Crosshair,
  Maximize2,
  Minimize2,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CalendarEventItem,
  FocusSessionItem,
  ReminderItem,
  TaskItem,
} from '../types/starkcore';
import { ArcReactor } from '../components/StarkBrand';

interface TimePlannerProps {
  events: CalendarEventItem[];
  reminders: ReminderItem[];
  tasks: TaskItem[];
  focusSessions: FocusSessionItem[];
  onCreateEvent: (payload: {
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    category: string;
    notes: string;
  }) => Promise<void>;
  onUpdateEvent: (
    id: number,
    payload: {
      title: string;
      eventDate: string;
      startTime: string;
      endTime: string;
      category: string;
      notes: string;
    },
  ) => Promise<void>;
  onDeleteEvent: (id: number) => Promise<void>;
  onCreateReminder: (title: string, remindAt: string, recurring: string) => Promise<void>;
  onToggleReminder: (id: number, isCompleted: boolean) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
  onLogSession: (taskTitle: string, durationMinutes: number, mode: string) => Promise<void>;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TimePlannerModule: React.FC<TimePlannerProps> = ({
  events,
  reminders,
  tasks,
  focusSessions,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
  onCreateReminder,
  onToggleReminder,
  onDeleteReminder,
  onLogSession,
}) => {
  const [tab, setTab] = useState<'calendar' | 'reminders' | 'focus'>('calendar');
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  // Event form state
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [category, setCategory] = useState('command');
  const [notes, setNotes] = useState('');

  // Reminder state
  const [remTitle, setRemTitle] = useState('');
  const [remindAt, setRemindAt] = useState(
    new Date(Date.now() + 3600000).toISOString().slice(0, 16),
  );
  const [remRecurring, setRemRecurring] = useState('none');
  const [permStatus, setPermStatus] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  // Focus timer state
  const [presetMinutes, setPresetMinutes] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [distractionFree, setDistractionFree] = useState(false);
  const [focusTaskTitle, setFocusTaskTitle] = useState(
    tasks.find((t) => t.status !== 'completed')?.title || 'Deep Engineering Sprint',
  );

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          void onLogSession(
            focusTaskTitle,
            presetMinutes,
            presetMinutes === 25 ? 'pomodoro' : 'deep_work',
          );
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, onLogSession, focusTaskTitle, presetMinutes]);

  // Calendar grid generation
  const monthGrid = useMemo(() => {
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ dateStr: string; day: number; inMonth: boolean }> = [];

    for (let i = 0; i < firstDayIndex; i++) {
      cells.push({ dateStr: '', day: 0, inMonth: false });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const m = String(month + 1).padStart(2, '0');
      const d = String(day).padStart(2, '0');
      cells.push({ dateStr: `${year}-${m}-${d}`, day, inMonth: true });
    }
    return cells;
  }, [viewMonth]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, number>();
    events.forEach((e) => map.set(e.eventDate, (map.get(e.eventDate) || 0) + 1));
    return map;
  }, [events]);

  const remindersByDate = useMemo(() => {
    const map = new Map<string, number>();
    reminders
      .filter((r) => !r.isCompleted)
      .forEach((r) => {
        const d = r.remindAt.slice(0, 10);
        map.set(d, (map.get(d) || 0) + 1);
      });
    return map;
  }, [reminders]);

  const dayEvents = events.filter((e) => e.eventDate === selectedDate);
  const totalFocusMinutes = focusSessions.reduce((acc, s) => acc + s.durationMinutes, 0);
  const pendingRemindersCount = reminders.filter((r) => !r.isCompleted).length;

  const resetEventForm = () => {
    setEditingEventId(null);
    setTitle('');
    setStartTime('09:00');
    setEndTime('10:00');
    setCategory('command');
    setNotes('');
  };

  const handleEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    if (editingEventId !== null) {
      await onUpdateEvent(editingEventId, {
        title: title.trim(),
        eventDate: selectedDate,
        startTime,
        endTime,
        category,
        notes: notes.trim(),
      });
    } else {
      await onCreateEvent({
        title: title.trim(),
        eventDate: selectedDate,
        startTime,
        endTime,
        category,
        notes: notes.trim(),
      });
    }
    resetEventForm();
  };

  const startEditEvent = (evt: CalendarEventItem) => {
    setEditingEventId(evt.id);
    setSelectedDate(evt.eventDate);
    setTitle(evt.title);
    setStartTime(evt.startTime);
    setEndTime(evt.endTime || '');
    setCategory(evt.category);
    setNotes(evt.notes || '');
  };

  const requestPush = async () => {
    if (typeof Notification === 'undefined') {
      setPermStatus('unsupported');
      return;
    }
    const result = await Notification.requestPermission();
    setPermStatus(result);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const formattedTimer = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      className={
        distractionFree && tab === 'focus'
          ? 'fixed inset-0 z-50 bg-[#040507] flex flex-col items-center justify-center p-6'
          : 'space-y-6'
      }
    >
      {!(distractionFree && tab === 'focus') && (
        <div className="stark-panel rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
              <Calendar className="w-6 h-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
                Stark Calendar
              </h1>
              <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                {events.length} events · {pendingRemindersCount} active reminders ·{' '}
                {totalFocusMinutes}m focus logged
              </p>
            </div>
          </div>

          <div className="flex items-center p-1 rounded-xl bg-black/40 border border-white/10 self-start sm:self-auto">
            {(
              [
                { id: 'calendar', label: 'Calendar' },
                { id: 'reminders', label: `Reminders (${pendingRemindersCount})` },
                { id: 'focus', label: 'Focus Timer' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  tab === t.id
                    ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {tab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Monthly Grid + Agenda */}
          <div className="lg:col-span-2 space-y-6">
            <div className="stark-panel rounded-2xl p-5 sm:p-6">
              <div className="flex items-center justify-between mb-5">
                <h2 className="font-display text-xl font-bold text-white">
                  {viewMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() - 1, 1))
                    }
                    aria-label="Previous month"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-white/10 bg-black/40 text-slate-200 hover:border-amber-400/50 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const d = new Date();
                      setViewMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                      setSelectedDate(todayStr);
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-white/10 bg-black/40 text-xs text-amber-300 hover:border-amber-400/50 cursor-pointer"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewMonth(new Date(viewMonth.getFullYear(), viewMonth.getMonth() + 1, 1))
                    }
                    aria-label="Next month"
                    className="min-h-[38px] min-w-[38px] rounded-lg border border-white/10 bg-black/40 text-slate-200 hover:border-amber-400/50 flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-mono text-slate-400 mb-2">
                {WEEKDAYS.map((wd) => (
                  <div key={wd} className="py-1">
                    {wd}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {monthGrid.map((cell, idx) => {
                  if (!cell.inMonth) return <div key={`empty-${idx}`} className="h-12 sm:h-14" />;
                  const evCount = eventsByDate.get(cell.dateStr) || 0;
                  const remCount = remindersByDate.get(cell.dateStr) || 0;
                  const isSelected = cell.dateStr === selectedDate;
                  const isToday = cell.dateStr === todayStr;

                  return (
                    <button
                      key={cell.dateStr}
                      type="button"
                      onClick={() => setSelectedDate(cell.dateStr)}
                      className={`h-12 sm:h-14 rounded-xl border p-1.5 flex flex-col items-center justify-between transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-gradient-to-br from-red-800/75 to-amber-500/25 border-amber-400 text-white shadow-[0_0_16px_rgba(245,158,11,0.28)]'
                          : isToday
                          ? 'bg-cyan-500/10 border-cyan-400/45 text-cyan-200'
                          : 'bg-black/30 border-white/8 text-slate-200 hover:border-amber-500/35'
                      }`}
                    >
                      <span className="text-xs font-mono tabular-nums font-medium">{cell.day}</span>
                      <div className="flex items-center gap-1">
                        {evCount > 0 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title={`${evCount} event(s)`} />
                        )}
                        {remCount > 0 && (
                          <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" title={`${remCount} reminder(s)`} />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selected Day Agenda */}
            <div className="stark-panel rounded-2xl p-6">
              <div className="flex items-center justify-between pb-3 border-b border-white/10">
                <h3 className="font-display text-lg font-bold text-white">
                  Agenda for <span className="font-mono text-amber-300">{selectedDate}</span>
                </h3>
                <span className="text-xs text-slate-300 tabular-nums">{dayEvents.length} events</span>
              </div>
              <div className="mt-3 divide-y divide-white/8">
                {dayEvents.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-300">
                    No events scheduled for this date.
                  </p>
                ) : (
                  dayEvents.map((evt) => (
                    <div key={evt.id} className="py-3.5 flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-4 min-w-0">
                        <span className="font-mono text-xs text-amber-300 tabular-nums shrink-0">
                          {evt.startTime}
                          {evt.endTime ? ` – ${evt.endTime}` : ''}
                        </span>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-white truncate">{evt.title}</div>
                          <div className="text-xs text-slate-400 capitalize">
                            {evt.category}
                            {evt.notes ? ` · ${evt.notes}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditEvent(evt)}
                          aria-label="Edit event"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-amber-300 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEvent(evt.id)}
                          aria-label="Delete event"
                          className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-400 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Add / Edit Event Form */}
          <form onSubmit={handleEventSubmit} className="stark-panel rounded-2xl p-6 space-y-4 h-fit">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">
                {editingEventId !== null ? 'Edit Event' : 'Schedule Event'}
              </h2>
              {editingEventId !== null && (
                <button
                  type="button"
                  onClick={resetEventForm}
                  className="text-xs text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel</span>
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Date</label>
              <input
                type="date"
                required
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Title</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Stark Lab Architecture Sync"
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Start</label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">End</label>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                <option value="command">Command Work</option>
                <option value="fitness">Fitness</option>
                <option value="study">Study</option>
                <option value="meeting">Meeting</option>
                <option value="routine">Daily Routine</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional details"
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
            >
              {editingEventId !== null ? 'Update Event' : 'Add Event'}
            </button>
          </form>
        </div>
      )}

      {tab === 'reminders' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!remTitle.trim() || !remindAt) return;
              await onCreateReminder(remTitle.trim(), remindAt, remRecurring);
              setRemTitle('');
            }}
            className="stark-panel rounded-2xl p-6 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white">New Reminder</h2>
              <Bell className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Message</label>
              <input
                type="text"
                required
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Review system telemetry at 8 PM"
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Date &amp; Time</label>
              <input
                type="datetime-local"
                required
                value={remindAt}
                onChange={(e) => setRemindAt(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3.5 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Repeat</label>
              <select
                value={remRecurring}
                onChange={(e) => setRemRecurring(e.target.value)}
                className="stark-input w-full min-h-[44px] rounded-xl px-3 text-sm"
              >
                <option value="none">One-time</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>
            <button
              type="submit"
              className="stark-btn-primary w-full min-h-[44px] rounded-xl font-semibold text-sm cursor-pointer"
            >
              Set Reminder
            </button>
            {permStatus !== 'granted' && permStatus !== 'unsupported' && (
              <button
                type="button"
                onClick={requestPush}
                className="w-full min-h-[40px] rounded-xl border border-cyan-400/35 bg-cyan-500/10 text-xs text-cyan-200 hover:bg-cyan-500/20 cursor-pointer"
              >
                Enable Browser Alerts
              </button>
            )}
          </form>

          <div className="lg:col-span-2 stark-panel rounded-2xl p-6">
            <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
              Active &amp; Completed Reminders
            </h2>
            <div className="mt-3 divide-y divide-white/8">
              {reminders.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-300">
                  No reminders scheduled yet.
                </p>
              ) : (
                reminders.map((r) => (
                  <div key={r.id} className="py-3.5 flex items-center justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => onToggleReminder(r.id, !r.isCompleted)}
                      className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                    >
                      {r.isCompleted ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <div
                          className={`text-sm font-medium ${
                            r.isCompleted ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {r.title}
                        </div>
                        <div className="text-xs text-slate-300 font-mono tabular-nums mt-0.5">
                          {r.remindAt.replace('T', ' ')} · {r.recurring}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(r.id)}
                      aria-label="Delete reminder"
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'focus' && (
        <div
          className={
            distractionFree
              ? 'w-full max-w-lg text-center space-y-6'
              : 'grid grid-cols-1 lg:grid-cols-3 gap-6'
          }
        >
          <div
            className={`${
              distractionFree ? '' : 'lg:col-span-2'
            } stark-panel-cyan rounded-2xl p-8 flex flex-col items-center text-center`}
          >
            <div className="w-full flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setDistractionFree((v) => !v)}
                className="text-xs text-slate-300 hover:text-amber-300 flex items-center gap-1.5 cursor-pointer"
              >
                {distractionFree ? (
                  <>
                    <Minimize2 className="w-4 h-4" />
                    <span>Exit Fullscreen</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-4 h-4" />
                    <span>Distraction-Free</span>
                  </>
                )}
              </button>
            </div>

            <div className="flex items-center gap-2 p-1 rounded-xl bg-black/40 border border-white/10">
              {[15, 25, 50, 90].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setPresetMinutes(m);
                    setSecondsLeft(m * 60);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer ${
                    presetMinutes === m
                      ? 'bg-gradient-to-r from-red-700 to-amber-500 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m}m
                </button>
              ))}
            </div>

            <div className="my-6">
              <ArcReactor size="md" state={running ? 'thinking' : 'idle'} />
            </div>

            <div className="font-mono text-6xl sm:text-7xl font-bold tracking-tight text-white tabular-nums">
              {formattedTimer}
            </div>

            <div className="w-full max-w-sm mt-6 mb-6">
              <label className="block text-xs text-slate-300 mb-1.5">Active Focus Target</label>
              <input
                type="text"
                value={focusTaskTitle}
                onChange={(e) => setFocusTaskTitle(e.target.value)}
                className="stark-input w-full min-h-[42px] rounded-xl px-3.5 text-sm text-center"
              />
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setRunning((r) => !r)}
                className="stark-btn-primary min-h-[46px] px-7 rounded-xl font-semibold text-sm flex items-center gap-2 cursor-pointer"
              >
                {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{running ? 'Pause' : 'Start Focus'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSecondsLeft(presetMinutes * 60);
                }}
                className="min-h-[46px] px-4 rounded-xl border border-white/15 bg-black/40 text-sm text-slate-200 hover:bg-white/10 flex items-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRunning(false);
                  void onLogSession(focusTaskTitle, presetMinutes, 'manual');
                }}
                className="min-h-[46px] px-4 rounded-xl border border-amber-400/40 bg-amber-500/12 text-xs font-semibold text-amber-200 hover:bg-amber-500/20 flex items-center gap-2 cursor-pointer"
              >
                <Crosshair className="w-4 h-4" />
                <span>Log Session</span>
              </button>
            </div>
          </div>

          {!distractionFree && (
            <div className="stark-panel rounded-2xl p-6">
              <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
                Session Log
              </h2>
              <div className="mt-3 space-y-3 max-h-96 overflow-y-auto">
                {focusSessions.length === 0 ? (
                  <p className="text-xs text-slate-300 py-8 text-center">
                    No focus sessions recorded yet.
                  </p>
                ) : (
                  focusSessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 text-sm py-2 border-b border-white/8"
                    >
                      <div className="min-w-0">
                        <div className="text-slate-100 font-medium truncate">{s.taskTitle}</div>
                        <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                          {new Date(s.completedAt).toLocaleDateString()}
                        </div>
                      </div>
                      <span className="font-mono text-xs text-amber-300 tabular-nums shrink-0">
                        {s.durationMinutes}m
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
