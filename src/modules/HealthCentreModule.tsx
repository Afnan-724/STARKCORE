import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Droplets,
  FileDown,
  FileText,
  Flame,
  Footprints,
  HeartPulse,
  Moon,
  Pill,
  Plus,
  RefreshCw,
  Scale,
  Smile,
  Trash2,
  Utensils,
  Watch,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { exportHealthReportPdf, type HealthReportPeriod } from '../lib/healthPdf';
import type {
  BodyMetricItem,
  HealthOverviewData,
  HealthProfile,
  WorkoutItem,
} from '../types/starkcore';
import {
  ActivityStepsChart,
  MoodWellnessChart,
  NutritionMacroChart,
  SleepDurationChart,
  VitalsTrendChart,
  WeightTrendChart,
} from '../components/health/HealthCharts';
import {
  JarvisHealthPanel,
  MedicalRecordsPanel,
  MedicationsPanel,
  MentalWellnessPanel,
} from '../components/health/HealthCarePanels';

type HealthTab =
  | 'dashboard'
  | 'activity'
  | 'nutrition'
  | 'body'
  | 'sleep'
  | 'vitals'
  | 'records'
  | 'medications'
  | 'wellness'
  | 'jarvis'
  | 'reports';

const TABS: Array<{ id: HealthTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', label: 'Overview', icon: HeartPulse },
  { id: 'activity', label: 'Activity', icon: Footprints },
  { id: 'nutrition', label: 'Nutrition', icon: Utensils },
  { id: 'body', label: 'Body & BMI', icon: Scale },
  { id: 'sleep', label: 'Sleep', icon: Moon },
  { id: 'vitals', label: 'Vitals', icon: Activity },
  { id: 'records', label: 'Records', icon: FileText },
  { id: 'medications', label: 'Medications', icon: Pill },
  { id: 'wellness', label: 'Wellness', icon: Smile },
  { id: 'jarvis', label: 'JARVIS AI', icon: Bot },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

const QUICK_FOODS = [
  { name: 'Grilled Chicken Breast (150g)', calories: 248, proteinG: 46, carbsG: 0, fatG: 5 },
  { name: 'Boiled Eggs (2 large)', calories: 155, proteinG: 13, carbsG: 1, fatG: 11 },
  { name: 'Cooked Rice (1 cup)', calories: 205, proteinG: 4, carbsG: 45, fatG: 0.4 },
  { name: 'Oatmeal (1 bowl)', calories: 158, proteinG: 6, carbsG: 27, fatG: 3 },
  { name: 'Greek Yogurt (170g)', calories: 100, proteinG: 17, carbsG: 6, fatG: 0.7 },
  { name: 'Banana (1 medium)', calories: 105, proteinG: 1.3, carbsG: 27, fatG: 0.4 },
  { name: 'Almonds (28g)', calories: 164, proteinG: 6, carbsG: 6, fatG: 14 },
  { name: 'Whey Protein Shake (1 scoop)', calories: 120, proteinG: 24, carbsG: 3, fatG: 1.5 },
];

const todayStr = () => new Date().toISOString().slice(0, 10);
const nowDateTimeLocal = () => new Date().toISOString().slice(0, 16);

function createEmptyHealthData(
  workouts: WorkoutItem[],
  bodyMetrics: BodyMetricItem[],
): HealthOverviewData {
  return {
    profile: {
      id: 0,
      userId: 0,
      age: null,
      heightCm: null,
      weightKg: null,
      targetWeightKg: null,
      sex: 'unspecified',
      activityLevel: 'moderate',
      dailyStepsGoal: 8000,
      dailyCaloriesGoal: 2200,
      dailyProteinGoalG: 140,
      dailyCarbsGoalG: 230,
      dailyFatGoalG: 70,
      dailyWaterLitersGoal: 2.5,
      dailySleepHoursGoal: 8,
      fitnessGoal: 'maintain',
      bloodType: '',
      allergies: '',
      emergencyContact: '',
      aiConsentGiven: false,
    },
    activityLogs: [],
    nutritionLogs: [],
    sleepLogs: [],
    vitalsLogs: [],
    bodyMeasurements: [],
    medicalRecords: [],
    medications: [],
    medicationLogs: [],
    moodLogs: [],
    workouts,
    bodyMetrics,
  };
}

function calcBmiValue(weightKg: number | null, heightCm: number | null): { value: number; category: string } | null {
  if (!weightKg || !heightCm || heightCm <= 0) return null;
  const m = heightCm / 100;
  const value = weightKg / (m * m);
  let category = 'Normal';
  if (value < 18.5) category = 'Underweight';
  else if (value >= 25 && value < 30) category = 'Overweight';
  else if (value >= 30) category = 'Obese';
  return { value, category };
}

function calcSleepDuration(bed: string, wake: string): number {
  const [bh, bm] = bed.split(':').map(Number);
  const [wh, wm] = wake.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => !Number.isFinite(n))) return 0;
  let start = bh * 60 + bm;
  let end = wh * 60 + wm;
  if (end <= start) end += 24 * 60;
  return Math.round(((end - start) / 60) * 100) / 100;
}

interface HealthCentreModuleProps {
  isDemo: boolean;
  userLabel: string;
  workouts: WorkoutItem[];
  bodyMetrics: BodyMetricItem[];
}

