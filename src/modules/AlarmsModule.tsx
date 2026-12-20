import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  History,
  Info,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { AlarmHistoryItem, AlarmItem, AlarmSoundId } from '../types/starkcore';
import {
  ALARM_SOUND_OPTIONS,
  WEEKDAY_LABELS,
  computeNextAlarmOccurrence,
  formatCountdown,
  formatRepeatSummary,
  formatTimeDisplay,
  getNextEnabledAlarm,
  getUserTimezone,
  pad2,
  playAlarmSoundOnce,
  unlockAlarmAudio,
} from '../lib/alarmAudio';

interface AlarmsModuleProps {
  alarms: AlarmItem[];
  alarmHistory: AlarmHistoryItem[];
  onCreateAlarm: (payload: {
    label: string;
    hour: number;
    minute: number;
    repeatDays: number[];
    sound: AlarmSoundId | string;
    timezone: string;
    enabled: boolean;
  }) => Promise<void>;
  onUpdateAlarm: (id: number, updates: Partial<AlarmItem>) => Promise<void>;
  onDeleteAlarm: (id: number) => Promise<void>;
  onRequestNotifications: () => Promise<NotificationPermission | 'unsupported'>;
  notificationPermission: NotificationPermission | 'unsupported';
  onTestAlarm: (alarm: AlarmItem) => void;
}

