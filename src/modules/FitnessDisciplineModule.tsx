import React, { useState } from 'react';
import { Activity, Award, Check, Dumbbell, Flame, Plus, Shield, Trash2 } from 'lucide-react';
import type {
  BodyMetricItem,
  GoalItem,
  HabitItem,
  WorkoutExercise,
  WorkoutItem,
} from '../types/starkcore';

const EXERCISE_LIBRARY = [
  'Barbell Bench Press',
  'Back Squat',
  'Deadlift',
  'Overhead Press',
  'Weighted Pull-Ups',
  'Dumbbell Row',
  'Kettlebell Swings',
  'Plank Hold',
];

interface GammaFitnessProps {
  workouts: WorkoutItem[];
  bodyMetrics: BodyMetricItem[];
  onCreateWorkout: (payload: {
    title: string;
    workoutDate: string;
    durationMinutes: number;
    exercises: WorkoutExercise[];
    notes: string;
  }) => Promise<void>;
  onDeleteWorkout: (id: number) => Promise<void>;
  onLogMetric: (payload: {
    recordedDate: string;
    weightKg?: number;
    calories?: number;
    proteinGrams?: number;
    waterLiters?: number;
  }) => Promise<void>;
}

export const GammaFitnessModule: React.FC<GammaFitnessProps> = ({
  workouts,
  bodyMetrics,
  onCreateWorkout,
  onDeleteWorkout,
  onLogMetric,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const [title, setTitle] = useState('');
  const [workoutDate, setWorkoutDate] = useState(today);
  const [durationMinutes, setDurationMinutes] = useState(50);
  const [exercises, setExercises] = useState<WorkoutExercise[]>([
    { name: 'Barbell Bench Press', sets: 4, reps: 8, weightKg: 80 },
  ]);
  const [notes, setNotes] = useState('');

  const [weightKg, setWeightKg] = useState('');
  const [calories, setCalories] = useState('');
  const [proteinGrams, setProteinGrams] = useState('');
  const [waterLiters, setWaterLiters] = useState('');

  const addExerciseRow = (name = '') => {
    setExercises((prev) => [...prev, { name, sets: 3, reps: 10, weightKg: 40 }]);
  };

  const handleSaveWorkout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateWorkout({
      title: title.trim(),
      workoutDate,
      durationMinutes: Number(durationMinutes) || 45,
      exercises: exercises.filter((ex) => ex.name.trim()),
      notes: notes.trim(),
    });
    setTitle('');
    setNotes('');
  };

  const handleSaveMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    await onLogMetric({
      recordedDate: today,
      weightKg: weightKg ? Number(weightKg) : undefined,
      calories: calories ? Number(calories) : undefined,
      proteinGrams: proteinGrams ? Number(proteinGrams) : undefined,
      waterLiters: waterLiters ? Number(waterLiters) : undefined,
    });
    setWeightKg('');
    setCalories('');
    setProteinGrams('');
    setWaterLiters('');
  };

  const latest = bodyMetrics[0];
  const weekCutoff = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const weeklyWorkouts = workouts.filter((w) => w.workoutDate >= weekCutoff);
  const weeklyMinutes = weeklyWorkouts.reduce((sum, w) => sum + w.durationMinutes, 0);
  const weeklyVolumeKg = weeklyWorkouts.reduce(
    (sum, w) =>
      sum + w.exercises.reduce((exSum, ex) => exSum + ex.sets * ex.reps * ex.weightKg, 0),
    0,
  );
  const recentWeights = bodyMetrics
    .filter((m) => m.weightKg !== null)
    .slice(0, 7)
    .reverse();

  const proteinPct = Math.min(100, Math.round(((latest?.proteinGrams ?? 0) / 165) * 100));
  const hydrationPct = Math.min(100, Math.round(((latest?.waterLiters ?? 0) / 3.2) * 100));

  return (
    <div className="space-y-6">
      {/* Armor Protocol Header */}
      <div className="stark-panel-red rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center shrink-0">
            <Dumbbell className="w-6 h-6 text-amber-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Armor Protocol
            </h1>
            <p className="text-xs text-slate-300 tabular-nums mt-0.5">
              {weeklyWorkouts.length} sessions this week · {weeklyMinutes} min active ·{' '}
              {Math.round(weeklyVolumeKg).toLocaleString()} kg lifted
            </p>
          </div>
        </div>
      </div>

      {/* Diagnostic KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Weekly Sessions</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {weeklyWorkouts.length}
          </div>
          <div className="mt-1 text-[11px] text-amber-300 tabular-nums">{weeklyMinutes} min total</div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="text-xs text-slate-400">Weight</div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {latest?.weightKg ? `${latest.weightKg} kg` : '—'}
          </div>
          <div className="mt-1 text-[11px] text-cyan-300">Latest reading</div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="flex justify-between text-xs text-slate-400">
            <span>Protein</span>
            <span className="font-mono text-amber-300 tabular-nums">{proteinPct}%</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {latest?.proteinGrams ? `${latest.proteinGrams}g` : '—'}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-red-600 to-amber-400" style={{ width: `${proteinPct}%` }} />
          </div>
        </div>
        <div className="stark-panel rounded-2xl p-4">
          <div className="flex justify-between text-xs text-slate-400">
            <span>Hydration</span>
            <span className="font-mono text-cyan-300 tabular-nums">{hydrationPct}%</span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-white tabular-nums">
            {latest?.waterLiters ? `${latest.waterLiters}L` : '—'}
          </div>
          <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan-500 to-sky-300" style={{ width: `${hydrationPct}%` }} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Workout Logger */}
        <form onSubmit={handleSaveWorkout} className="lg:col-span-2 stark-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Log Training Session</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Mark VII Strength Conditioning"
              className="stark-input sm:col-span-2 min-h-[44px] rounded-xl px-3.5 text-sm"
            />
            <input
              type="date"
              value={workoutDate}
              onChange={(e) => setWorkoutDate(e.target.value)}
              className="stark-input min-h-[44px] rounded-xl px-3 text-sm font-mono"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {EXERCISE_LIBRARY.map((exName) => (
              <button
                key={exName}
                type="button"
                onClick={() => addExerciseRow(exName)}
                className="px-2.5 py-1 rounded-lg border border-amber-500/25 bg-amber-500/10 text-[11px] text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              >
                + {exName}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {exercises.map((ex, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  value={ex.name}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row)),
                    )
                  }
                  placeholder="Exercise"
                  className="stark-input col-span-5 min-h-[40px] rounded-xl px-3 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  value={ex.sets}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, sets: Number(e.target.value) } : row,
                      ),
                    )
                  }
                  placeholder="Sets"
                  className="stark-input col-span-2 min-h-[40px] rounded-xl px-2 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={1}
                  value={ex.reps}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, reps: Number(e.target.value) } : row,
                      ),
                    )
                  }
                  placeholder="Reps"
                  className="stark-input col-span-2 min-h-[40px] rounded-xl px-2 text-xs tabular-nums"
                />
                <input
                  type="number"
                  min={0}
                  value={ex.weightKg}
                  onChange={(e) =>
                    setExercises((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, weightKg: Number(e.target.value) } : row,
                      ),
                    )
                  }
                  placeholder="kg"
                  className="stark-input col-span-2 min-h-[40px] rounded-xl px-2 text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setExercises((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-1 text-slate-400 hover:text-red-400 flex justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="number"
              min={5}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
              placeholder="Duration (min)"
              className="stark-input min-h-[44px] rounded-xl px-3.5 text-sm tabular-nums"
            />
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Performance notes"
              className="stark-input min-h-[44px] rounded-xl px-3.5 text-sm"
            />
          </div>

          <button
            type="submit"
            className="stark-btn-primary min-h-[44px] px-6 rounded-xl font-semibold text-sm cursor-pointer"
          >
            Save Workout
          </button>
        </form>

        {/* Body & Nutrition Tracker */}
        <form onSubmit={handleSaveMetric} className="stark-panel-cyan rounded-2xl p-6 space-y-4 h-fit">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-300" />
            <h2 className="font-display text-xl font-bold text-white">Biometrics Log</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-300 mb-1">Weight (kg)</label>
              <input
                type="number"
                step="0.1"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                placeholder={latest?.weightKg ? String(latest.weightKg) : '78.5'}
                className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Protein (g)</label>
              <input
                type="number"
                value={proteinGrams}
                onChange={(e) => setProteinGrams(e.target.value)}
                placeholder={latest?.proteinGrams ? String(latest.proteinGrams) : '165'}
                className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Calories</label>
              <input
                type="number"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                placeholder={latest?.calories ? String(latest.calories) : '2400'}
                className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Water (L)</label>
              <input
                type="number"
                step="0.1"
                value={waterLiters}
                onChange={(e) => setWaterLiters(e.target.value)}
                placeholder={latest?.waterLiters ? String(latest.waterLiters) : '3.0'}
                className="stark-input w-full min-h-[42px] rounded-xl px-3 text-sm tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            className="stark-btn-gold w-full min-h-[44px] rounded-xl font-bold text-sm cursor-pointer"
          >
            Log Today&apos;s Biometrics
          </button>

          {recentWeights.length > 0 && (
            <div className="pt-4 border-t border-white/10">
              <div className="text-xs font-medium text-cyan-200 mb-2">Weight Trend (kg)</div>
              <div className="flex items-end gap-2 h-24">
                {recentWeights.map((m) => {
                  const minW = Math.min(...recentWeights.map((r) => r.weightKg ?? 0));
                  const maxW = Math.max(...recentWeights.map((r) => r.weightKg ?? 0));
                  const range = Math.max(1, maxW - minW);
                  const pct = 30 + (((m.weightKg ?? minW) - minW) / range) * 65;
                  return (
                    <div key={m.id} className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-[10px] font-mono text-slate-300 tabular-nums">
                        {m.weightKg}
                      </span>
                      <div
                        className="w-full rounded-t bg-gradient-to-t from-cyan-600/80 to-amber-400/90"
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </form>
      </div>

      {/* Workout History */}
      <div className="stark-panel rounded-2xl p-6">
        <h2 className="font-display text-xl font-bold text-white pb-3 border-b border-white/10">
          Training History
        </h2>
        <div className="mt-4 divide-y divide-white/8">
          {workouts.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-300">No workouts logged yet.</p>
          ) : (
            workouts.map((w) => (
              <div key={w.id} className="py-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <Dumbbell className="w-4 h-4 text-amber-400" />
                    <span className="text-sm font-semibold text-white">{w.title}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-300/80 font-mono tabular-nums">
                    {w.workoutDate} · {w.durationMinutes} min · {w.exercises.length} exercises
                  </div>
                  {w.exercises.length > 0 && (
                    <div className="mt-2 text-xs text-slate-200 space-y-0.5">
                      {w.exercises.map((ex, i) => (
                        <div key={i} className="font-mono tabular-nums">
                          {ex.name}: {ex.sets} × {ex.reps} @ {ex.weightKg}kg
                        </div>
                      ))}
                    </div>
                  )}
                  {w.notes && <div className="mt-1.5 text-xs text-slate-400">{w.notes}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteWorkout(w.id)}
                  aria-label="Delete workout"
                  className="text-slate-400 hover:text-red-400 p-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

interface DisciplineProps {
  habits: HabitItem[];
  goals: GoalItem[];
  onCreateHabit: (title: string, frequency: string) => Promise<void>;
  onCheckinHabit: (id: number) => Promise<void>;
  onDeleteHabit: (id: number) => Promise<void>;
  onCreateGoal: (payload: {
    title: string;
    domain: string;
    targetValue: number;
    unit: string;
  }) => Promise<void>;
  onUpdateGoal: (id: number, currentValue: number) => Promise<void>;
  onDeleteGoal: (id: number) => Promise<void>;
}

export const DisciplineCentreModule: React.FC<DisciplineProps> = ({
  habits,
  goals,
  onCreateHabit,
  onCheckinHabit,
  onDeleteHabit,
  onCreateGoal,
  onUpdateGoal,
  onDeleteGoal,
}) => {
  const [habitTitle, setHabitTitle] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [goalTitle, setGoalTitle] = useState('');
  const [targetVal, setTargetVal] = useState('100');
  const [unit, setUnit] = useState('%');

  const today = new Date().toISOString().slice(0, 10);
  const maxStreak = habits.reduce((m, h) => Math.max(m, h.bestStreak), 0);
  const totalCheckins = habits.reduce((s, h) => s + h.totalCompletions, 0);
  const completedToday = habits.filter((h) => h.lastCompletedDate === today).length;
  const dailyPct = habits.length ? Math.round((completedToday / habits.length) * 100) : 0;

  const badges = [
    { name: 'Reactor Online', unlocked: totalCheckins >= 1, req: '1 check-in' },
    { name: '7-Day Sentinel', unlocked: maxStreak >= 7, req: '7-day streak' },
    { name: 'Iron Will (21d)', unlocked: maxStreak >= 21, req: '21-day streak' },
    { name: 'Mark Centurion', unlocked: totalCheckins >= 100, req: '100 check-ins' },
  ];

  return (
    <div className="space-y-6">
      <div className="stark-panel-cyan rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
            <Shield className="w-6 h-6 text-cyan-300" />
          </div>
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-wide">
              Habit Protocol
            </h1>
            <p className="text-xs text-slate-300 tabular-nums mt-0.5">
              Best streak: {maxStreak} days · Total completions: {totalCheckins} · Today: {completedToday}/{habits.length}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-56 space-y-1.5">
          <div className="flex justify-between text-[11px] font-mono text-cyan-300 tabular-nums">
            <span>Daily Adherence</span>
            <span>{dailyPct}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 to-amber-400 transition-all"
              style={{ width: `${dailyPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Achievement Badges */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {badges.map((b) => (
          <div
            key={b.name}
            className={`rounded-xl p-4 border transition-colors ${
              b.unlocked
                ? 'stark-panel border-amber-400/45 text-white'
                : 'bg-[#070a10]/60 border-white/10 text-slate-500'
            }`}
          >
            <div className="flex items-center justify-between">
              <Award className={`w-5 h-5 ${b.unlocked ? 'text-amber-300' : 'text-slate-600'}`} />
              <span className="text-[11px] font-mono">{b.unlocked ? 'Unlocked' : b.req}</span>
            </div>
            <div className="mt-2 font-display text-base font-bold">{b.name}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Daily Habits */}
        <div className="stark-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Daily Protocols</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!habitTitle.trim()) return;
              await onCreateHabit(habitTitle.trim(), frequency);
              setHabitTitle('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              required
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder="e.g., 90m Deep Focus Block"
              className="stark-input flex-1 min-h-[42px] rounded-xl px-3.5 text-sm"
            />
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="stark-input min-h-[42px] rounded-xl px-3 text-xs"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
            <button
              type="submit"
              className="stark-btn-primary min-h-[42px] px-4 rounded-xl text-xs font-semibold cursor-pointer"
            >
              Add
            </button>
          </form>

          <div className="divide-y divide-white/8">
            {habits.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-300">No habits configured yet.</p>
            ) : (
              habits.map((h) => {
                const doneToday = h.lastCompletedDate === today;
                const weeklyTarget = Math.min(100, Math.round((h.streak / 7) * 100));
                return (
                  <div key={h.id} className="py-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-white truncate">{h.title}</div>
                        <div className="text-xs text-slate-300 flex items-center gap-2 mt-0.5 tabular-nums">
                          <Flame className="w-3.5 h-3.5 text-amber-400" />
                          <span>{h.streak} day streak</span>
                          <span>·</span>
                          <span>Best: {h.bestStreak}d</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={doneToday}
                          onClick={() => onCheckinHabit(h.id)}
                          className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                            doneToday
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35'
                              : 'stark-btn-gold'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{doneToday ? 'Done' : 'Check In'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteHabit(h.id)}
                          aria-label="Delete habit"
                          className="text-slate-400 hover:text-red-400 p-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="h-1 rounded-full bg-white/8 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-red-600 via-amber-400 to-cyan-400"
                        style={{ width: `${weeklyTarget}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Long-Term Goals */}
        <div className="stark-panel rounded-2xl p-6 space-y-4">
          <h2 className="font-display text-xl font-bold text-white">Long-Term Goals</h2>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!goalTitle.trim()) return;
              await onCreateGoal({
                title: goalTitle.trim(),
                domain: 'discipline',
                targetValue: Number(targetVal) || 100,
                unit,
              });
              setGoalTitle('');
            }}
            className="grid grid-cols-12 gap-2"
          >
            <input
              type="text"
              required
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="Goal title"
              className="stark-input col-span-6 min-h-[42px] rounded-xl px-3 text-sm"
            />
            <input
              type="number"
              value={targetVal}
              onChange={(e) => setTargetVal(e.target.value)}
              placeholder="Target"
              className="stark-input col-span-2 min-h-[42px] rounded-xl px-2 text-xs tabular-nums"
            />
            <input
              type="text"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="Unit"
              className="stark-input col-span-2 min-h-[42px] rounded-xl px-2 text-xs"
            />
            <button
              type="submit"
              className="stark-btn-primary col-span-2 min-h-[42px] rounded-xl text-xs font-semibold flex items-center justify-center cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="space-y-4">
            {goals.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-300">No long-term goals defined yet.</p>
            ) : (
              goals.map((g) => {
                const pct = Math.min(
                  100,
                  Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100),
                );
                return (
                  <div
                    key={g.id}
                    className="p-4 rounded-xl border border-amber-500/20 bg-black/35 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Shield className="w-4 h-4 text-amber-400 shrink-0" />
                        <span className="text-sm font-medium text-white truncate">{g.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteGoal(g.id)}
                        aria-label="Delete goal"
                        className="text-slate-400 hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                      <span>
                        {g.currentValue} / {g.targetValue} {g.unit}
                      </span>
                      <span className="text-cyan-300">{pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={g.targetValue}
                      value={g.currentValue}
                      onChange={(e) => void onUpdateGoal(g.id, Number(e.target.value))}
                      className="w-full accent-amber-400 cursor-pointer"
                    />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
