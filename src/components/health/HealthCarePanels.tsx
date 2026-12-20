import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bot,
  Check,
  Download,
  FileText,
  Pause,
  Pill,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wind,
  X,
} from 'lucide-react';
import { authFetch } from '../../lib/firebase';
import type {
  HealthMedicalRecord,
  HealthMedication,
  HealthMedicationLog,
  HealthMoodLog,
  HealthProfile,
} from '../../types/starkcore';
import { MoodWellnessChart } from './HealthCharts';
import { RichMarkdown } from '../RichMarkdown';

const todayStr = () => new Date().toISOString().slice(0, 10);

function formatBytes(bytes: number | null): string {
  if (!bytes) return 'Note only';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

// ==========================================
// 1. MEDICAL RECORDS VAULT
// ==========================================
interface MedicalRecordsPanelProps {
  records: HealthMedicalRecord[];
  onAddRecord: (payload: {
    recordType: string;
    title: string;
    recordDate: string;
    provider: string;
    summary: string;
    fileName: string | null;
    mimeType: string | null;
    fileBase64: string | null;
    fileSizeBytes: number | null;
  }) => Promise<void>;
  onDownloadRecord: (id: number) => Promise<{ fileName: string; mimeType: string; fileBase64: string } | null>;
  onDeleteRecord: (id: number) => Promise<void>;
}

export const MedicalRecordsPanel: React.FC<MedicalRecordsPanelProps> = ({
  records,
  onAddRecord,
  onDownloadRecord,
  onDeleteRecord,
}) => {
  const [title, setTitle] = useState('');
  const [recordType, setRecordType] = useState('report');
  const [recordDate, setRecordDate] = useState(todayStr());
  const [provider, setProvider] = useState('');
  const [summary, setSummary] = useState('');
  const [fileMeta, setFileMeta] = useState<{
    fileName: string;
    mimeType: string;
    fileBase64: string;
    fileSizeBytes: number;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setError('File exceeds the 4 MB limit. Please compress or choose a smaller file.');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      setFileMeta({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileBase64: base64,
        fileSizeBytes: file.size,
      });
    };
    reader.onerror = () => setError('Could not read the selected file.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a record title.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onAddRecord({
        recordType,
        title: title.trim(),
        recordDate,
        provider: provider.trim(),
        summary: summary.trim(),
        fileName: fileMeta?.fileName ?? null,
        mimeType: fileMeta?.mimeType ?? null,
        fileBase64: fileMeta?.fileBase64 ?? null,
        fileSizeBytes: fileMeta?.fileSizeBytes ?? null,
      });
      setTitle('');
      setProvider('');
      setSummary('');
      setFileMeta(null);
      if (fileRef.current) fileRef.current.value = '';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medical record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownload = async (rec: HealthMedicalRecord) => {
    try {
      const payload = await onDownloadRecord(rec.id);
      if (!payload) {
        setError('No downloadable file attached to this record.');
        return;
      }
      const binary = atob(payload.fileBase64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
      const blob = new Blob([bytes], { type: payload.mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = payload.fileName;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to download record.');
    }
  };

  const visible = filterType === 'all' ? records : records.filter((r) => r.recordType === filterType);

  return (
    <div className="space-y-6">
      <div className="stark-panel-cyan rounded-2xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
        <p className="text-xs text-slate-300 leading-relaxed">
          <span className="font-semibold text-cyan-200">Private Vault:</span> Records are stored strictly under your
          account. JARVIS Health AI will never read your medical record summaries unless you explicitly enable the
          consent toggle inside the JARVIS Health tab.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="stark-panel rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Upload className="w-4 h-4 text-amber-400" />
          Upload Medical Record
        </h3>
        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <input
            type="text"
            placeholder="Record title (e.g., Annual Blood Panel)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm md:col-span-2"
            required
          />
          <select
            value={recordType}
            onChange={(e) => setRecordType(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
          >
            <option value="report">Medical Report</option>
            <option value="lab">Lab Result</option>
            <option value="prescription">Prescription</option>
            <option value="imaging">Imaging / Scan</option>
            <option value="vaccination">Vaccination</option>
            <option value="other">Other Document</option>
          </select>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="date"
            value={recordDate}
            onChange={(e) => setRecordDate(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
          />
          <input
            type="text"
            placeholder="Doctor / Clinic / Lab name (optional)"
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
          />
        </div>
        <textarea
          rows={2}
          placeholder="Summary or key notes (optional)"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="stark-input rounded-xl px-3.5 py-2.5 text-sm w-full"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              ref={fileRef}
              type="file"
              onChange={handleFileChange}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv"
              className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border file:border-cyan-400/35 file:bg-cyan-500/15 file:text-cyan-200 file:text-xs file:cursor-pointer"
            />
            {fileMeta && (
              <span className="text-cyan-300 font-mono">
                {fileMeta.fileName} ({formatBytes(fileMeta.fileSizeBytes)})
              </span>
            )}
          </label>
          <button
            type="submit"
            disabled={saving}
            className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Record'}
          </button>
        </div>
      </form>

      <div className="stark-panel rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-lg font-bold text-white">Stored Records ({visible.length})</h3>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'report', 'lab', 'prescription', 'imaging', 'vaccination'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFilterType(t)}
                className={`px-3 py-1 rounded-lg text-xs capitalize border cursor-pointer ${
                  filterType === t
                    ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                    : 'border-white/10 bg-white/[0.03] text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No medical records stored yet. Upload a report, prescription, or lab summary above.
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {visible.map((rec) => (
              <div key={rec.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileText className="w-4 h-4 text-cyan-400 shrink-0" />
                    <span className="text-sm font-semibold text-white">{rec.title}</span>
                    <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      {rec.recordType}
                    </span>
                  </div>
                  <div className="text-xs text-slate-400 font-mono">
                    {rec.recordDate}
                    {rec.provider ? ` · ${rec.provider}` : ''}
                    {rec.fileName ? ` · ${rec.fileName} (${formatBytes(rec.fileSizeBytes)})` : ''}
                  </div>
                  {rec.summary && <p className="text-xs text-slate-300 leading-relaxed">{rec.summary}</p>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {rec.fileName && (
                    <button
                      type="button"
                      onClick={() => void handleDownload(rec)}
                      className="px-3 py-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download
                    </button>
                  )}
                  {confirmDeleteId === rec.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          void onDeleteRecord(rec.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="p-1.5 rounded-lg border border-white/15 text-slate-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(rec.id)}
                      aria-label="Delete record"
                      className="p-2 rounded-lg text-slate-400 hover:text-red-300 hover:bg-red-500/15 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 2. MEDICATIONS & REMINDERS
// ==========================================
interface MedicationsPanelProps {
  medications: HealthMedication[];
  medicationLogs: HealthMedicationLog[];
  onAddMedication: (payload: {
    name: string;
    dosage: string;
    frequency: string;
    scheduleTimes: string[];
    instructions: string;
    enabled: boolean;
  }) => Promise<void>;
  onToggleMedication: (id: number, enabled: boolean) => Promise<void>;
  onDeleteMedication: (id: number) => Promise<void>;
  onLogDose: (id: number, status: 'taken' | 'skipped', scheduledTime: string) => Promise<void>;
}

export const MedicationsPanel: React.FC<MedicationsPanelProps> = ({
  medications,
  medicationLogs,
  onAddMedication,
  onToggleMedication,
  onDeleteMedication,
  onLogDose,
}) => {
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [timesText, setTimesText] = useState('08:00');
  const [instructions, setInstructions] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission,
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const today = todayStr();

  const requestNotifs = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifStatus(res);
    } catch {
      // Ignore permission rejection
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Medication name is required.');
      return;
    }
    const scheduleTimes = timesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setSaving(true);
    setError(null);
    try {
      await onAddMedication({
        name: name.trim(),
        dosage: dosage.trim(),
        frequency,
        scheduleTimes: scheduleTimes.length > 0 ? scheduleTimes : ['08:00'],
        instructions: instructions.trim(),
        enabled: true,
      });
      setName('');
      setDosage('');
      setInstructions('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save medication.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="stark-panel-red rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-slate-300 leading-relaxed">
            <span className="font-semibold text-amber-200">Safety Notice:</span> Track only medications and dosages
            prescribed by your doctor. STARKCORE never recommends, alters, or prescribes dosages.
          </p>
        </div>
        {notifStatus !== 'granted' && notifStatus !== 'unsupported' && (
          <button
            type="button"
            onClick={() => void requestNotifs()}
            className="px-3.5 py-2 rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-200 text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" />
            Enable Reminders
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="stark-panel rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
          <Pill className="w-4 h-4 text-red-400" />
          Add Medication Reminder
        </h3>
        {error && (
          <div className="rounded-xl border border-red-500/40 bg-red-950/30 px-3.5 py-2 text-xs text-red-200">
            {error}
          </div>
        )}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <input
            type="text"
            placeholder="Medication name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
            required
          />
          <input
            type="text"
            placeholder="Dosage (as prescribed)"
            value={dosage}
            onChange={(e) => setDosage(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
          />
          <select
            value={frequency}
            onChange={(e) => setFrequency(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm"
          >
            <option value="daily">Daily</option>
            <option value="twice_daily">Twice Daily</option>
            <option value="weekly">Weekly</option>
            <option value="as_needed">As Needed</option>
          </select>
          <input
            type="text"
            placeholder="Times (e.g., 08:00, 20:00)"
            value={timesText}
            onChange={(e) => setTimesText(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm font-mono"
          />
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Instructions (e.g., with food)"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm flex-1"
          />
          <button
            type="submit"
            disabled={saving}
            className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {saving ? 'Adding...' : 'Add Reminder'}
          </button>
        </div>
      </form>

      <div className="stark-panel rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-white">Active Schedule ({medications.length})</h3>
        {medications.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-400">
            No medications added yet. Add prescribed reminders above to track daily adherence.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {medications.map((med) => {
              const todayLogs = medicationLogs.filter((l) => l.medicationId === med.id && l.logDate === today);
              return (
                <div
                  key={med.id}
                  className={`rounded-xl border p-4 space-y-3 ${
                    med.enabled ? 'border-amber-500/25 bg-white/[0.03]' : 'border-white/8 bg-black/25 opacity-60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{med.name}</div>
                      <div className="text-xs text-amber-300/90 font-mono">
                        {med.dosage || 'Dosage unset'} · {med.frequency.replace('_', ' ')}
                      </div>
                      {med.instructions && <div className="text-xs text-slate-400 mt-1">{med.instructions}</div>}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void onToggleMedication(med.id, !med.enabled)}
                        className={`px-2 py-1 rounded text-[10px] font-semibold border cursor-pointer ${
                          med.enabled
                            ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'
                            : 'border-white/15 text-slate-400'
                        }`}
                      >
                        {med.enabled ? 'ON' : 'OFF'}
                      </button>
                      {confirmDeleteId === med.id ? (
                        <button
                          type="button"
                          onClick={() => {
                            void onDeleteMedication(med.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-semibold cursor-pointer"
                        >
                          Confirm
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(med.id)}
                          aria-label="Delete medication"
                          className="p-1.5 rounded text-slate-400 hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(med.scheduleTimes || ['08:00']).map((time) => {
                      const logged = todayLogs.find((l) => l.scheduledTime === time);
                      return (
                        <div
                          key={time}
                          className="flex items-center gap-1.5 rounded-lg border border-white/12 bg-black/35 px-2.5 py-1.5 text-xs"
                        >
                          <span className="font-mono text-slate-200">{time}</span>
                          {logged ? (
                            <span
                              className={`font-semibold text-[10px] uppercase ${
                                logged.status === 'taken' ? 'text-emerald-400' : 'text-amber-400'
                              }`}
                            >
                              {logged.status}
                            </span>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => void onLogDose(med.id, 'taken', time)}
                                title="Mark taken"
                                className="p-1 rounded bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/35 cursor-pointer"
                              >
                                <Check className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onLogDose(med.id, 'skipped', time)}
                                title="Mark skipped"
                                className="p-1 rounded bg-amber-500/20 text-amber-300 hover:bg-amber-500/35 cursor-pointer"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 3. MENTAL WELLNESS & GUIDED BREATHING
// ==========================================
const BREATHING_MODES = {
  box: {
    label: 'Box Breathing (4-4-4-4)',
    phases: [
      { name: 'Inhale', seconds: 4 },
      { name: 'Hold', seconds: 4 },
      { name: 'Exhale', seconds: 4 },
      { name: 'Hold', seconds: 4 },
    ],
  },
  calm: {
    label: 'Relaxing 4-7-8',
    phases: [
      { name: 'Inhale', seconds: 4 },
      { name: 'Hold', seconds: 7 },
      { name: 'Exhale', seconds: 8 },
    ],
  },
} as const;

interface MentalWellnessPanelProps {
  moodLogs: HealthMoodLog[];
  onAddMood: (payload: {
    logDate: string;
    mood: string;
    stressLevel: number;
    energyLevel: number;
    exerciseDone: string;
    journalNote: string;
  }) => Promise<void>;
  onDeleteMood: (id: number) => Promise<void>;
}

export const MentalWellnessPanel: React.FC<MentalWellnessPanelProps> = ({
  moodLogs,
  onAddMood,
  onDeleteMood,
}) => {
  const [mood, setMood] = useState('focused');
  const [stressLevel, setStressLevel] = useState(4);
  const [energyLevel, setEnergyLevel] = useState(7);
  const [exerciseDone, setExerciseDone] = useState('');
  const [journalNote, setJournalNote] = useState('');
  const [saving, setSaving] = useState(false);

  // Interactive breathing timer
  const [modeKey, setModeKey] = useState<'box' | 'calm'>('box');
  const [running, setRunning] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [countdown, setCountdown] = useState<number>(BREATHING_MODES.box.phases[0].seconds);
  const [cycles, setCycles] = useState(0);

  useEffect(() => {
    if (!running) return;
    const mode = BREATHING_MODES[modeKey];
    const id = window.setInterval(() => {
      setCountdown((prev) => {
        if (prev > 1) return prev - 1;
        setPhaseIdx((curr) => {
          const next = (curr + 1) % mode.phases.length;
          if (next === 0) setCycles((c) => c + 1);
          setCountdown(mode.phases[next].seconds);
          return next;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, modeKey]);

  const currentPhase = BREATHING_MODES[modeKey].phases[phaseIdx] ?? BREATHING_MODES[modeKey].phases[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onAddMood({
        logDate: todayStr(),
        mood,
        stressLevel,
        energyLevel,
        exerciseDone: exerciseDone.trim(),
        journalNote: journalNote.trim(),
      });
      setExerciseDone('');
      setJournalNote('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Guided Breathing Arc Reactor Widget */}
        <div className="stark-panel-cyan rounded-2xl p-6 flex flex-col items-center text-center space-y-4">
          <div className="flex items-center gap-2 text-cyan-300 font-display text-lg font-bold">
            <Wind className="w-5 h-5" />
            Guided Breathing Protocol
          </div>
          <div className="flex gap-2">
            {(['box', 'calm'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setRunning(false);
                  setModeKey(k);
                  setPhaseIdx(0);
                  setCycles(0);
                  setCountdown(BREATHING_MODES[k].phases[0].seconds);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer ${
                  modeKey === k
                    ? 'border-cyan-400/55 bg-cyan-500/20 text-cyan-100'
                    : 'border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                {BREATHING_MODES[k].label}
              </button>
            ))}
          </div>

          <div
            className={`w-40 h-40 rounded-full border-4 flex flex-col items-center justify-center transition-transform duration-1000 ${
              running && currentPhase.name === 'Inhale'
                ? 'scale-110 border-cyan-300 shadow-[0_0_40px_rgba(34,211,238,0.45)]'
                : running && currentPhase.name === 'Hold'
                ? 'scale-105 border-amber-300 shadow-[0_0_32px_rgba(245,158,11,0.35)]'
                : 'scale-95 border-cyan-500/45 shadow-[0_0_20px_rgba(34,211,238,0.2)]'
            } bg-black/50`}
          >
            <div className="text-xs font-mono uppercase tracking-[0.2em] text-cyan-300">
              {running ? currentPhase.name : 'Ready'}
            </div>
            <div className="font-display text-5xl font-bold text-white tabular-nums">{countdown}</div>
            <div className="text-[11px] text-slate-400 font-mono">Cycles: {cycles}</div>
          </div>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {running ? 'Pause' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setPhaseIdx(0);
                setCycles(0);
                setCountdown(BREATHING_MODES[modeKey].phases[0].seconds);
              }}
              className="px-4 py-2.5 rounded-xl border border-white/15 text-slate-300 hover:text-white text-sm flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reset
            </button>
          </div>
          <p className="text-xs text-slate-400 max-w-xs">
            Tip: Complete 4 cycles to help settle heart rate and reduce acute tension.
          </p>
        </div>

        {/* Daily Mood Check-In */}
        <form onSubmit={handleSubmit} className="stark-panel rounded-2xl p-5 space-y-4">
          <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Mood & Stress Check-In
          </h3>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {['calm', 'focused', 'energized', 'neutral', 'tired', 'stressed'].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMood(m)}
                className={`py-2 px-1 rounded-xl text-xs capitalize border cursor-pointer ${
                  mood === m
                    ? 'border-amber-400/55 bg-amber-500/20 text-amber-200 font-semibold'
                    : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Stress Level</span>
              <span className="font-mono text-red-300">{stressLevel} / 10</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={stressLevel}
              onChange={(e) => setStressLevel(Number(e.target.value))}
              className="w-full accent-red-500"
            />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between text-xs text-slate-300">
              <span>Energy Level</span>
              <span className="font-mono text-cyan-300">{energyLevel} / 10</span>
            </div>
            <input
              type="range"
              min={1}
              max={10}
              value={energyLevel}
              onChange={(e) => setEnergyLevel(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>
          <input
            type="text"
            placeholder="Wellness activity (e.g., 10m walk, meditation)"
            value={exerciseDone}
            onChange={(e) => setExerciseDone(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm w-full"
          />
          <textarea
            rows={2}
            placeholder="Reflection or journal note..."
            value={journalNote}
            onChange={(e) => setJournalNote(e.target.value)}
            className="stark-input rounded-xl px-3.5 py-2.5 text-sm w-full"
          />
          <button
            type="submit"
            disabled={saving}
            className="stark-btn-primary w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
          >
            {saving ? 'Saving Check-In...' : 'Log Check-In'}
          </button>
        </form>
      </div>

      <div className="stark-panel rounded-2xl p-5 space-y-4">
        <h3 className="font-display text-lg font-bold text-white">Stress & Energy Trend</h3>
        <MoodWellnessChart logs={moodLogs} />
      </div>

      <div className="stark-panel rounded-2xl p-5 space-y-3">
        <h3 className="font-display text-lg font-bold text-white">Check-In History ({moodLogs.length})</h3>
        {moodLogs.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-400">No mood check-ins logged yet.</div>
        ) : (
          <div className="divide-y divide-white/8">
            {moodLogs.slice(0, 12).map((item) => (
              <div key={item.id} className="py-3 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono text-slate-400">{item.logDate}</span>
                    <span className="text-xs capitalize px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-200 border border-cyan-400/25">
                      {item.mood}
                    </span>
                    <span className="text-xs font-mono text-red-300">Stress {item.stressLevel}/10</span>
                    <span className="text-xs font-mono text-cyan-300">Energy {item.energyLevel}/10</span>
                  </div>
                  {item.exerciseDone && <div className="text-xs text-amber-300/90">Activity: {item.exerciseDone}</div>}
                  {item.journalNote && <p className="text-xs text-slate-300">{item.journalNote}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteMood(item.id)}
                  aria-label="Delete mood log"
                  className="p-1.5 rounded text-slate-400 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// ==========================================
// 4. JARVIS HEALTH AI
// ==========================================
interface JarvisHealthPanelProps {
  profile: HealthProfile;
  isDemo: boolean;
  onUpdateConsent: (consent: boolean) => Promise<void>;
}

interface HealthChatMessage {
  role: 'user' | 'assistant';
  content: string;
  recordsIncluded?: boolean;
  metrics?: {
    ttftMs: number | null;
    totalMs: number;
  };
}

const HEALTH_PROMPTS = [
  'Summarize my recent sleep and activity patterns.',
  'Suggest a balanced high-protein daily meal plan.',
  'Explain what resting heart rate and SpO2 mean.',
  'Help me build a gentle weekly walking routine.',
];

export const JarvisHealthPanel: React.FC<JarvisHealthPanelProps> = ({
  profile,
  isDemo,
  onUpdateConsent,
}) => {
  const [messages, setMessages] = useState<HealthChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [includeRecords, setIncludeRecords] = useState(Boolean(profile.aiConsentGiven));
  const [loading, setLoading] = useState(false);
  const [streamingReply, setStreamingReply] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, streamingReply, loading]);

  const toggleConsent = async (checked: boolean) => {
    setIncludeRecords(checked);
    try {
      await onUpdateConsent(checked);
    } catch {
      // Keep local toggle visual responsive if network hiccups
    }
  };

  const stopGeneration = () => {
    abortRef.current?.abort();
  };

  const sendQuestion = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || loading) return;
    setInput('');
    setError(null);
    setLastFailedQuestion(null);
    setStreamingReply('');

    const userMsg: HealthChatMessage = { role: 'user', content: q };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);

    if (isDemo) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            'Sign in to STARKCORE to enable live Gemini-powered Health AI analysis of your persisted health records. For general wellness, prioritize consistent sleep, hydration, and regular movement — and consult a licensed clinician for medical advice.',
          recordsIncluded: false,
        },
      ]);
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    let accumulated = '';
    let completed = false;

    try {
      const res = await authFetch('/api/health-centre/jarvis-health', {
        method: 'POST',
        signal: controller.signal,
        headers: { Accept: 'text/event-stream' },
        body: JSON.stringify({
          question: q,
          includeRecords: Boolean(includeRecords && profile.aiConsentGiven),
          history: nextHistory.slice(-10).map(({ role, content }) => ({ role, content })),
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') ?? '';
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || `Unable to reach JARVIS Health AI (HTTP ${res.status}).`);
      }

      if (!contentType.includes('text/event-stream') || !res.body) {
        const json = (await res.json()) as {
          reply: string;
          recordsIncluded?: boolean;
          metrics?: { ttftMs: number | null; totalMs: number };
        };
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            content: json.reply,
            recordsIncluded: Boolean(json.recordsIncluded),
            metrics: json.metrics,
          },
        ]);
        completed = true;
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      const handleBlock = (block: string) => {
        if (!block.trim()) return;
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of block.split('\n')) {
          if (line.startsWith('event:')) eventName = line.slice(6).trim();
          else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
        }
        if (dataLines.length === 0) return;

        let payload: Record<string, unknown>;
        try {
          payload = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        } catch {
          return;
        }

        if (eventName === 'delta') {
          const chunk = typeof payload['text'] === 'string' ? payload['text'] : '';
          if (chunk) {
            accumulated += chunk;
            setStreamingReply(accumulated);
          }
        } else if (eventName === 'done') {
          completed = true;
          const reply = typeof payload['reply'] === 'string' ? payload['reply'] : accumulated;
          const rawMetrics = payload['metrics'] as { ttftMs?: number | null; totalMs?: number } | undefined;
          setStreamingReply('');
          setMessages((prev) => [
            ...prev,
            {
              role: 'assistant',
              content: reply,
              recordsIncluded: Boolean(payload['recordsIncluded']),
              metrics:
                rawMetrics && typeof rawMetrics.totalMs === 'number'
                  ? {
                      ttftMs: typeof rawMetrics.ttftMs === 'number' ? rawMetrics.ttftMs : null,
                      totalMs: rawMetrics.totalMs,
                    }
                  : undefined,
            },
          ]);
        } else if (eventName === 'error') {
          throw new Error(typeof payload['error'] === 'string' ? payload['error'] : 'JARVIS Health AI failed.');
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() ?? '';
        for (const block of parts) handleBlock(block);
      }
      if (buffer.trim()) handleBlock(buffer);

      if (!completed && accumulated.trim()) {
        setMessages((prev) => [...prev, { role: 'assistant', content: accumulated.trim() }]);
      }
    } catch (err) {
      const isAbort = err instanceof Error && err.name === 'AbortError';
      if (isAbort) {
        if (accumulated.trim()) {
          setMessages((prev) => [...prev, { role: 'assistant', content: accumulated.trim() }]);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Unable to reach JARVIS Health AI.');
        setLastFailedQuestion(q);
      }
    } finally {
      setStreamingReply('');
      setLoading(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="space-y-4">
      <div className="stark-panel-red rounded-2xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed space-y-1">
          <div className="font-semibold text-amber-200">Medical Disclaimer</div>
          <p>
            JARVIS Health AI provides educational wellness guidance based on your logged data only. It does not
            diagnose conditions, prescribe treatments, or adjust medication dosages. Always consult a licensed
            healthcare professional for medical concerns or emergencies.
          </p>
        </div>
      </div>

      <div className="stark-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={Boolean(includeRecords && profile.aiConsentGiven)}
            onChange={(e) => void toggleConsent(e.target.checked)}
            className="w-4 h-4 accent-cyan-400"
          />
          <span>Allow JARVIS to include my uploaded medical record summaries in this session</span>
        </label>
        <span className="text-[11px] font-mono text-cyan-300 shrink-0">
          {profile.aiConsentGiven && includeRecords ? 'Consent: Active' : 'Records Excluded'}
        </span>
      </div>

      <div className="stark-panel rounded-2xl flex flex-col h-[520px]">
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 overscroll-contain">
          {messages.length === 0 && !loading ? (
            <div className="h-full flex flex-col items-center justify-center text-center space-y-4 p-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center">
                <Bot className="w-6 h-6 text-cyan-300" />
              </div>
              <div className="space-y-1 max-w-md">
                <h4 className="font-display text-lg font-bold text-white">JARVIS Health Guidance</h4>
                <p className="text-xs text-slate-400">
                  {isDemo
                    ? 'Sign in with your account to connect live Gemini analysis of your persisted health records.'
                    : 'Ask about nutrition, sleep hygiene, workout balance, or understanding your logged vitals.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                {HEALTH_PROMPTS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => void sendQuestion(p)}
                    className="px-3 py-1.5 rounded-xl border border-cyan-400/25 bg-cyan-500/10 hover:bg-cyan-500/20 text-xs text-cyan-100 cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                    m.role === 'user'
                      ? 'bg-gradient-to-br from-red-900/60 to-amber-900/30 border border-amber-400/35 text-white'
                      : 'bg-slate-900/75 border border-cyan-400/25 text-slate-100'
                  }`}
                >
                  {m.role === 'assistant' ? (
                    <div className="space-y-2">
                      <RichMarkdown content={m.content} />
                      {(m.recordsIncluded || m.metrics) && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1.5 border-t border-white/10">
                          <span className="text-cyan-300/80">
                            {m.recordsIncluded ? 'Consented record summaries included' : 'Logged metrics only'}
                          </span>
                          {m.metrics && (
                            <span className="tabular-nums">
                              {m.metrics.ttftMs !== null
                                ? `${(m.metrics.ttftMs / 1000).toFixed(2)}s first · `
                                : ''}
                              {(m.metrics.totalMs / 1000).toFixed(2)}s total
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span>{m.content}</span>
                  )}
                </div>
              </div>
            ))
          )}
          {loading && streamingReply && (
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl px-4 py-3 text-sm bg-slate-900/75 border border-cyan-400/35 text-slate-100">
                <RichMarkdown content={streamingReply} />
                <span className="inline-block w-2 h-4 ml-1 align-middle bg-cyan-300/90 animate-pulse rounded-[1px]" />
              </div>
            </div>
          )}
          {loading && !streamingReply && (
            <div className="text-xs text-cyan-300 font-mono animate-pulse px-2">
              JARVIS is analyzing your recorded metrics...
            </div>
          )}
          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200 flex items-center justify-between gap-2">
              <span>{error}</span>
              {lastFailedQuestion && (
                <button
                  type="button"
                  onClick={() => void sendQuestion(lastFailedQuestion)}
                  className="px-2.5 py-1 rounded-lg border border-red-400/40 bg-red-500/20 hover:bg-red-500/30 text-white font-semibold flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Retry
                </button>
              )}
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendQuestion();
          }}
          className="p-3 border-t border-white/10 flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask JARVIS Health AI..."
            className="stark-input flex-1 rounded-xl px-4 py-2.5 text-sm"
            disabled={loading}
          />
          {loading ? (
            <button
              type="button"
              onClick={stopGeneration}
              className="px-4 py-2.5 rounded-xl bg-red-600/30 hover:bg-red-600/45 border border-red-400/50 text-red-100 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="stark-btn-primary px-4 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Send
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