export function AlarmsModule({
  alarms,
  alarmHistory,
  onCreateAlarm,
  onUpdateAlarm,
  onDeleteAlarm,
  onRequestNotifications,
  notificationPermission,
  onTestAlarm,
}: AlarmsModuleProps) {
  const [now, setNow] = useState(() => new Date());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [label, setLabel] = useState('');
  const [hour, setHour] = useState(7);
  const [minute, setMinute] = useState(0);
  const [repeatDays, setRepeatDays] = useState<number[]>([]);
  const [sound, setSound] = useState<AlarmSoundId>('arc_chime');
  const [saving, setSaving] = useState(false);
  const [activeTab, setActiveTab] = useState<'alarms' | 'history'>('alarms');
  const [formError, setFormError] = useState<string | null>(null);

  const timezone = useMemo(() => getUserTimezone(), []);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(t);
  }, []);

  const nextAlarm = useMemo(() => getNextEnabledAlarm(alarms, now), [alarms, now]);
  const enabledCount = useMemo(() => alarms.filter((a) => a.enabled).length, [alarms]);

  const toggleRepeatDay = (day: number) => {
    setRepeatDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b),
    );
  };

  const resetForm = () => {
    setEditingId(null);
    setLabel('');
    setHour(7);
    setMinute(0);
    setRepeatDays([]);
    setSound('arc_chime');
    setFormError(null);
  };

  const startEdit = (alarm: AlarmItem) => {
    setEditingId(alarm.id);
    setLabel(alarm.label);
    setHour(alarm.hour);
    setMinute(alarm.minute);
    setRepeatDays(Array.isArray(alarm.repeatDays) ? [...alarm.repeatDays] : []);
    setSound((alarm.sound as AlarmSoundId) || 'arc_chime');
    setFormError(null);
    setActiveTab('alarms');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    unlockAlarmAudio();
    const cleanLabel = label.trim() || 'Stark Alarm';
    setSaving(true);
    setFormError(null);
    try {
      if (editingId !== null) {
        await onUpdateAlarm(editingId, {
          label: cleanLabel,
          hour,
          minute,
          repeatDays,
          sound,
          timezone,
        });
      } else {
        await onCreateAlarm({
          label: cleanLabel,
          hour,
          minute,
          repeatDays,
          sound,
          timezone,
          enabled: true,
        });
      }
      resetForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save alarm.');
    } finally {
      setSaving(false);
    }
  };

  const handlePreviewSound = () => {
    unlockAlarmAudio();
    playAlarmSoundOnce(sound);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="stark-panel p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600/30 to-amber-500/20 border border-amber-400/30 flex items-center justify-center shrink-0">
            <AlarmClock className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.26em] text-amber-400/90">
              STARKCORE TIME CONTROL
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight mt-0.5">
              Stark Alarm System
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Persistent local-time alarms with repeat schedules, custom Web Audio chimes, snooze, and full history.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2.5 rounded-xl bg-black/50 border border-white/10 text-right">
            <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
              Local Zone • {timezone}
            </div>
            <div className="text-sm font-semibold text-white tabular-nums mt-0.5">
              {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </div>
          </div>

          {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[44px] px-4 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              <Bell className="w-4 h-4" />
              Enable Alerts
            </button>
          )}
          {notificationPermission === 'granted' && (
            <div className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4" />
              Alerts Permitted
            </div>
          )}
        </div>
      </div>

      {/* Next Alarm + Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="stark-panel p-5">
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-500">Next Active Alarm</div>
          {nextAlarm ? (
            <div className="mt-2">
              <div className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-3xl font-bold text-white">
                  {formatTimeDisplay(nextAlarm.alarm.hour, nextAlarm.alarm.minute).main}
                </span>
                <span className="text-sm font-semibold text-amber-400">
                  {formatTimeDisplay(nextAlarm.alarm.hour, nextAlarm.alarm.minute).meridiem}
                </span>
                <span className="ml-2 text-xs font-mono text-cyan-300">
                  {formatCountdown(nextAlarm.at, now)}
                </span>
              </div>
              <div className="text-xs text-zinc-400 mt-1 truncate">{nextAlarm.alarm.label}</div>
            </div>
          ) : (
            <div className="mt-2 text-sm text-zinc-400 flex items-center gap-2">
              <BellOff className="w-4 h-4 text-zinc-500" />
              No active alarms scheduled
            </div>
          )}
        </div>

        <div className="stark-panel p-5">
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-500">Active / Total</div>
          <div className="mt-2 text-3xl font-bold text-white tabular-nums">
            {enabledCount} <span className="text-lg font-medium text-zinc-500">/ {alarms.length}</span>
          </div>
          <div className="text-xs text-zinc-400 mt-1">Stored in your persistent account</div>
        </div>

        <div className="stark-panel p-5">
          <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-zinc-500">Logged Events</div>
          <div className="mt-2 text-3xl font-bold text-amber-300 tabular-nums">{alarmHistory.length}</div>
          <div className="text-xs text-zinc-400 mt-1">Triggered, snoozed &amp; dismissed history</div>
        </div>
      </div>

      {/* Browser / Android honest limitation banner */}
      <div className="rounded-2xl border border-amber-400/25 bg-amber-500/5 p-4 flex items-start gap-3">
        <Info className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs sm:text-sm text-zinc-300 leading-relaxed space-y-1">
          <p>
            <strong className="text-amber-300">How browser alarms work:</strong> While STARKCORE is open in a tab or active
            window, alarms play custom audio chimes and show full-screen snooze/dismiss controls automatically. Web browsers
            cannot guarantee ringing or audio playback when the tab or device app is completely closed or killed by the OS.
          </p>
          <p className="text-zinc-400 flex items-start gap-1.5">
            <Smartphone className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
            <span>
              For rock-solid background wake alarms on Android, package STARKCORE as a native app using Android{' '}
              <code className="text-cyan-300 font-mono text-[11px]">AlarmManager.setExactAndAllowWhileIdle()</code> with a{' '}
              <code className="text-cyan-300 font-mono text-[11px]">BroadcastReceiver</code> and full-screen notification{' '}
              <code className="text-cyan-300 font-mono text-[11px]">ForegroundService</code>.
            </span>
          </p>
        </div>
      </div>

      {/* Create / Edit Alarm Form */}
      <form onSubmit={handleSubmit} className="stark-panel p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-white flex items-center gap-2">
            {editingId !== null ? <Pencil className="w-4 h-4 text-amber-400" /> : <Plus className="w-4 h-4 text-red-400" />}
            {editingId !== null ? 'Edit Alarm' : 'Create New Alarm'}
          </h2>
          {editingId !== null && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" /> Cancel Edit
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Time Picker */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Time (24-Hour)
            </label>
            <div className="flex items-center gap-2">
              <select
                value={hour}
                onChange={(e) => setHour(Number(e.target.value))}
                className="flex-1 min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3 text-white font-mono text-lg tabular-nums focus:border-amber-400/60 focus:outline-none"
                aria-label="Alarm hour"
              >
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {pad2(h)} ({formatTimeDisplay(h, 0).main.slice(0, 2)} {h < 12 ? 'AM' : 'PM'})
                  </option>
                ))}
              </select>
              <span className="text-xl font-bold text-amber-400">:</span>
              <select
                value={minute}
                onChange={(e) => setMinute(Number(e.target.value))}
                className="w-24 min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3 text-white font-mono text-lg tabular-nums focus:border-amber-400/60 focus:outline-none"
                aria-label="Alarm minute"
              >
                {Array.from({ length: 60 }, (_, m) => (
                  <option key={m} value={m}>
                    {pad2(m)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Label */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Alarm Name
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g., Morning Workout, Java Study"
              className="w-full min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3.5 text-white placeholder:text-zinc-500 text-sm focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          {/* Sound Selector */}
          <div className="md:col-span-4">
            <label className="block text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 mb-1.5">
              Alarm Sound
            </label>
            <div className="flex items-center gap-2">
              <select
                value={sound}
                onChange={(e) => setSound(e.target.value as AlarmSoundId)}
                className="flex-1 min-h-[44px] rounded-xl bg-black/60 border border-white/15 px-3 text-white text-sm focus:border-amber-400/60 focus:outline-none"
              >
                {ALARM_SOUND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handlePreviewSound}
                title="Preview alarm sound"
                className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-amber-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Volume2 className="w-4 h-4" />
                Test
              </button>
            </div>
          </div>
        </div>

        {/* Repeat Days */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400">
              Repeat Days ({formatRepeatSummary(repeatDays)})
            </span>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Once', days: [] },
                { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
                { label: 'Weekends', days: [0, 6] },
                { label: 'Daily', days: [0, 1, 2, 3, 4, 5, 6] },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setRepeatDays(preset.days)}
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {WEEKDAY_LABELS.map((dayName, idx) => {
              const selected = repeatDays.includes(idx);
              return (
                <button
                  key={dayName}
                  type="button"
                  onClick={() => toggleRepeatDay(idx)}
                  className={`min-h-[44px] min-w-[52px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                    selected
                      ? 'bg-red-600/30 border-amber-400/60 text-amber-200'
                      : 'bg-black/40 border-white/10 text-zinc-400 hover:border-white/25'
                  }`}
                >
                  {dayName}
                </button>
              );
            })}
          </div>
        </div>

        {formError && (
          <div className="text-xs text-red-300 bg-red-500/10 border border-red-400/30 rounded-xl px-3 py-2">
            {formError}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-red-600 to-amber-500 hover:from-red-500 hover:to-amber-400 text-white font-semibold text-sm flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <AlarmClock className="w-4 h-4" />
            {saving ? 'Saving...' : editingId !== null ? 'Save Changes' : 'Set Alarm'}
          </button>
        </div>
      </form>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-white/10 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('alarms')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
            activeTab === 'alarms'
              ? 'bg-red-600/20 border border-red-500/40 text-white'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          Alarms ({alarms.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`min-h-[44px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
            activeTab === 'history'
              ? 'bg-amber-500/20 border border-amber-400/40 text-amber-200'
              : 'text-zinc-400 hover:text-white'
          }`}
        >
          <History className="w-4 h-4" />
          History ({alarmHistory.length})
        </button>
      </div>

      {/* Alarms List */}
      {activeTab === 'alarms' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {alarms.length === 0 ? (
            <div className="md:col-span-2 stark-panel p-10 text-center text-zinc-400">
              <AlarmClock className="w-10 h-10 text-zinc-600 mx-auto mb-3" />
              <p className="text-sm font-medium text-zinc-300">No alarms created yet</p>
              <p className="text-xs text-zinc-500 mt-1">
                Create one above or ask JARVIS: &ldquo;Set an alarm for 6:30 AM every weekday.&rdquo;
              </p>
            </div>
          ) : (
            alarms.map((alarm) => {
              const t = formatTimeDisplay(alarm.hour, alarm.minute);
              const nextAt = computeNextAlarmOccurrence(alarm, now);
              const soundLabel =
                ALARM_SOUND_OPTIONS.find((s) => s.id === alarm.sound)?.label ?? 'Arc Reactor Chime';
              return (
                <div
                  key={alarm.id}
                  className={`stark-panel p-5 flex flex-col justify-between gap-4 transition-opacity ${
                    alarm.enabled ? 'border-amber-400/25' : 'opacity-65'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-baseline gap-1.5 tabular-nums">
                        <span className="text-4xl font-bold text-white tracking-tight">{t.main}</span>
                        <span className="text-sm font-semibold text-amber-400">{t.meridiem}</span>
                      </div>
                      <div className="text-sm font-semibold text-zinc-100 mt-1">{alarm.label}</div>
                      <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-mono text-zinc-400">
                        <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10">
                          {formatRepeatSummary(alarm.repeatDays)}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-white/5 border border-white/10 flex items-center gap-1">
                          <Volume2 className="w-3 h-3 text-amber-400" />
                          {soundLabel}
                        </span>
                      </div>
                      {alarm.enabled && nextAt && (
                        <div className="text-xs text-cyan-300 mt-2 font-mono">
                          Next: {nextAt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}{' '}
                          {formatCountdown(nextAt, now)}
                        </div>
                      )}
                      {alarm.snoozeUntil && alarm.enabled && (
                        <div className="text-xs text-amber-300 mt-1 font-mono">
                          Snoozed until{' '}
                          {new Date(alarm.snoozeUntil).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        unlockAlarmAudio();
                        onUpdateAlarm(alarm.id, { enabled: !alarm.enabled, snoozeUntil: null });
                      }}
                      aria-label={alarm.enabled ? 'Disable alarm' : 'Enable alarm'}
                      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                        alarm.enabled
                          ? 'bg-gradient-to-r from-red-600 to-amber-500 border-amber-300/60'
                          : 'bg-zinc-800 border-white/15'
                      }`}
                    >
                      <span
                        className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${
                          alarm.enabled ? 'translate-x-7' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/10">
                    <button
                      type="button"
                      onClick={() => {
                        unlockAlarmAudio();
                        onTestAlarm(alarm);
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      Ring Test
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(alarm)}
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-zinc-300 flex items-center justify-center"
                        aria-label="Edit alarm"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alarm.id)}
                        className="min-h-[38px] min-w-[38px] rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-400/25 text-red-300 flex items-center justify-center"
                        aria-label="Delete alarm"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* History List */}
      {activeTab === 'history' && (
        <div className="stark-panel p-5">
          {alarmHistory.length === 0 ? (
            <div className="text-center py-8 text-zinc-400 text-sm">
              No alarm events recorded yet. Triggered, snoozed, and dismissed alarms will appear here.
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {alarmHistory.map((item) => {
                const badgeClass =
                  item.eventType === 'triggered'
                    ? 'bg-red-500/15 text-red-300 border-red-400/30'
                    : item.eventType === 'snoozed'
                      ? 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                      : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30';
                return (
                  <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-white">{item.label}</div>
                      <div className="text-xs text-zinc-500 font-mono">
                        {new Date(item.triggeredAt).toLocaleString()}
                      </div>
                    </div>
                    <span
                      className={`self-start sm:self-center px-2.5 py-1 rounded-lg border text-[11px] font-mono uppercase tracking-wider ${badgeClass}`}
                    >
                      {item.eventType}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