export const HealthCentreModule: React.FC<HealthCentreModuleProps> = ({
  isDemo,
  userLabel,
  workouts,
  bodyMetrics,
}) => {
  const [tab, setTab] = useState<HealthTab>('dashboard');
  const [data, setData] = useState<HealthOverviewData>(() => createEmptyHealthData(workouts, bodyMetrics));
  const [loading, setLoading] = useState(!isDemo);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [reportPeriod, setReportPeriod] = useState<HealthReportPeriod>('weekly');

  // Demo-only file cache so downloads work in demo mode too
  const [demoFiles, setDemoFiles] = useState<Record<number, { fileName: string; mimeType: string; fileBase64: string }>>({});

  // Activity form
  const [actDate, setActDate] = useState(todayStr());
  const [actSteps, setActSteps] = useState('');
  const [actMinutes, setActMinutes] = useState('');
  const [actCalories, setActCalories] = useState('');
  const [actSource, setActSource] = useState<'manual' | 'device'>('manual');
  const [actNotes, setActNotes] = useState('');

  // Nutrition form
  const [nutDate, setNutDate] = useState(todayStr());
  const [mealType, setMealType] = useState('breakfast');
  const [foodName, setFoodName] = useState('');
  const [servingSize, setServingSize] = useState('1 serving');
  const [nutCal, setNutCal] = useState('');
  const [nutP, setNutP] = useState('');
  const [nutC, setNutC] = useState('');
  const [nutF, setNutF] = useState('');
  const [nutWater, setNutWater] = useState('');

  // Sleep form
  const [sleepDate, setSleepDate] = useState(todayStr());
  const [bedTime, setBedTime] = useState('23:00');
  const [wakeTime, setWakeTime] = useState('07:00');
  const [sleepQuality, setSleepQuality] = useState(4);
  const [awakenings, setAwakenings] = useState('0');
  const [sleepNotes, setSleepNotes] = useState('');

  // Vitals form
  const [vitalsAt, setVitalsAt] = useState(nowDateTimeLocal());
  const [hrBpm, setHrBpm] = useState('');
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [spo2, setSpo2] = useState('');
  const [tempC, setTempC] = useState('');
  const [vitalsSource, setVitalsSource] = useState<'manual' | 'device'>('manual');
  const [vitalsNotes, setVitalsNotes] = useState('');

  // Profile & Body form
  const [profileForm, setProfileForm] = useState<HealthProfile>(data.profile);
  const [measDate, setMeasDate] = useState(todayStr());
  const [measWeight, setMeasWeight] = useState('');
  const [measFat, setMeasFat] = useState('');
  const [measWaist, setMeasWaist] = useState('');
  const [measChest, setMeasChest] = useState('');
  const [measArm, setMeasArm] = useState('');
  const [measHip, setMeasHip] = useState('');

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2600);
  };

  const loadHealth = useCallback(async () => {
    if (isDemo) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/health-centre/overview');
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'Failed to load Health Centre data.');
      }
      const json = (await res.json()) as HealthOverviewData;
      setData(json);
      setProfileForm(json.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to Health Centre API.');
    } finally {
      setLoading(false);
    }
  }, [isDemo]);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const apiMutate = async <T,>(url: string, init: RequestInit): Promise<T> => {
    const res = await authFetch(url, init);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || 'Request failed.');
    }
    return (await res.json()) as T;
  };

  const today = todayStr();

  // Today aggregates from real recorded logs only
  const todayActivity = useMemo(() => data.activityLogs.filter((a) => a.logDate === today), [data.activityLogs, today]);
  const todayNutrition = useMemo(() => data.nutritionLogs.filter((n) => n.logDate === today), [data.nutritionLogs, today]);

  const todaySteps = todayActivity.reduce((s, a) => s + a.steps, 0);
  const todayCalBurned = todayActivity.reduce((s, a) => s + a.caloriesBurned, 0);
  const todayActiveMin = todayActivity.reduce((s, a) => s + a.activeMinutes, 0);
  const todayCalConsumed = todayNutrition.reduce((s, n) => s + n.calories, 0);
  const todayProtein = todayNutrition.reduce((s, n) => s + n.proteinG, 0);
  const todayCarbs = todayNutrition.reduce((s, n) => s + n.carbsG, 0);
  const todayFat = todayNutrition.reduce((s, n) => s + n.fatG, 0);
  const todayWaterL = todayNutrition.reduce((s, n) => s + n.waterMl, 0) / 1000;

  const latestSleep = data.sleepLogs[0] ?? null;
  const latestVitals = data.vitalsLogs[0] ?? null;
  const bmi = calcBmiValue(data.profile.weightKg, data.profile.heightCm);

  // Quick water log
  const logQuickWater = async (ml: number) => {
    const payload = {
      logDate: today,
      mealType: 'water',
      foodName: `Water (${ml} ml)`,
      servingSize: `${ml} ml`,
      calories: 0,
      proteinG: 0,
      carbsG: 0,
      fatG: 0,
      waterMl: ml,
    };
    if (isDemo) {
      setData((prev) => ({
        ...prev,
        nutritionLogs: [{ id: Date.now(), ...payload }, ...prev.nutritionLogs],
      }));
      flash(`Logged +${ml} ml water`);
      return;
    }
    try {
      const created = await apiMutate<HealthOverviewData['nutritionLogs'][number]>('/api/health-centre/nutrition', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => ({ ...prev, nutritionLogs: [created, ...prev.nutritionLogs] }));
      flash(`Logged +${ml} ml water`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to log water.');
    }
  };

  // Profile Save
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemo) {
      setData((prev) => ({ ...prev, profile: profileForm }));
      flash('Health profile saved (Demo)');
      return;
    }
    try {
      const updated = await apiMutate<HealthProfile>('/api/health-centre/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      setData((prev) => ({ ...prev, profile: updated }));
      setProfileForm(updated);
      flash('Health profile saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save profile.');
    }
  };

  const handleUpdateConsent = async (consent: boolean) => {
    const updatedLocal = { ...data.profile, aiConsentGiven: consent };
    setData((prev) => ({ ...prev, profile: updatedLocal }));
    setProfileForm(updatedLocal);
    if (!isDemo) {
      await apiMutate('/api/health-centre/profile', {
        method: 'PUT',
        body: JSON.stringify({ aiConsentGiven: consent }),
      });
    }
  };

  // Activity handlers
  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    const steps = Number(actSteps) || 0;
    const activeMinutes = Number(actMinutes) || 0;
    const caloriesBurned = actCalories ? Number(actCalories) : Math.round(steps * 0.04 + activeMinutes * 6);
    if (steps === 0 && activeMinutes === 0 && caloriesBurned === 0) {
      setError('Enter steps, active minutes, or calories burned.');
      return;
    }
    const payload = {
      logDate: actDate,
      steps,
      activeMinutes,
      caloriesBurned,
      distanceKm: Math.round(steps * 0.00076 * 100) / 100,
      source: actSource,
      notes: actNotes.trim(),
    };
    setError(null);
    if (isDemo) {
      setData((prev) => ({ ...prev, activityLogs: [{ id: Date.now(), ...payload }, ...prev.activityLogs] }));
    } else {
      const created = await apiMutate<HealthOverviewData['activityLogs'][number]>('/api/health-centre/activity', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => ({ ...prev, activityLogs: [created, ...prev.activityLogs] }));
    }
    setActSteps('');
    setActMinutes('');
    setActCalories('');
    setActNotes('');
    flash('Activity logged');
  };

  // Nutrition handler
  const handleLogNutrition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodName.trim() && !nutWater) {
      setError('Enter a food name or water intake.');
      return;
    }
    const payload = {
      logDate: nutDate,
      mealType,
      foodName: foodName.trim() || 'Water intake',
      servingSize: servingSize.trim() || '1 serving',
      calories: Number(nutCal) || 0,
      proteinG: Number(nutP) || 0,
      carbsG: Number(nutC) || 0,
      fatG: Number(nutF) || 0,
      waterMl: Number(nutWater) || 0,
    };
    setError(null);
    if (isDemo) {
      setData((prev) => ({ ...prev, nutritionLogs: [{ id: Date.now(), ...payload }, ...prev.nutritionLogs] }));
    } else {
      const created = await apiMutate<HealthOverviewData['nutritionLogs'][number]>('/api/health-centre/nutrition', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => ({ ...prev, nutritionLogs: [created, ...prev.nutritionLogs] }));
    }
    setFoodName('');
    setNutCal('');
    setNutP('');
    setNutC('');
    setNutF('');
    setNutWater('');
    flash('Nutrition entry saved');
  };

  // Sleep handler
  const handleLogSleep = async (e: React.FormEvent) => {
    e.preventDefault();
    const durationHours = calcSleepDuration(bedTime, wakeTime);
    const payload = {
      sleepDate,
      bedTime,
      wakeTime,
      durationHours,
      quality: sleepQuality,
      awakenings: Number(awakenings) || 0,
      notes: sleepNotes.trim(),
    };
    if (isDemo) {
      setData((prev) => ({ ...prev, sleepLogs: [{ id: Date.now(), ...payload }, ...prev.sleepLogs] }));
    } else {
      const created = await apiMutate<HealthOverviewData['sleepLogs'][number]>('/api/health-centre/sleep', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => ({ ...prev, sleepLogs: [created, ...prev.sleepLogs] }));
    }
    setSleepNotes('');
    flash('Sleep session logged');
  };

  // Vitals handler
  const handleLogVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hrBpm && !bpSys && !bpDia && !spo2 && !tempC) {
      setError('Enter at least one vital measurement.');
      return;
    }
    const payload = {
      recordedAt: vitalsAt,
      heartRateBpm: hrBpm ? Number(hrBpm) : null,
      systolicMmhg: bpSys ? Number(bpSys) : null,
      diastolicMmhg: bpDia ? Number(bpDia) : null,
      spo2Percent: spo2 ? Number(spo2) : null,
      temperatureC: tempC ? Number(tempC) : null,
      source: vitalsSource,
      notes: vitalsNotes.trim(),
    };
    setError(null);
    if (isDemo) {
      setData((prev) => ({ ...prev, vitalsLogs: [{ id: Date.now(), ...payload }, ...prev.vitalsLogs] }));
    } else {
      const created = await apiMutate<HealthOverviewData['vitalsLogs'][number]>('/api/health-centre/vitals', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setData((prev) => ({ ...prev, vitalsLogs: [created, ...prev.vitalsLogs] }));
    }
    setHrBpm('');
    setBpSys('');
    setBpDia('');
    setSpo2('');
    setTempC('');
    setVitalsNotes('');
    flash('Vitals recorded');
  };

  // Body measurement handler
  const handleLogMeasurement = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = measWeight ? Number(measWeight) : null;
    const payload = {
      recordedDate: measDate,
      weightKg: w,
      bodyFatPercent: measFat ? Number(measFat) : null,
      waistCm: measWaist ? Number(measWaist) : null,
      chestCm: measChest ? Number(measChest) : null,
      armCm: measArm ? Number(measArm) : null,
      hipCm: measHip ? Number(measHip) : null,
      notes: '',
    };
    if (isDemo) {
      setData((prev) => ({
        ...prev,
        bodyMeasurements: [{ id: Date.now(), ...payload }, ...prev.bodyMeasurements],
        profile: w !== null ? { ...prev.profile, weightKg: w } : prev.profile,
      }));
      if (w !== null) setProfileForm((p) => ({ ...p, weightKg: w }));
    } else {
      const created = await apiMutate<HealthOverviewData['bodyMeasurements'][number]>(
        '/api/health-centre/measurements',
        { method: 'POST', body: JSON.stringify(payload) },
      );
      setData((prev) => ({
        ...prev,
        bodyMeasurements: [created, ...prev.bodyMeasurements],
        profile: w !== null ? { ...prev.profile, weightKg: w } : prev.profile,
      }));
      if (w !== null) setProfileForm((p) => ({ ...p, weightKg: w }));
    }
    setMeasWeight('');
    setMeasFat('');
    setMeasWaist('');
    setMeasChest('');
    setMeasArm('');
    setMeasHip('');
    flash('Measurements recorded');
  };

  // Report period filter
  const reportCutoff = useMemo(() => {
    const d = new Date();
    if (reportPeriod === 'daily') return d.toISOString().slice(0, 10);
    d.setDate(d.getDate() - (reportPeriod === 'weekly' ? 6 : 29));
    return d.toISOString().slice(0, 10);
  }, [reportPeriod]);

  const filteredActivity = useMemo(
    () => data.activityLogs.filter((a) => a.logDate >= reportCutoff),
    [data.activityLogs, reportCutoff],
  );
  const filteredNutrition = useMemo(
    () => data.nutritionLogs.filter((n) => n.logDate >= reportCutoff),
    [data.nutritionLogs, reportCutoff],
  );
  const filteredSleep = useMemo(
    () => data.sleepLogs.filter((s) => s.sleepDate >= reportCutoff),
    [data.sleepLogs, reportCutoff],
  );
  const filteredVitals = useMemo(
    () => data.vitalsLogs.filter((v) => v.recordedAt.slice(0, 10) >= reportCutoff),
    [data.vitalsLogs, reportCutoff],
  );
  const filteredMood = useMemo(
    () => data.moodLogs.filter((m) => m.logDate >= reportCutoff),
    [data.moodLogs, reportCutoff],
  );

  // Subtle insight cards generated ONLY from real recorded data
  const insights = useMemo(() => {
    const list: string[] = [];
    if (todaySteps > 0) {
      const pct = Math.round((todaySteps / Math.max(1, data.profile.dailyStepsGoal)) * 100);
      list.push(`Today you logged ${todaySteps.toLocaleString()} steps (${pct}% of your ${data.profile.dailyStepsGoal.toLocaleString()} goal).`);
    } else {
      list.push('No steps logged yet today — add a manual entry or sync once connected.');
    }
    if (todayWaterL > 0) {
      const remaining = Math.max(0, data.profile.dailyWaterLitersGoal - todayWaterL);
      list.push(
        remaining > 0
          ? `Hydration is at ${todayWaterL.toFixed(2)} L. ${remaining.toFixed(2)} L remaining to reach your daily target.`
          : `Daily hydration target reached (${todayWaterL.toFixed(2)} L logged).`,
      );
    }
    if (latestSleep) {
      list.push(`Most recent sleep log: ${latestSleep.durationHours.toFixed(1)}h (quality ${latestSleep.quality}/5).`);
    }
    if (bmi) {
      list.push(`Estimated BMI from your profile is ${bmi.value.toFixed(1)} (${bmi.category}).`);
    }
    return list;
  }, [todaySteps, todayWaterL, latestSleep, bmi, data.profile.dailyStepsGoal, data.profile.dailyWaterLitersGoal]);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="stark-panel-hero rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-red-600/35 via-amber-500/20 to-cyan-500/30 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <HeartPulse className="w-6 h-6 text-cyan-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-white tracking-wide">
              STARKCORE Health Centre
            </h1>
            <p className="text-xs text-slate-300">
              {isDemo
                ? 'Demo Mode · Local entries only (no invented biometrics)'
                : 'Synced to Cloud SQL · Real recorded entries only'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadHealth()}
            className="px-3.5 py-2 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-medium text-slate-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => exportHealthReportPdf(data, reportPeriod, userLabel)}
            className="stark-btn-gold px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* Toast & Error */}
      {toast && (
        <div className="fixed bottom-20 lg:bottom-6 right-6 z-50 rounded-xl border border-cyan-400/50 bg-[#06121a]/95 px-4 py-2.5 text-xs font-semibold text-cyan-200 shadow-lg">
          {toast}
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-red-500/45 bg-red-950/40 px-4 py-3 text-xs text-red-200 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="text-red-300 hover:text-white cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Horizontal Sub-Navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 border transition-colors cursor-pointer ${
                active
                  ? 'border-cyan-400/55 bg-gradient-to-r from-cyan-500/25 via-red-900/30 to-amber-500/20 text-white'
                  : 'border-white/10 bg-[#080b12]/70 text-slate-400 hover:text-white hover:bg-white/[0.06]'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${active ? 'text-cyan-300' : ''}`} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Loading skeleton */}
      {loading && data.activityLogs.length === 0 ? (
        <div className="stark-panel rounded-2xl p-12 text-center text-sm text-cyan-200/80">
          Synchronizing Health Centre telemetry...
        </div>
      ) : null}

      {/* ========================================= */}
      {/* TAB 1: HEALTH DASHBOARD                   */}
      {/* ========================================= */}
      {tab === 'dashboard' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="stark-panel-cyan rounded-2xl p-4 space-y-1">
              <div className="text-[11px] uppercase font-mono text-cyan-300/80 flex items-center gap-1.5">
                <Footprints className="w-3.5 h-3.5" /> Steps Today
              </div>
              <div className="font-display text-3xl font-bold text-white tabular-nums">
                {todaySteps.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">
                Goal: {data.profile.dailyStepsGoal.toLocaleString()}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4 space-y-1">
              <div className="text-[11px] uppercase font-mono text-amber-300/80 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" /> Calories In / Out
              </div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {todayCalConsumed.toLocaleString()} / {todayCalBurned.toLocaleString()}
              </div>
              <div className="text-[11px] text-slate-400">
                Goal: {data.profile.dailyCaloriesGoal.toLocaleString()} kcal
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4 space-y-1">
              <div className="text-[11px] uppercase font-mono text-sky-300/80 flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5" /> Water Intake
              </div>
              <div className="font-display text-3xl font-bold text-white tabular-nums">
                {todayWaterL.toFixed(2)} L
              </div>
              <div className="flex gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => void logQuickWater(250)}
                  className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-semibold cursor-pointer"
                >
                  +250ml
                </button>
                <button
                  type="button"
                  onClick={() => void logQuickWater(500)}
                  className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px] font-semibold cursor-pointer"
                >
                  +500ml
                </button>
              </div>
            </div>
            <div className="stark-panel-red rounded-2xl p-4 space-y-1">
              <div className="text-[11px] uppercase font-mono text-red-300/80 flex items-center gap-1.5">
                <HeartPulse className="w-3.5 h-3.5" /> Last Heart Rate
              </div>
              <div className="font-display text-3xl font-bold text-white tabular-nums">
                {latestVitals?.heartRateBpm ? `${latestVitals.heartRateBpm} bpm` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {latestVitals?.heartRateBpm ? `Source: ${latestVitals.source}` : 'Not recorded yet'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="stark-panel rounded-2xl p-4 space-y-1">
              <div className="text-xs text-slate-400">Latest Sleep</div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {latestSleep ? `${latestSleep.durationHours.toFixed(1)} hrs` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {latestSleep ? `Quality ${latestSleep.quality}/5 · ${latestSleep.sleepDate}` : 'Log sleep in Sleep tab'}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4 space-y-1">
              <div className="text-xs text-slate-400">Weight & BMI</div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {data.profile.weightKg ? `${data.profile.weightKg} kg` : '—'}
              </div>
              <div className="text-[11px] text-slate-400">
                {bmi ? `BMI ${bmi.value.toFixed(1)} (${bmi.category})` : 'Set height & weight in Body & BMI'}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4 space-y-1">
              <div className="text-xs text-slate-400">Workouts Logged</div>
              <div className="font-display text-2xl font-bold text-white tabular-nums">
                {data.workouts.length}
              </div>
              <div className="text-[11px] text-slate-400">
                Synced with Armor Protocol
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Activity Trend</h3>
              <ActivityStepsChart logs={data.activityLogs} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Daily Health Insights</h3>
              <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
                {insights.map((line, i) => (
                  <li key={i} className="rounded-xl border border-white/10 bg-black/25 px-3.5 py-2.5">
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 2: FITNESS & ACTIVITY                 */}
      {/* ========================================= */}
      {tab === 'activity' && (
        <div className="space-y-6">
          <form onSubmit={handleLogActivity} className="stark-panel rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Footprints className="w-4 h-4 text-cyan-400" />
              Log Steps & Activity
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input type="date" value={actDate} onChange={(e) => setActDate(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm" />
              <input type="number" min={0} placeholder="Steps" value={actSteps} onChange={(e) => setActSteps(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm" />
              <input type="number" min={0} placeholder="Active mins" value={actMinutes} onChange={(e) => setActMinutes(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm" />
              <input type="number" min={0} placeholder="Est. kcal (auto if blank)" value={actCalories} onChange={(e) => setActCalories(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm" />
              <select value={actSource} onChange={(e) => setActSource(e.target.value === 'device' ? 'device' : 'manual')} className="stark-input rounded-xl px-3.5 py-2.5 text-sm">
                <option value="manual">Manual Entry</option>
                <option value="device">Device Reading</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input type="text" placeholder="Activity notes (e.g., evening walk, run)" value={actNotes} onChange={(e) => setActNotes(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm flex-1" />
              <button type="submit" className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer">
                <Plus className="w-4 h-4" /> Log Activity
              </button>
            </div>
            <div className="text-xs text-slate-400">
              Today totals: <span className="text-cyan-300 font-mono">{todaySteps.toLocaleString()} steps</span> ·{' '}
              <span className="text-amber-300 font-mono">{todayActiveMin} min</span> ·{' '}
              <span className="text-red-300 font-mono">{todayCalBurned} kcal</span>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Daily Steps Chart</h3>
              <ActivityStepsChart logs={data.activityLogs} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Armor Protocol Workouts ({data.workouts.length})</h3>
              {data.workouts.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">
                  No workouts logged yet. Log strength or cardio sessions in Armor Protocol.
                </div>
              ) : (
                <div className="divide-y divide-white/8 max-h-[220px] overflow-y-auto">
                  {data.workouts.slice(0, 10).map((w) => (
                    <div key={w.id} className="py-2.5 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-white">{w.title}</div>
                        <div className="text-slate-400 font-mono">{w.workoutDate} · {w.exercises.length} exercises</div>
                      </div>
                      <span className="text-amber-300 font-mono">{w.durationMinutes} min</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="stark-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Activity History ({data.activityLogs.length})</h3>
            {data.activityLogs.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">No activity logs yet.</div>
            ) : (
              <div className="divide-y divide-white/8">
                {data.activityLogs.slice(0, 15).map((row) => (
                  <div key={row.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-slate-300">{row.logDate}</span>
                        <span className="text-cyan-300 font-mono font-semibold">{row.steps.toLocaleString()} steps</span>
                        <span className="text-amber-300 font-mono">{row.activeMinutes} min</span>
                        <span className="text-red-300 font-mono">{row.caloriesBurned} kcal</span>
                        <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] uppercase font-mono text-slate-300">{row.source}</span>
                      </div>
                      {row.notes && <div className="text-slate-400">{row.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isDemo) await apiMutate(`/api/health-centre/activity/${row.id}`, { method: 'DELETE' });
                        setData((prev) => ({ ...prev, activityLogs: prev.activityLogs.filter((x) => x.id !== row.id) }));
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 3: NUTRITION & HYDRATION              */}
      {/* ========================================= */}
      {tab === 'nutrition' && (
        <div className="space-y-6">
          <div className="stark-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs">
              <Droplets className="w-5 h-5 text-sky-400" />
              <span className="text-white font-semibold">Today Water:</span>
              <span className="font-mono text-sky-300 font-bold">{todayWaterL.toFixed(2)} L / {data.profile.dailyWaterLitersGoal} L</span>
            </div>
            <div className="flex gap-2">
              {[250, 500, 750].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  onClick={() => void logQuickWater(ml)}
                  className="px-3 py-1.5 rounded-lg border border-sky-400/35 bg-sky-500/15 hover:bg-sky-500/25 text-xs font-semibold text-sky-200 cursor-pointer"
                >
                  +{ml} ml
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleLogNutrition} className="stark-panel rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Utensils className="w-4 h-4 text-amber-400" />
              Log Meal or Food
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_FOODS.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => {
                    setFoodName(f.name);
                    setNutCal(String(f.calories));
                    setNutP(String(f.proteinG));
                    setNutC(String(f.carbsG));
                    setNutF(String(f.fatG));
                  }}
                  className="px-2.5 py-1 rounded-lg border border-amber-400/20 bg-amber-500/10 hover:bg-amber-500/20 text-[11px] text-amber-100 cursor-pointer"
                >
                  {f.name}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input type="date" value={nutDate} onChange={(e) => setNutDate(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm" />
              <select value={mealType} onChange={(e) => setMealType(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm">
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="snack">Snack</option>
                <option value="dinner">Dinner</option>
                <option value="water">Water</option>
              </select>
              <input type="text" placeholder="Food name" value={foodName} onChange={(e) => setFoodName(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm md:col-span-2" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              <input type="text" placeholder="Serving" value={servingSize} onChange={(e) => setServingSize(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" min={0} placeholder="Calories" value={nutCal} onChange={(e) => setNutCal(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" step="0.1" min={0} placeholder="Protein (g)" value={nutP} onChange={(e) => setNutP(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" step="0.1" min={0} placeholder="Carbs (g)" value={nutC} onChange={(e) => setNutC(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" step="0.1" min={0} placeholder="Fat (g)" value={nutF} onChange={(e) => setNutF(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" min={0} placeholder="Water (ml)" value={nutWater} onChange={(e) => setNutWater(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
            </div>
            <button type="submit" className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 cursor-pointer">
              <Plus className="w-4 h-4" /> Log Entry
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Today Macro Breakdown</h3>
              <NutritionMacroChart logs={todayNutrition} />
              <div className="text-xs text-slate-400 font-mono">
                Today: {todayCalConsumed} kcal · P {todayProtein.toFixed(0)}g · C {todayCarbs.toFixed(0)}g · F {todayFat.toFixed(0)}g
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Meal History ({data.nutritionLogs.length})</h3>
              {data.nutritionLogs.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-400">No meals logged yet.</div>
              ) : (
                <div className="divide-y divide-white/8 max-h-[260px] overflow-y-auto">
                  {data.nutritionLogs.slice(0, 20).map((n) => (
                    <div key={n.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">{n.foodName}</div>
                        <div className="text-slate-400 font-mono">
                          {n.logDate} · {n.mealType} · {n.calories} kcal · P{n.proteinG} C{n.carbsG} F{n.fatG} {n.waterMl > 0 ? `· ${n.waterMl}ml` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!isDemo) await apiMutate(`/api/health-centre/nutrition/${n.id}`, { method: 'DELETE' });
                          setData((prev) => ({ ...prev, nutritionLogs: prev.nutritionLogs.filter((x) => x.id !== n.id) }));
                        }}
                        className="p-1.5 text-slate-400 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 4: BODY & BMI                         */}
      {/* ========================================= */}
      {tab === 'body' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleSaveProfile} className="stark-panel rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">Health Profile & Goals</h3>
                {bmi && (
                  <span className="text-xs font-mono px-2.5 py-1 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-200">
                    BMI {bmi.value.toFixed(1)} · {bmi.category}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <label className="text-xs text-slate-400 space-y-1">
                  Age
                  <input type="number" value={profileForm.age ?? ''} onChange={(e) => setProfileForm({ ...profileForm, age: e.target.value ? Number(e.target.value) : null })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Height (cm)
                  <input type="number" step="0.1" value={profileForm.heightCm ?? ''} onChange={(e) => setProfileForm({ ...profileForm, heightCm: e.target.value ? Number(e.target.value) : null })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Weight (kg)
                  <input type="number" step="0.1" value={profileForm.weightKg ?? ''} onChange={(e) => setProfileForm({ ...profileForm, weightKg: e.target.value ? Number(e.target.value) : null })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Target (kg)
                  <input type="number" step="0.1" value={profileForm.targetWeightKg ?? ''} onChange={(e) => setProfileForm({ ...profileForm, targetWeightKg: e.target.value ? Number(e.target.value) : null })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-400 space-y-1">
                  Fitness Goal
                  <select value={profileForm.fitnessGoal} onChange={(e) => setProfileForm({ ...profileForm, fitnessGoal: e.target.value })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm">
                    <option value="lose_weight">Lose Weight</option>
                    <option value="maintain">Maintain</option>
                    <option value="build_muscle">Build Muscle</option>
                    <option value="endurance">Endurance</option>
                  </select>
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Steps Goal / Day
                  <input type="number" value={profileForm.dailyStepsGoal} onChange={(e) => setProfileForm({ ...profileForm, dailyStepsGoal: Number(e.target.value) || 8000 })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-xs text-slate-400 space-y-1">
                  Calories Goal
                  <input type="number" value={profileForm.dailyCaloriesGoal} onChange={(e) => setProfileForm({ ...profileForm, dailyCaloriesGoal: Number(e.target.value) || 2200 })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Water Goal (L)
                  <input type="number" step="0.1" value={profileForm.dailyWaterLitersGoal} onChange={(e) => setProfileForm({ ...profileForm, dailyWaterLitersGoal: Number(e.target.value) || 2.5 })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
                <label className="text-xs text-slate-400 space-y-1">
                  Sleep Goal (h)
                  <input type="number" step="0.5" value={profileForm.dailySleepHoursGoal} onChange={(e) => setProfileForm({ ...profileForm, dailySleepHoursGoal: Number(e.target.value) || 8 })} className="stark-input w-full rounded-lg px-2.5 py-2 text-sm" />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input type="text" placeholder="Blood type (e.g., O+)" value={profileForm.bloodType} onChange={(e) => setProfileForm({ ...profileForm, bloodType: e.target.value })} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                <input type="text" placeholder="Allergies" value={profileForm.allergies} onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                <input type="text" placeholder="Emergency contact" value={profileForm.emergencyContact} onChange={(e) => setProfileForm({ ...profileForm, emergencyContact: e.target.value })} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
              </div>
              <button type="submit" className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer">
                Save Health Profile
              </button>
            </form>

            <div className="space-y-6">
              <form onSubmit={handleLogMeasurement} className="stark-panel rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Log Body Measurements</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  <input type="date" value={measDate} onChange={(e) => setMeasDate(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Weight (kg)" value={measWeight} onChange={(e) => setMeasWeight(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Body fat %" value={measFat} onChange={(e) => setMeasFat(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Waist (cm)" value={measWaist} onChange={(e) => setMeasWaist(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Chest (cm)" value={measChest} onChange={(e) => setMeasChest(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Arm (cm)" value={measArm} onChange={(e) => setMeasArm(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                  <input type="number" step="0.1" placeholder="Hip (cm)" value={measHip} onChange={(e) => setMeasHip(e.target.value)} className="stark-input rounded-lg px-2.5 py-2 text-sm" />
                </div>
                <button type="submit" className="stark-btn-gold px-4 py-2 rounded-xl text-xs font-bold cursor-pointer">
                  Save Measurement
                </button>
              </form>
              <div className="stark-panel rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-white">Weight Progress Chart</h3>
                <WeightTrendChart measurements={data.bodyMeasurements} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 5: SLEEP MONITORING                   */}
      {/* ========================================= */}
      {tab === 'sleep' && (
        <div className="space-y-6">
          <form onSubmit={handleLogSleep} className="stark-panel rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Moon className="w-4 h-4 text-sky-400" />
              Log Sleep Session
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <input type="date" value={sleepDate} onChange={(e) => setSleepDate(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="time" value={bedTime} onChange={(e) => setBedTime(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="time" value={wakeTime} onChange={(e) => setWakeTime(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <select value={sleepQuality} onChange={(e) => setSleepQuality(Number(e.target.value))} className="stark-input rounded-xl px-3 py-2 text-sm">
                <option value={5}>Quality: 5/5 (Great)</option>
                <option value={4}>Quality: 4/5 (Good)</option>
                <option value={3}>Quality: 3/5 (Fair)</option>
                <option value={2}>Quality: 2/5 (Poor)</option>
                <option value={1}>Quality: 1/5 (Very Poor)</option>
              </select>
              <input type="number" min={0} placeholder="Awakenings" value={awakenings} onChange={(e) => setAwakenings(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input type="text" placeholder="Sleep notes (optional)" value={sleepNotes} onChange={(e) => setSleepNotes(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm flex-1" />
              <span className="text-xs font-mono text-sky-300 shrink-0">
                Duration: {calcSleepDuration(bedTime, wakeTime).toFixed(2)} hrs
              </span>
              <button type="submit" className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer">
                Log Sleep
              </button>
            </div>
          </form>

          <div className="stark-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Sleep Duration Trend</h3>
            <SleepDurationChart logs={data.sleepLogs} />
          </div>

          <div className="stark-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Sleep History ({data.sleepLogs.length})</h3>
            {data.sleepLogs.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">No sleep sessions logged yet.</div>
            ) : (
              <div className="divide-y divide-white/8">
                {data.sleepLogs.slice(0, 14).map((s) => (
                  <div key={s.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="flex items-center gap-2 font-mono">
                        <span className="text-white font-semibold">{s.sleepDate}</span>
                        <span className="text-sky-300">{s.durationHours.toFixed(1)} hrs</span>
                        <span className="text-slate-400">{s.bedTime} → {s.wakeTime}</span>
                        <span className="text-amber-300">Quality {s.quality}/5</span>
                      </div>
                      {s.notes && <div className="text-slate-400 mt-0.5">{s.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isDemo) await apiMutate(`/api/health-centre/sleep/${s.id}`, { method: 'DELETE' });
                        setData((prev) => ({ ...prev, sleepLogs: prev.sleepLogs.filter((x) => x.id !== s.id) }));
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 6: HEART & VITALS                     */}
      {/* ========================================= */}
      {tab === 'vitals' && (
        <div className="space-y-6">
          <div className="stark-panel-cyan rounded-2xl p-4 flex items-start gap-3">
            <Watch className="w-5 h-5 text-cyan-400 shrink-0 mt-0.5" />
            <p className="text-xs text-slate-300 leading-relaxed">
              <span className="font-semibold text-cyan-200">Data Honesty Notice:</span> No wearable or Bluetooth
              sensor is currently streaming live readings. Entries are clearly tagged as{' '}
              <span className="font-mono text-white">manual</span> or{' '}
              <span className="font-mono text-white">device</span> (when transcribed from a cuff, pulse oximeter, or
              smartwatch).
            </p>
          </div>

          <form onSubmit={handleLogVitals} className="stark-panel rounded-2xl p-5 space-y-4">
            <h3 className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Activity className="w-4 h-4 text-red-400" />
              Record Vitals
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <input type="datetime-local" value={vitalsAt} onChange={(e) => setVitalsAt(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm col-span-2" />
              <input type="number" placeholder="Heart rate (bpm)" value={hrBpm} onChange={(e) => setHrBpm(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" step="0.1" placeholder="SpO2 (%)" value={spo2} onChange={(e) => setSpo2(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" placeholder="BP Systolic (mmHg)" value={bpSys} onChange={(e) => setBpSys(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" placeholder="BP Diastolic (mmHg)" value={bpDia} onChange={(e) => setBpDia(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <input type="number" step="0.1" placeholder="Temp (°C)" value={tempC} onChange={(e) => setTempC(e.target.value)} className="stark-input rounded-xl px-3 py-2 text-sm" />
              <select value={vitalsSource} onChange={(e) => setVitalsSource(e.target.value === 'device' ? 'device' : 'manual')} className="stark-input rounded-xl px-3 py-2 text-sm">
                <option value="manual">Manual Entry</option>
                <option value="device">Connected Device</option>
              </select>
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              <input type="text" placeholder="Notes (e.g., resting morning check)" value={vitalsNotes} onChange={(e) => setVitalsNotes(e.target.value)} className="stark-input rounded-xl px-3.5 py-2.5 text-sm flex-1" />
              <button type="submit" className="stark-btn-primary px-5 py-2.5 rounded-xl text-sm font-semibold cursor-pointer">
                Record Vitals
              </button>
            </div>
          </form>

          <div className="stark-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Vitals Trend Chart</h3>
            <VitalsTrendChart logs={data.vitalsLogs} />
          </div>

          <div className="stark-panel rounded-2xl p-5 space-y-3">
            <h3 className="font-display text-lg font-bold text-white">Vitals History ({data.vitalsLogs.length})</h3>
            {data.vitalsLogs.length === 0 ? (
              <div className="py-6 text-center text-sm text-slate-400">No vitals recorded yet.</div>
            ) : (
              <div className="divide-y divide-white/8">
                {data.vitalsLogs.slice(0, 15).map((v) => (
                  <div key={v.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap font-mono">
                        <span className="text-slate-300">{v.recordedAt.replace('T', ' ')}</span>
                        {v.heartRateBpm !== null && <span className="text-red-300">HR {v.heartRateBpm} bpm</span>}
                        {(v.systolicMmhg !== null || v.diastolicMmhg !== null) && (
                          <span className="text-amber-300">BP {v.systolicMmhg ?? '-'}/{v.diastolicMmhg ?? '-'}</span>
                        )}
                        {v.spo2Percent !== null && <span className="text-cyan-300">SpO2 {v.spo2Percent}%</span>}
                        {v.temperatureC !== null && <span className="text-slate-200">{v.temperatureC}°C</span>}
                        <span className="px-1.5 py-0.5 rounded bg-white/8 text-[10px] uppercase">{v.source}</span>
                      </div>
                      {v.notes && <div className="text-slate-400">{v.notes}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!isDemo) await apiMutate(`/api/health-centre/vitals/${v.id}`, { method: 'DELETE' });
                        setData((prev) => ({ ...prev, vitalsLogs: prev.vitalsLogs.filter((x) => x.id !== v.id) }));
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-300 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================= */}
      {/* TAB 7: MEDICAL RECORDS VAULT              */}
      {/* ========================================= */}
      {tab === 'records' && (
        <MedicalRecordsPanel
          records={data.medicalRecords}
          onAddRecord={async (payload) => {
            if (isDemo) {
              const id = Date.now();
              setData((prev) => ({
                ...prev,
                medicalRecords: [
                  {
                    id,
                    recordType: payload.recordType,
                    title: payload.title,
                    recordDate: payload.recordDate,
                    provider: payload.provider,
                    summary: payload.summary,
                    fileName: payload.fileName,
                    mimeType: payload.mimeType,
                    fileSizeBytes: payload.fileSizeBytes,
                  },
                  ...prev.medicalRecords,
                ],
              }));
              if (payload.fileBase64 && payload.fileName) {
                setDemoFiles((prev) => ({
                  ...prev,
                  [id]: {
                    fileName: payload.fileName!,
                    mimeType: payload.mimeType || 'application/octet-stream',
                    fileBase64: payload.fileBase64!,
                  },
                }));
              }
              flash('Record saved (Demo)');
              return;
            }
            const created = await apiMutate<HealthOverviewData['medicalRecords'][number]>(
              '/api/health-centre/records',
              { method: 'POST', body: JSON.stringify(payload) },
            );
            setData((prev) => ({ ...prev, medicalRecords: [created, ...prev.medicalRecords] }));
            flash('Medical record stored');
          }}
          onDownloadRecord={async (id) => {
            if (isDemo) return demoFiles[id] ?? null;
            return apiMutate<{ fileName: string; mimeType: string; fileBase64: string }>(
              `/api/health-centre/records/${id}/download`,
              { method: 'GET' },
            );
          }}
          onDeleteRecord={async (id) => {
            if (!isDemo) await apiMutate(`/api/health-centre/records/${id}`, { method: 'DELETE' });
            setData((prev) => ({ ...prev, medicalRecords: prev.medicalRecords.filter((r) => r.id !== id) }));
            flash('Record deleted');
          }}
        />
      )}

      {/* ========================================= */}
      {/* TAB 8: MEDICATIONS                        */}
      {/* ========================================= */}
      {tab === 'medications' && (
        <MedicationsPanel
          medications={data.medications}
          medicationLogs={data.medicationLogs}
          onAddMedication={async (payload) => {
            if (isDemo) {
              setData((prev) => ({
                ...prev,
                medications: [{ id: Date.now(), ...payload, startDate: null, endDate: null }, ...prev.medications],
              }));
              flash('Medication added (Demo)');
              return;
            }
            const created = await apiMutate<HealthOverviewData['medications'][number]>(
              '/api/health-centre/medications',
              { method: 'POST', body: JSON.stringify(payload) },
            );
            setData((prev) => ({ ...prev, medications: [created, ...prev.medications] }));
            flash('Medication reminder saved');
          }}
          onToggleMedication={async (id, enabled) => {
            if (!isDemo) {
              await apiMutate(`/api/health-centre/medications/${id}`, {
                method: 'PATCH',
                body: JSON.stringify({ enabled }),
              });
            }
            setData((prev) => ({
              ...prev,
              medications: prev.medications.map((m) => (m.id === id ? { ...m, enabled } : m)),
            }));
          }}
          onDeleteMedication={async (id) => {
            if (!isDemo) await apiMutate(`/api/health-centre/medications/${id}`, { method: 'DELETE' });
            setData((prev) => ({ ...prev, medications: prev.medications.filter((m) => m.id !== id) }));
            flash('Medication removed');
          }}
          onLogDose={async (id, status, scheduledTime) => {
            if (isDemo) {
              setData((prev) => ({
                ...prev,
                medicationLogs: [
                  { id: Date.now(), medicationId: id, logDate: today, scheduledTime, status },
                  ...prev.medicationLogs,
                ],
              }));
              flash(`Marked ${status}`);
              return;
            }
            const created = await apiMutate<HealthOverviewData['medicationLogs'][number]>(
              `/api/health-centre/medications/${id}/log`,
              { method: 'POST', body: JSON.stringify({ status, scheduledTime, logDate: today }) },
            );
            setData((prev) => ({ ...prev, medicationLogs: [created, ...prev.medicationLogs] }));
            flash(`Marked ${status}`);
          }}
        />
      )}

      {/* ========================================= */}
      {/* TAB 9: MENTAL WELLNESS                    */}
      {/* ========================================= */}
      {tab === 'wellness' && (
        <MentalWellnessPanel
          moodLogs={data.moodLogs}
          onAddMood={async (payload) => {
            if (isDemo) {
              setData((prev) => ({ ...prev, moodLogs: [{ id: Date.now(), ...payload }, ...prev.moodLogs] }));
              flash('Check-in logged (Demo)');
              return;
            }
            const created = await apiMutate<HealthOverviewData['moodLogs'][number]>('/api/health-centre/mood', {
              method: 'POST',
              body: JSON.stringify(payload),
            });
            setData((prev) => ({ ...prev, moodLogs: [created, ...prev.moodLogs] }));
            flash('Check-in saved');
          }}
          onDeleteMood={async (id) => {
            if (!isDemo) await apiMutate(`/api/health-centre/mood/${id}`, { method: 'DELETE' });
            setData((prev) => ({ ...prev, moodLogs: prev.moodLogs.filter((m) => m.id !== id) }));
          }}
        />
      )}

      {/* ========================================= */}
      {/* TAB 10: JARVIS HEALTH AI                  */}
      {/* ========================================= */}
      {tab === 'jarvis' && (
        <JarvisHealthPanel
          profile={data.profile}
          isDemo={isDemo}
          onUpdateConsent={handleUpdateConsent}
        />
      )}

      {/* ========================================= */}
      {/* TAB 11: REPORTS & ANALYTICS               */}
      {/* ========================================= */}
      {tab === 'reports' && (
        <div className="space-y-6">
          <div className="stark-panel rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex gap-2">
              {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setReportPeriod(p)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold capitalize border cursor-pointer ${
                    reportPeriod === p
                      ? 'border-amber-400/55 bg-amber-500/20 text-amber-200'
                      : 'border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {p === 'daily' ? 'Today' : p === 'weekly' ? '7 Days' : '30 Days'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => exportHealthReportPdf(data, reportPeriod, userLabel)}
              className="stark-btn-primary px-5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              Download PDF Report
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="stark-panel rounded-2xl p-4">
              <div className="text-[11px] text-slate-400 uppercase font-mono">Total Steps</div>
              <div className="font-display text-2xl font-bold text-cyan-300 tabular-nums">
                {filteredActivity.reduce((a, b) => a + b.steps, 0).toLocaleString()}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4">
              <div className="text-[11px] text-slate-400 uppercase font-mono">Calories In</div>
              <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
                {filteredNutrition.reduce((a, b) => a + b.calories, 0).toLocaleString()}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4">
              <div className="text-[11px] text-slate-400 uppercase font-mono">Avg Sleep</div>
              <div className="font-display text-2xl font-bold text-sky-300 tabular-nums">
                {filteredSleep.length > 0
                  ? `${(filteredSleep.reduce((a, b) => a + b.durationHours, 0) / filteredSleep.length).toFixed(1)} h`
                  : '—'}
              </div>
            </div>
            <div className="stark-panel rounded-2xl p-4">
              <div className="text-[11px] text-slate-400 uppercase font-mono">Vitals Logged</div>
              <div className="font-display text-2xl font-bold text-red-300 tabular-nums">
                {filteredVitals.length}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Fitness & Activity</h3>
              <ActivityStepsChart logs={filteredActivity} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Nutrition Macros</h3>
              <NutritionMacroChart logs={filteredNutrition} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Sleep Consistency</h3>
              <SleepDurationChart logs={filteredSleep} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Heart & Vitals</h3>
              <VitalsTrendChart logs={filteredVitals} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Body Weight Trend</h3>
              <WeightTrendChart measurements={data.bodyMeasurements} />
            </div>
            <div className="stark-panel rounded-2xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-white">Stress & Energy</h3>
              <MoodWellnessChart logs={filteredMood} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
