import { jsPDF } from 'jspdf';
import type { HealthOverviewData } from '../types/starkcore';

export type HealthReportPeriod = 'daily' | 'weekly' | 'monthly';

function getCutoffDate(period: HealthReportPeriod): string {
  const d = new Date();
  if (period === 'daily') {
    return d.toISOString().slice(0, 10);
  }
  const daysBack = period === 'weekly' ? 6 : 29;
  d.setDate(d.getDate() - daysBack);
  return d.toISOString().slice(0, 10);
}

function calcBmi(weightKg: number | null, heightCm: number | null): string {
  if (!weightKg || !heightCm || heightCm <= 0) return 'Not recorded';
  const m = heightCm / 100;
  const bmi = weightKg / (m * m);
  let label = 'Normal';
  if (bmi < 18.5) label = 'Underweight';
  else if (bmi >= 25 && bmi < 30) label = 'Overweight';
  else if (bmi >= 30) label = 'Obese';
  return `${bmi.toFixed(1)} (${label})`;
}

export function exportHealthReportPdf(
  data: HealthOverviewData,
  period: HealthReportPeriod,
  userLabel: string,
): void {
  const cutoff = getCutoffDate(period);
  const today = new Date().toISOString().slice(0, 10);

  const activity = data.activityLogs.filter((a) => a.logDate >= cutoff);
  const nutrition = data.nutritionLogs.filter((n) => n.logDate >= cutoff);
  const sleep = data.sleepLogs.filter((s) => s.sleepDate >= cutoff);
  const vitals = data.vitalsLogs.filter((v) => v.recordedAt.slice(0, 10) >= cutoff);
  const mood = data.moodLogs.filter((m) => m.logDate >= cutoff);
  const workouts = data.workouts.filter((w) => w.workoutDate >= cutoff);

  const totalSteps = activity.reduce((acc, a) => acc + a.steps, 0);
  const totalActiveMin = activity.reduce((acc, a) => acc + a.activeMinutes, 0);
  const totalCalBurned = activity.reduce((acc, a) => acc + a.caloriesBurned, 0);
  const totalCalConsumed = nutrition.reduce((acc, n) => acc + n.calories, 0);
  const totalProtein = nutrition.reduce((acc, n) => acc + n.proteinG, 0);
  const totalCarbs = nutrition.reduce((acc, n) => acc + n.carbsG, 0);
  const totalFat = nutrition.reduce((acc, n) => acc + n.fatG, 0);
  const totalWaterL = nutrition.reduce((acc, n) => acc + n.waterMl, 0) / 1000;
  const avgSleep = sleep.length > 0 ? sleep.reduce((acc, s) => acc + s.durationHours, 0) / sleep.length : null;
  const avgQuality = sleep.length > 0 ? sleep.reduce((acc, s) => acc + s.quality, 0) / sleep.length : null;

  const hrRows = vitals.filter((v) => v.heartRateBpm !== null);
  const avgHr = hrRows.length > 0 ? hrRows.reduce((a, v) => a + (v.heartRateBpm ?? 0), 0) / hrRows.length : null;
  const spo2Rows = vitals.filter((v) => v.spo2Percent !== null);
  const avgSpo2 = spo2Rows.length > 0 ? spo2Rows.reduce((a, v) => a + (v.spo2Percent ?? 0), 0) / spo2Rows.length : null;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 44;
  let y = 50;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = 48;
    }
  };

  // Header Banner
  doc.setFillColor(8, 12, 20);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(1.5);
  doc.line(0, 88, pageWidth, 88);

  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('STARKCORE HEALTH CENTRE', margin, 38);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  const periodTitle = period === 'daily' ? 'Daily Summary' : period === 'weekly' ? '7-Day Summary' : '30-Day Summary';
  doc.text(`${periodTitle}  |  ${cutoff} to ${today}`, margin, 58);
  doc.text(`Profile: ${userLabel}  |  Generated: ${new Date().toLocaleString()}`, margin, 73);

  y = 114;

  const addSectionTitle = (title: string) => {
    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(14, 116, 144);
    doc.text(title.toUpperCase(), margin, y);
    y += 5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.7);
    doc.line(margin, y, pageWidth - margin, y);
    y += 16;
  };

  const addLine = (label: string, value: string) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(30, 41, 59);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(value, margin + 170, y);
    y += 15;
  };

  addSectionTitle('1. Profile & Body Composition');
  addLine('Age / Sex:', `${data.profile.age ?? 'Not set'} / ${data.profile.sex || 'unspecified'}`);
  addLine('Height / Weight:', `${data.profile.heightCm ? `${data.profile.heightCm} cm` : 'Not set'} / ${data.profile.weightKg ? `${data.profile.weightKg} kg` : 'Not set'}`);
  addLine('Target Weight / Goal:', `${data.profile.targetWeightKg ? `${data.profile.targetWeightKg} kg` : 'Not set'} (${data.profile.fitnessGoal})`);
  addLine('BMI Estimate:', calcBmi(data.profile.weightKg, data.profile.heightCm));
  if (data.profile.bloodType || data.profile.allergies) {
    addLine('Blood Type / Allergies:', `${data.profile.bloodType || 'Not set'} / ${data.profile.allergies || 'None listed'}`);
  }
  y += 6;

  addSectionTitle('2. Fitness & Activity');
  addLine('Activity Records:', `${activity.length} logs (${workouts.length} workouts logged)`);
  addLine('Total Steps:', `${totalSteps.toLocaleString()} steps`);
  addLine('Active Minutes:', `${totalActiveMin} min`);
  addLine('Est. Calories Burned:', `${totalCalBurned.toLocaleString()} kcal`);
  y += 6;

  addSectionTitle('3. Nutrition & Hydration');
  addLine('Nutrition Logs:', `${nutrition.length} entries`);
  addLine('Calories Consumed:', `${totalCalConsumed.toLocaleString()} kcal`);
  addLine('Macros (P / C / F):', `${totalProtein.toFixed(0)}g / ${totalCarbs.toFixed(0)}g / ${totalFat.toFixed(0)}g`);
  addLine('Water Intake:', `${totalWaterL.toFixed(2)} L`);
  y += 6;

  addSectionTitle('4. Sleep Monitoring');
  addLine('Sleep Nights Logged:', `${sleep.length}`);
  addLine('Average Duration:', avgSleep !== null ? `${avgSleep.toFixed(1)} hours` : 'No data logged');
  addLine('Average Quality:', avgQuality !== null ? `${avgQuality.toFixed(1)} / 5` : 'No data logged');
  y += 6;

  addSectionTitle('5. Heart & Vitals (Recorded Only)');
  addLine('Vitals Entries:', `${vitals.length}`);
  addLine('Average Heart Rate:', avgHr !== null ? `${Math.round(avgHr)} bpm` : 'No data logged');
  addLine('Average SpO2:', avgSpo2 !== null ? `${avgSpo2.toFixed(1)}%` : 'No data logged');
  if (vitals.length > 0) {
    const latest = vitals[0];
    addLine(
      'Latest Reading:',
      `${latest.recordedAt.replace('T', ' ')} | HR: ${latest.heartRateBpm ?? '-'} | BP: ${latest.systolicMmhg ?? '-'}/${latest.diastolicMmhg ?? '-'} | Temp: ${latest.temperatureC ?? '-'} C [${latest.source}]`,
    );
  }
  y += 6;

  addSectionTitle('6. Mental Wellness & Medications');
  addLine('Mood Check-ins:', `${mood.length}`);
  if (mood.length > 0) {
    const avgStress = mood.reduce((a, m) => a + m.stressLevel, 0) / mood.length;
    const avgEnergy = mood.reduce((a, m) => a + m.energyLevel, 0) / mood.length;
    addLine('Avg Stress / Energy:', `${avgStress.toFixed(1)} / 10 stress  |  ${avgEnergy.toFixed(1)} / 10 energy`);
  }
  addLine('Tracked Medications:', data.medications.length > 0 ? data.medications.map((m) => `${m.name} (${m.dosage || 'dose unset'})`).join(', ') : 'None listed');

  // Recent Activity / Vitals Table Preview
  if (activity.length > 0) {
    y += 6;
    addSectionTitle('7. Recent Activity Log');
    for (const row of activity.slice(0, 8)) {
      ensureSpace(16);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      doc.text(
        `${row.logDate}  |  ${row.steps.toLocaleString()} steps  |  ${row.activeMinutes} min  |  ${row.caloriesBurned} kcal  |  ${row.source}`,
        margin,
        y,
      );
      y += 14;
    }
  }

  // Disclaimer Footer
  ensureSpace(44);
  y += 12;
  doc.setDrawColor(220, 38, 38);
  doc.setLineWidth(0.7);
  doc.line(margin, y, pageWidth - margin, y);
  y += 14;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Disclaimer: This report summarizes only user-recorded entries inside STARKCORE Health Centre. It is not a medical diagnosis or prescription. Consult a qualified healthcare clinician for medical advice or treatment decisions.',
    margin,
    y,
    { maxWidth: pageWidth - margin * 2 },
  );

  doc.save(`starkcore-health-report-${period}-${today}.pdf`);
}
