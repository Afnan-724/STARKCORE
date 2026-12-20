import type { AlarmItem, AlarmSoundId } from '../types/starkcore';

export interface AlarmSoundOption {
  id: AlarmSoundId;
  label: string;
  description: string;
}

export const ALARM_SOUND_OPTIONS: AlarmSoundOption[] = [
  { id: 'arc_chime', label: 'Arc Reactor Chime', description: 'Warm harmonic rising pulse' },
  { id: 'repulsor_pulse', label: 'Repulsor Pulse', description: 'Crisp sci-fi dual-tone alert' },
  { id: 'jarvis_tone', label: 'J.A.R.V.I.S. Tone', description: 'Calm executive ascending chime' },
  { id: 'classic_bell', label: 'Classic Tactical Bell', description: 'Urgent rhythmic metallic ring' },
];

export const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

let sharedCtx: AudioContext | null = null;
let activeInterval: number | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playAlarmSoundOnce(sound: string = 'arc_chime') {
  const ctx = getAudioContext();
  if (!ctx) return;

  switch (sound) {
    case 'repulsor_pulse':
      playTone(ctx, 880, 0, 0.16, 'sawtooth', 0.12);
      playTone(ctx, 1320, 0.18, 0.22, 'triangle', 0.18);
      playTone(ctx, 880, 0.45, 0.16, 'sawtooth', 0.12);
      playTone(ctx, 1760, 0.63, 0.28, 'triangle', 0.16);
      break;
    case 'jarvis_tone':
      playTone(ctx, 523.25, 0, 0.28, 'sine', 0.18);
      playTone(ctx, 659.25, 0.22, 0.3, 'sine', 0.18);
      playTone(ctx, 783.99, 0.46, 0.36, 'sine', 0.2);
      playTone(ctx, 1046.5, 0.75, 0.45, 'sine', 0.15);
      break;
    case 'classic_bell':
      for (let i = 0; i < 4; i += 1) {
        playTone(ctx, 1180, i * 0.18, 0.14, 'square', 0.1);
        playTone(ctx, 1520, i * 0.18 + 0.05, 0.12, 'triangle', 0.12);
      }
      break;
    case 'arc_chime':
    default:
      playTone(ctx, 440, 0, 0.42, 'sine', 0.16);
      playTone(ctx, 659.25, 0.16, 0.45, 'triangle', 0.16);
      playTone(ctx, 880, 0.34, 0.52, 'sine', 0.18);
      playTone(ctx, 1108.73, 0.56, 0.58, 'sine', 0.12);
      break;
  }
}

export function startAlarmLoop(sound: string = 'arc_chime') {
  stopAlarmLoop();
  playAlarmSoundOnce(sound);
  activeInterval = window.setInterval(() => {
    playAlarmSoundOnce(sound);
  }, 1900);
}

export function stopAlarmLoop() {
  if (activeInterval !== null) {
    window.clearInterval(activeInterval);
    activeInterval = null;
  }
}

export function unlockAlarmAudio() {
  getAudioContext();
}

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function getUserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function getLocalDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function getLocalNowIsoMinute(d: Date = new Date()): string {
  return `${getLocalDateStr(d)}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function getAlarmTriggerKey(d: Date = new Date()): string {
  return `${getLocalDateStr(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function formatTimeDisplay(hour: number, minute: number): { main: string; meridiem: string } {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    main: `${pad2(h12)}:${pad2(minute)}`,
    meridiem: hour < 12 ? 'AM' : 'PM',
  };
}

export function formatRepeatSummary(days: number[] | undefined): string {
  if (!days || days.length === 0) return 'One-time';
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Every day';
  if (sorted.join(',') === '1,2,3,4,5') return 'Weekdays';
  if (sorted.join(',') === '0,6') return 'Weekends';
  return sorted.map((d) => WEEKDAY_LABELS[d] ?? '').filter(Boolean).join(', ');
}

export function computeNextAlarmOccurrence(
  alarm: AlarmItem,
  now: Date = new Date(),
): Date | null {
  if (!alarm.enabled) return null;
  if (alarm.snoozeUntil) {
    const snoozeDate = new Date(alarm.snoozeUntil);
    if (!Number.isNaN(snoozeDate.getTime()) && snoozeDate.getTime() > now.getTime() - 60000) {
      return snoozeDate;
    }
  }

  const repeatDays = Array.isArray(alarm.repeatDays) ? alarm.repeatDays : [];
  for (let offset = 0; offset <= 7; offset += 1) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      alarm.hour,
      alarm.minute,
      0,
      0,
    );
    if (candidate.getTime() <= now.getTime() - 1000) continue;
    if (repeatDays.length === 0 || repeatDays.includes(candidate.getDay())) {
      return candidate;
    }
  }
  return null;
}

export function getNextEnabledAlarm(
  alarms: AlarmItem[],
  now: Date = new Date(),
): { alarm: AlarmItem; at: Date } | null {
  let best: { alarm: AlarmItem; at: Date } | null = null;
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const at = computeNextAlarmOccurrence(alarm, now);
    if (!at) continue;
    if (!best || at.getTime() < best.at.getTime()) {
      best = { alarm, at };
    }
  }
  return best;
}

export function formatCountdown(target: Date, now: Date = new Date()): string {
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalMinutes = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `in ${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `in ${hours}h ${minutes}m`;
  if (minutes > 0) return `in ${minutes}m`;
  return 'in < 1m';
}
