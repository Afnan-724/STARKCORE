import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  History,
  Pencil,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ReminderItem } from '../types/starkcore';
import {
  WEEKDAY_LABELS,
  formatRepeatSummary,
  getLocalNowIsoMinute,
} from '../lib/alarmAudio';

interface RemindersModuleProps {
  reminders: ReminderItem[];
  onCreateReminder: (payload: {
    title: string;
    description: string;
    remindAt: string;
    recurring: 'none' | 'daily' | 'weekly' | 'custom';
    recurrenceDays: number[];
  }) => Promise<void>;
  onUpdateReminder: (id: number, updates: Partial<ReminderItem>) => Promise<void>;
  onDeleteReminder: (id: number) => Promise<void>;
  onRequestNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  notificationPermission: NotificationPermission | 'unsupported';
  onAskJarvis: (prompt: string) => void;
}

type ReminderTab = 'upcoming' | 'overdue' | 'completed' | 'history';

export function RemindersModule({
  reminders,
  onCreateReminder,
  onUpdateReminder,
  onDeleteReminder,
  onRequestNotifications,
  notificationPermission,
  onAskJarvis,
}: RemindersModuleProps) {
  const defaultRemindAt = () => {
    const d = new Date(Date.now() + 60 * 60 * 1000);
    return getLocalNowIsoMinute(d);
  };

  const [tab, setTab] = useState<ReminderTab>('upcoming');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [remindAt, setRemindAt] = useState(defaultRemindAt);
  const [recurring, setRecurring] = useState<'none' | 'daily' | 'weekly' | 'custom'>('none');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([1, 3, 5]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const nowIso = getLocalNowIsoMinute();

  const { upcoming, overdue, completed, history } = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matches = (r: ReminderItem) =>
      !q ||
      r.title.toLowerCase().includes(q) ||
      (r.description || '').toLowerCase().includes(q);

    const active = reminders.filter((r) => !r.isCompleted && matches(r));
    return {
      upcoming: active
        .filter((r) => r.remindAt >= nowIso)
        .sort((a, b) => a.remindAt.localeCompare(b.remindAt)),
      overdue: active
        .filter((r) => r.remindAt < nowIso)
        .sort((a, b) => b.remindAt.localeCompare(a.remindAt)),
      completed: reminders
        .filter((r) => r.isCompleted && matches(r))
        .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt)),
      history: reminders
        .filter((r) => (r.isTriggered || r.isCompleted) && matches(r))
        .sort((a, b) => (b.updatedAt || b.remindAt).localeCompare(a.updatedAt || a.remindAt)),
    };
  }, [reminders, search, nowIso]);

  const activeList =
    tab === 'upcoming' ? upcoming : tab === 'overdue' ? overdue : tab === 'completed' ? completed : history;

  const toggleDay = (d: number) => {
    setRecurrenceDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b),
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setDescription('');
    setRemindAt(defaultRemindAt());
    setRecurring('none');
    setRecurrenceDays([1, 3, 5]);
    setFormError(null);
  };

  const startEdit = (r: ReminderItem) => {
    setEditingId(r.id);
    setTitle(r.title);
    setDescription(r.description || '');
    setRemindAt(r.remindAt.slice(0, 16));
    const rec = ['none', 'daily', 'weekly', 'custom'].includes(r.recurring)
      ? (r.recurring as 'none' | 'daily' | 'weekly' | 'custom')
      : 'none';
    setRecurring(rec);
    setRecurrenceDays(Array.isArray(r.recurrenceDays) ? [...r.recurrenceDays] : []);
    setFormError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !remindAt) {
      setFormError('Title and date/time are required.');
      return;
    }
    if (recurring === 'custom' && recurrenceDays.length === 0) {
      setFormError('Select at least one repeat day for custom recurrence.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editingId !== null) {
        await onUpdateReminder(editingId, {
          title: title.trim(),
          description: description.trim(),
          remindAt,
          recurring,
          recurrenceDays: recurring === 'custom' ? recurrenceDays : [],
          isTriggered: false,
        });
      } else {
        await onCreateReminder({
          title: title.trim(),
          description: description.trim(),
          remindAt,
          recurring,
          recurrenceDays: recurring === 'custom' ? recurrenceDays : [],
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save reminder.');
    } finally {
      setSaving(false);
    }
  };

  const formatRemindDate = (iso: string) => {
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso.replace('T', ' ');
    return parsed.toLocaleString([], {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const formatRecurrenceLabel = (r: ReminderItem) => {
    if (r.recurring === 'daily') return 'Daily';
    if (r.recurring === 'weekly') return 'Weekly';
    if (r.recurring === 'custom') return `Custom: ${formatRepeatSummary(r.recurrenceDays)}`;
    return 'One-time';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="stark-panel p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-500/25 to-red-600/20 border border-cyan-400/35 flex items-center justify-center shrink-0">
            <BellRing className="w-6 h-6 text-cyan-300" />
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.26em] text-cyan-400/90">
              INDEPENDENT ALERT ENGINE
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              JARVIS Reminders
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              One-time, daily, weekly, and custom recurring reminders with overdue tracking and natural-language JARVIS creation.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onAskJarvis('JARVIS, remind me to study Java tomorrow at 7 PM.')}
            className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-red-600/80 to-amber-500/80 hover:from-red-500 hover:to-amber-400 text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            Ask JARVIS to Set One
          </button>
          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap"
            >
              <Bell className="w-4 h-4" />
              Enable Notifications
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="stark-panel p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Upcoming</div>
          <div className="text-2xl sm:text-3xl font-bold text-cyan-300 tabular-nums mt-1">{upcoming.length}</div>
        </div>
        <div className="stark-panel p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Overdue</div>
          <div className={`text-2xl sm:text-3xl font-bold tabular-nums mt-1 ${overdue.length > 0 ? 'text-red-400' : 'text-zinc-300'}`}>
            {overdue.length}
          </div>
        </div>
        <div className="stark-panel p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">Completed</div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-300 tabular-nums mt-1">{completed.length}</div>
        </div>
        <div className="stark-panel p-4">
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">History</div>
          <div className="text-2xl sm:text-3xl font-bold text-amber-300 tabular-nums mt-1">{history.length}</div>
        </div>
      </div>

      {/* Create / Edit Form */}
      <form onSubmit={handleSubmit} className="stark-panel p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            {editingId !== null ? <Pencil className="w-4 h-4 text-amber-400" /> : <Plus className="w-4 h-4 text-cyan-400" />}
            {editingId !== null ? 'Edit Reminder' : 'Create Reminder'}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Reminder Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Study Java Collections"
              className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3.5 text-white placeholder:text-zinc-500 text-sm focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={remindAt}
              onChange={(e) => setRemindAt(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3.5 text-white text-sm font-mono focus:border-cyan-400/60 focus:outline-none"
            />
          </div>
          <div className="md:col-span-3">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Recurrence
            </label>
            <select
              value={recurring}
              onChange={(e) => setRecurring(e.target.value as 'none' | 'daily' | 'weekly' | 'custom')}
              className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3 text-white text-sm focus:border-cyan-400/60 focus:outline-none"
            >
              <option value="none">One-time</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="custom">Custom Days</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
            Description (optional)
          </label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Extra notes, links, or checklist details"
            className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3.5 text-white placeholder:text-zinc-500 text-sm focus:border-cyan-400/60 focus:outline-none"
          />
        </div>

        {recurring === 'custom' && (
          <div className="space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Repeat On Selected Days
            </div>
            <div className="flex flex-wrap gap-2">
              {WEEKDAY_LABELS.map((dLabel, idx) => {
                const active = recurrenceDays.includes(idx);
                return (
                  <button
                    key={dLabel}
                    type="button"
                    onClick={() => toggleDay(idx)}
                    className={`min-h-[44px] min-w-[52px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                        : 'bg-black/40 border-white/10 text-zinc-400 hover:border-white/25'
                    }`}
                  >
                    {dLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {formError && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-400/30 rounded-xl px-3 py-2">
            {formError}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white text-sm font-semibold flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <BellRing className="w-4 h-4" />
            {saving ? 'Saving...' : editingId !== null ? 'Update Reminder' : 'Save Reminder'}
          </button>
        </div>
      </form>

      {/* Tabs + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'upcoming', label: 'Upcoming', count: upcoming.length, icon: CalendarClock },
              { id: 'overdue', label: 'Overdue', count: overdue.length, icon: AlertTriangle },
              { id: 'completed', label: 'Completed', count: completed.length, icon: CheckCircle2 },
              { id: 'history', label: 'History', count: history.length, icon: History },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[42px] px-3.5 rounded-xl text-xs sm:text-sm font-semibold border flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  selected
                    ? item.id === 'overdue'
                      ? 'bg-red-500/20 border-red-400/50 text-red-200'
                      : 'bg-cyan-500/20 border-cyan-400/45 text-cyan-100'
                    : 'bg-white/5 border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                {item.label} ({item.count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reminders..."
            className="w-full min-h-[42px] rounded-xl bg-black/50 border border-white/15 pl-9 pr-3 text-sm text-white placeholder:text-zinc-500 focus:border-cyan-400/50 focus:outline-none"
          />
        </div>
      </div>

      {/* Reminder Cards */}
      <div className="space-y-3">
        {activeList.length === 0 ? (
          <div className="stark-panel p-10 text-center text-zinc-400">
            <BellRing className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
            <p className="text-sm font-medium text-zinc-300">No {tab} reminders</p>
            <p className="text-xs text-zinc-500 mt-1">
              Use the form above or ask JARVIS in natural language to schedule one with confirmation.
            </p>
          </div>
        ) : (
          activeList.map((r) => {
            const isOverdue = !r.isCompleted && r.remindAt < nowIso;
            return (
              <div
                key={r.id}
                className={`stark-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isOverdue ? 'border-red-500/40 bg-red-950/15' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onUpdateReminder(r.id, { isCompleted: !r.isCompleted })}
                    aria-label={r.isCompleted ? 'Mark incomplete' : 'Mark completed'}
                    className={`mt-0.5 w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                      r.isCompleted
                        ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-300'
                        : 'bg-black/40 border-white/20 hover:border-cyan-400/60 text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <div
                      className={`text-sm sm:text-base font-semibold ${
                        r.isCompleted ? 'line-through text-zinc-500' : 'text-white'
                      }`}
                    >
                      {r.title}
                    </div>
                    {r.description && (
                      <p className="text-xs sm:text-sm text-zinc-400 mt-0.5 break-words">{r.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono">
                      <span
                        className={`px-2 py-0.5 rounded-md border ${
                          isOverdue
                            ? 'bg-red-500/15 border-red-400/35 text-red-300'
                            : 'bg-white/5 border-white/10 text-zinc-300'
                        }`}
                      >
                        {formatRemindDate(r.remindAt)}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 text-cyan-300 flex items-center gap-1">
                        <Repeat className="w-3 h-3" />
                        {formatRecurrenceLabel(r)}
                      </span>
                      {r.isTriggered && !r.isCompleted && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/30 text-amber-300">
                          Notified
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => startEdit(r)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center justify-center"
                    aria-label="Edit reminder"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(r.id)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-400/25 text-red-300 flex items-center justify-center"
                    aria-label="Delete reminder"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
