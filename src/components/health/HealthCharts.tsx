import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  HealthActivityLog,
  HealthBodyMeasurement,
  HealthMoodLog,
  HealthNutritionLog,
  HealthSleepLog,
  HealthVitalsLog,
} from '../../types/starkcore';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(6, 10, 18, 0.94)',
  border: '1px solid rgba(34, 211, 238, 0.35)',
  borderRadius: '10px',
  color: '#f8fafc',
  fontSize: '12px',
};

const EmptyChart: React.FC<{ message: string }> = ({ message }) => (
  <div className="h-[220px] flex items-center justify-center rounded-xl border border-dashed border-white/12 bg-black/20 px-4 text-center text-xs text-slate-400">
    {message}
  </div>
);

export const ActivityStepsChart: React.FC<{ logs: HealthActivityLog[] }> = ({ logs }) => {
  const byDate = new Map<string, { date: string; steps: number; calories: number }>();
  for (const row of logs) {
    const existing = byDate.get(row.logDate) ?? { date: row.logDate.slice(5), steps: 0, calories: 0 };
    existing.steps += row.steps;
    existing.calories += row.caloriesBurned;
    byDate.set(row.logDate, existing);
  }
  const data = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-14)
    .map(([, val]) => val);

  if (data.length === 0) return <EmptyChart message="Log steps or activity to view your activity trend." />;

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="steps" name="Steps" fill="#22d3ee" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const NutritionMacroChart: React.FC<{ logs: HealthNutritionLog[] }> = ({ logs }) => {
  const protein = Math.round(logs.reduce((acc, n) => acc + n.proteinG, 0));
  const carbs = Math.round(logs.reduce((acc, n) => acc + n.carbsG, 0));
  const fat = Math.round(logs.reduce((acc, n) => acc + n.fatG, 0));
  const total = protein + carbs + fat;

  if (total === 0) return <EmptyChart message="Log meals with protein, carbs, or fat to visualize macro balance." />;

  const data = [
    { name: 'Protein (g)', value: protein, color: '#22d3ee' },
    { name: 'Carbs (g)', value: carbs, color: '#f59e0b' },
    { name: 'Fat (g)', value: fat, color: '#ef4444' },
  ];

  return (
    <div className="h-[220px] w-full flex flex-col sm:flex-row items-center gap-3">
      <div className="flex-1 w-full h-[180px] sm:h-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={72} paddingAngle={3}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE} />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <div className="flex sm:flex-col gap-3 sm:gap-2 text-xs shrink-0 pr-2">
        {data.map((entry) => (
          <div key={entry.name} className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            <span className="text-slate-300">{entry.name.replace(' (g)', '')}:</span>
            <span className="font-mono font-semibold text-white">{entry.value}g</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const WeightTrendChart: React.FC<{ measurements: HealthBodyMeasurement[] }> = ({ measurements }) => {
  const data = [...measurements]
    .filter((m) => m.weightKg !== null)
    .sort((a, b) => a.recordedDate.localeCompare(b.recordedDate))
    .slice(-18)
    .map((m) => ({
      date: m.recordedDate.slice(5),
      weight: m.weightKg,
      bodyFat: m.bodyFatPercent,
    }));

  if (data.length === 0) return <EmptyChart message="Record weight measurements to track your body composition curve." />;

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={['auto', 'auto']} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line type="monotone" dataKey="weight" name="Weight (kg)" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3.5, fill: '#fbbf24' }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const SleepDurationChart: React.FC<{ logs: HealthSleepLog[] }> = ({ logs }) => {
  const data = [...logs]
    .sort((a, b) => a.sleepDate.localeCompare(b.sleepDate))
    .slice(-14)
    .map((s) => ({
      date: s.sleepDate.slice(5),
      hours: s.durationHours,
      quality: s.quality,
    }));

  if (data.length === 0) return <EmptyChart message="Log sleep sessions to view duration and consistency trends." />;

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 12]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Bar dataKey="hours" name="Sleep (hrs)" fill="#38bdf8" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export const VitalsTrendChart: React.FC<{ logs: HealthVitalsLog[] }> = ({ logs }) => {
  const data = [...logs]
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
    .slice(-14)
    .map((v) => ({
      label: v.recordedAt.slice(5, 10),
      hr: v.heartRateBpm,
      sys: v.systolicMmhg,
      dia: v.diastolicMmhg,
      spo2: v.spo2Percent,
    }));

  if (data.length === 0) return <EmptyChart message="Record heart rate, blood pressure, or SpO2 to view vitals charts." />;

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="label" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line type="monotone" dataKey="hr" name="Heart Rate (bpm)" stroke="#ef4444" strokeWidth={2.2} connectNulls dot={{ r: 3 }} />
          <Line type="monotone" dataKey="sys" name="BP Systolic" stroke="#f59e0b" strokeWidth={2} connectNulls dot={{ r: 2.5 }} />
          <Line type="monotone" dataKey="dia" name="BP Diastolic" stroke="#22d3ee" strokeWidth={2} connectNulls dot={{ r: 2.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

export const MoodWellnessChart: React.FC<{ logs: HealthMoodLog[] }> = ({ logs }) => {
  const data = [...logs]
    .sort((a, b) => a.logDate.localeCompare(b.logDate))
    .slice(-14)
    .map((m) => ({
      date: m.logDate.slice(5),
      stress: m.stressLevel,
      energy: m.energyLevel,
    }));

  if (data.length === 0) return <EmptyChart message="Log mood check-ins to track stress and energy patterns." />;

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
          <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis domain={[0, 10]} tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Line type="monotone" dataKey="energy" name="Energy (/10)" stroke="#22d3ee" strokeWidth={2.2} dot={{ r: 3 }} />
          <Line type="monotone" dataKey="stress" name="Stress (/10)" stroke="#ef4444" strokeWidth={2.2} dot={{ r: 3 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};
