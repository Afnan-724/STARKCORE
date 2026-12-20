import { Router, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { db, redactDatabaseSecrets } from '../db/index.ts';
import {
  bodyMetrics,
  healthActivityLogs,
  healthBodyMeasurements,
  healthMedicalRecords,
  healthMedicationLogs,
  healthMedications,
  healthMoodLogs,
  healthNutritionLogs,
  healthProfiles,
  healthSleepLogs,
  healthVitalsLogs,
  workouts,
} from '../db/schema.ts';
import { getOrCreateUser } from '../db/users.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { aiProvider, classifyAiError } from '../lib/ai-provider.ts';

export const healthRouter = Router();

async function resolveUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? `${uid}@starkcore.local`;
  const displayName = req.user!.name ?? null;
  const photoUrl = req.user!.picture ?? null;
  return getOrCreateUser(uid, email, displayName, photoUrl);
}

function handleError(res: Response, err: unknown, fallback: string) {
  const safeMsg = redactDatabaseSecrets(err instanceof Error ? err.message : fallback);
  console.error(fallback, safeMsg);
  res.status(500).json({ error: process.env['NODE_ENV'] === 'production' ? fallback : safeMsg });
}

function toFiniteNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

function computeSleepHours(bedTime: string, wakeTime: string): number {
  const [bh, bm] = bedTime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => !Number.isFinite(n))) return 0;
  let start = bh * 60 + bm;
  let end = wh * 60 + wm;
  if (end <= start) end += 24 * 60;
  return Math.round(((end - start) / 60) * 100) / 100;
}

const DEFAULT_PROFILE = {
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
};

// --- Full Health Overview ---
healthRouter.get('/overview', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const [
      profileRows,
      activityLogs,
      nutritionLogs,
      sleepLogs,
      vitalsLogs,
      bodyMeasurements,
      medicalRecords,
      medications,
      medicationLogs,
      moodLogs,
      userWorkouts,
      userBodyMetrics,
    ] = await Promise.all([
      db.select().from(healthProfiles).where(eq(healthProfiles.userId, user.id)).limit(1),
      db.select().from(healthActivityLogs).where(eq(healthActivityLogs.userId, user.id)).orderBy(desc(healthActivityLogs.logDate), desc(healthActivityLogs.id)),
      db.select().from(healthNutritionLogs).where(eq(healthNutritionLogs.userId, user.id)).orderBy(desc(healthNutritionLogs.logDate), desc(healthNutritionLogs.id)),
      db.select().from(healthSleepLogs).where(eq(healthSleepLogs.userId, user.id)).orderBy(desc(healthSleepLogs.sleepDate), desc(healthSleepLogs.id)),
      db.select().from(healthVitalsLogs).where(eq(healthVitalsLogs.userId, user.id)).orderBy(desc(healthVitalsLogs.recordedAt), desc(healthVitalsLogs.id)),
      db.select().from(healthBodyMeasurements).where(eq(healthBodyMeasurements.userId, user.id)).orderBy(desc(healthBodyMeasurements.recordedDate), desc(healthBodyMeasurements.id)),
      db
        .select({
          id: healthMedicalRecords.id,
          userId: healthMedicalRecords.userId,
          recordType: healthMedicalRecords.recordType,
          title: healthMedicalRecords.title,
          recordDate: healthMedicalRecords.recordDate,
          provider: healthMedicalRecords.provider,
          summary: healthMedicalRecords.summary,
          fileName: healthMedicalRecords.fileName,
          mimeType: healthMedicalRecords.mimeType,
          fileSizeBytes: healthMedicalRecords.fileSizeBytes,
          createdAt: healthMedicalRecords.createdAt,
        })
        .from(healthMedicalRecords)
        .where(eq(healthMedicalRecords.userId, user.id))
        .orderBy(desc(healthMedicalRecords.recordDate), desc(healthMedicalRecords.id)),
      db.select().from(healthMedications).where(eq(healthMedications.userId, user.id)).orderBy(desc(healthMedications.id)),
      db.select().from(healthMedicationLogs).where(eq(healthMedicationLogs.userId, user.id)).orderBy(desc(healthMedicationLogs.loggedAt)),
      db.select().from(healthMoodLogs).where(eq(healthMoodLogs.userId, user.id)).orderBy(desc(healthMoodLogs.logDate), desc(healthMoodLogs.id)),
      db.select().from(workouts).where(eq(workouts.userId, user.id)).orderBy(desc(workouts.workoutDate), desc(workouts.id)),
      db.select().from(bodyMetrics).where(eq(bodyMetrics.userId, user.id)).orderBy(desc(bodyMetrics.recordedDate), desc(bodyMetrics.id)),
    ]);

    res.json({
      profile: profileRows[0] ?? { id: 0, userId: user.id, ...DEFAULT_PROFILE },
      activityLogs,
      nutritionLogs,
      sleepLogs,
      vitalsLogs,
      bodyMeasurements,
      medicalRecords,
      medications,
      medicationLogs,
      moodLogs,
      workouts: userWorkouts,
      bodyMetrics: userBodyMetrics,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load Health Centre overview');
  }
});

// --- Health Profile ---
healthRouter.put('/profile', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const existing = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, user.id)).limit(1);

    const payload = {
      age: body['age'] !== undefined ? toFiniteNumber(body['age']) : (existing[0]?.age ?? null),
      heightCm: body['heightCm'] !== undefined ? toFiniteNumber(body['heightCm']) : (existing[0]?.heightCm ?? null),
      weightKg: body['weightKg'] !== undefined ? toFiniteNumber(body['weightKg']) : (existing[0]?.weightKg ?? null),
      targetWeightKg: body['targetWeightKg'] !== undefined ? toFiniteNumber(body['targetWeightKg']) : (existing[0]?.targetWeightKg ?? null),
      sex: typeof body['sex'] === 'string' ? body['sex'] : (existing[0]?.sex ?? 'unspecified'),
      activityLevel: typeof body['activityLevel'] === 'string' ? body['activityLevel'] : (existing[0]?.activityLevel ?? 'moderate'),
      dailyStepsGoal: Math.max(1000, Math.round(toFiniteNumber(body['dailyStepsGoal']) ?? existing[0]?.dailyStepsGoal ?? 8000)),
      dailyCaloriesGoal: Math.max(800, Math.round(toFiniteNumber(body['dailyCaloriesGoal']) ?? existing[0]?.dailyCaloriesGoal ?? 2200)),
      dailyProteinGoalG: Math.max(20, Math.round(toFiniteNumber(body['dailyProteinGoalG']) ?? existing[0]?.dailyProteinGoalG ?? 140)),
      dailyCarbsGoalG: Math.max(20, Math.round(toFiniteNumber(body['dailyCarbsGoalG']) ?? existing[0]?.dailyCarbsGoalG ?? 230)),
      dailyFatGoalG: Math.max(10, Math.round(toFiniteNumber(body['dailyFatGoalG']) ?? existing[0]?.dailyFatGoalG ?? 70)),
      dailyWaterLitersGoal: Math.max(0.5, toFiniteNumber(body['dailyWaterLitersGoal']) ?? existing[0]?.dailyWaterLitersGoal ?? 2.5),
      dailySleepHoursGoal: Math.max(4, Math.min(14, toFiniteNumber(body['dailySleepHoursGoal']) ?? existing[0]?.dailySleepHoursGoal ?? 8)),
      fitnessGoal: typeof body['fitnessGoal'] === 'string' ? body['fitnessGoal'] : (existing[0]?.fitnessGoal ?? 'maintain'),
      bloodType: typeof body['bloodType'] === 'string' ? body['bloodType'].slice(0, 16) : (existing[0]?.bloodType ?? ''),
      allergies: typeof body['allergies'] === 'string' ? body['allergies'].slice(0, 500) : (existing[0]?.allergies ?? ''),
      emergencyContact: typeof body['emergencyContact'] === 'string' ? body['emergencyContact'].slice(0, 200) : (existing[0]?.emergencyContact ?? ''),
      aiConsentGiven: typeof body['aiConsentGiven'] === 'boolean' ? body['aiConsentGiven'] : (existing[0]?.aiConsentGiven ?? false),
      updatedAt: new Date(),
    };

    if (existing[0]) {
      const [updated] = await db
        .update(healthProfiles)
        .set(payload)
        .where(eq(healthProfiles.userId, user.id))
        .returning();
      res.json(updated);
    } else {
      const [created] = await db
        .insert(healthProfiles)
        .values({ userId: user.id, ...payload })
        .returning();
      res.status(201).json(created);
    }
  } catch (err) {
    handleError(res, err, 'Failed to save health profile');
  }
});

// --- Activity & Steps ---
healthRouter.post('/activity', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const logDate = typeof body['logDate'] === 'string' && body['logDate'] ? body['logDate'] : new Date().toISOString().slice(0, 10);
    const steps = Math.max(0, Math.round(toFiniteNumber(body['steps']) ?? 0));
    const activeMinutes = Math.max(0, Math.round(toFiniteNumber(body['activeMinutes']) ?? 0));
    const caloriesBurned = Math.max(0, Math.round(toFiniteNumber(body['caloriesBurned']) ?? Math.round(steps * 0.04 + activeMinutes * 6)));
    const distanceKm = Math.max(0, toFiniteNumber(body['distanceKm']) ?? Math.round((steps * 0.00076) * 100) / 100);
    const source = body['source'] === 'device' ? 'device' : 'manual';
    const notes = typeof body['notes'] === 'string' ? body['notes'].trim() : '';

    const [created] = await db
      .insert(healthActivityLogs)
      .values({ userId: user.id, logDate, steps, activeMinutes, caloriesBurned, distanceKm, source, notes })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log activity');
  }
});

healthRouter.patch('/activity/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof healthActivityLogs.$inferInsert> = {};
    if (typeof body['logDate'] === 'string') updates.logDate = body['logDate'];
    if (body['steps'] !== undefined) updates.steps = Math.max(0, Math.round(toFiniteNumber(body['steps']) ?? 0));
    if (body['activeMinutes'] !== undefined) updates.activeMinutes = Math.max(0, Math.round(toFiniteNumber(body['activeMinutes']) ?? 0));
    if (body['caloriesBurned'] !== undefined) updates.caloriesBurned = Math.max(0, Math.round(toFiniteNumber(body['caloriesBurned']) ?? 0));
    if (body['distanceKm'] !== undefined) updates.distanceKm = Math.max(0, toFiniteNumber(body['distanceKm']) ?? 0);
    if (typeof body['notes'] === 'string') updates.notes = body['notes'].trim();

    const [updated] = await db
      .update(healthActivityLogs)
      .set(updates)
      .where(and(eq(healthActivityLogs.id, id), eq(healthActivityLogs.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Activity log not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update activity');
  }
});

healthRouter.delete('/activity/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthActivityLogs).where(and(eq(healthActivityLogs.id, id), eq(healthActivityLogs.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete activity');
  }
});

// --- Nutrition & Hydration ---
healthRouter.post('/nutrition', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const foodName = typeof body['foodName'] === 'string' ? body['foodName'].trim() : '';
    const waterMl = Math.max(0, Math.round(toFiniteNumber(body['waterMl']) ?? 0));
    if (!foodName && waterMl === 0) {
      res.status(400).json({ error: 'Provide a food name or water intake amount' });
      return;
    }
    const [created] = await db
      .insert(healthNutritionLogs)
      .values({
        userId: user.id,
        logDate: typeof body['logDate'] === 'string' && body['logDate'] ? body['logDate'] : new Date().toISOString().slice(0, 10),
        mealType: ['breakfast', 'lunch', 'snack', 'dinner', 'water'].includes(String(body['mealType']))
          ? String(body['mealType'])
          : 'lunch',
        foodName: foodName || 'Water intake',
        servingSize: typeof body['servingSize'] === 'string' && body['servingSize'].trim() ? body['servingSize'].trim() : '1 serving',
        calories: Math.max(0, Math.round(toFiniteNumber(body['calories']) ?? 0)),
        proteinG: Math.max(0, toFiniteNumber(body['proteinG']) ?? 0),
        carbsG: Math.max(0, toFiniteNumber(body['carbsG']) ?? 0),
        fatG: Math.max(0, toFiniteNumber(body['fatG']) ?? 0),
        waterMl,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log nutrition entry');
  }
});

healthRouter.patch('/nutrition/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof healthNutritionLogs.$inferInsert> = {};
    if (typeof body['foodName'] === 'string' && body['foodName'].trim()) updates.foodName = body['foodName'].trim();
    if (typeof body['mealType'] === 'string') updates.mealType = body['mealType'];
    if (typeof body['servingSize'] === 'string') updates.servingSize = body['servingSize'].trim();
    if (body['calories'] !== undefined) updates.calories = Math.max(0, Math.round(toFiniteNumber(body['calories']) ?? 0));
    if (body['proteinG'] !== undefined) updates.proteinG = Math.max(0, toFiniteNumber(body['proteinG']) ?? 0);
    if (body['carbsG'] !== undefined) updates.carbsG = Math.max(0, toFiniteNumber(body['carbsG']) ?? 0);
    if (body['fatG'] !== undefined) updates.fatG = Math.max(0, toFiniteNumber(body['fatG']) ?? 0);
    if (body['waterMl'] !== undefined) updates.waterMl = Math.max(0, Math.round(toFiniteNumber(body['waterMl']) ?? 0));

    const [updated] = await db
      .update(healthNutritionLogs)
      .set(updates)
      .where(and(eq(healthNutritionLogs.id, id), eq(healthNutritionLogs.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Nutrition entry not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update nutrition entry');
  }
});

healthRouter.delete('/nutrition/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthNutritionLogs).where(and(eq(healthNutritionLogs.id, id), eq(healthNutritionLogs.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete nutrition entry');
  }
});

// --- Sleep Monitoring ---
healthRouter.post('/sleep', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const bedTime = typeof body['bedTime'] === 'string' ? body['bedTime'] : '23:00';
    const wakeTime = typeof body['wakeTime'] === 'string' ? body['wakeTime'] : '07:00';
    const durationHours = toFiniteNumber(body['durationHours']) ?? computeSleepHours(bedTime, wakeTime);
    if (durationHours <= 0 || durationHours > 24) {
      res.status(400).json({ error: 'Sleep duration must be between 0 and 24 hours' });
      return;
    }
    const [created] = await db
      .insert(healthSleepLogs)
      .values({
        userId: user.id,
        sleepDate: typeof body['sleepDate'] === 'string' && body['sleepDate'] ? body['sleepDate'] : new Date().toISOString().slice(0, 10),
        bedTime,
        wakeTime,
        durationHours,
        quality: Math.max(1, Math.min(5, Math.round(toFiniteNumber(body['quality']) ?? 3))),
        awakenings: Math.max(0, Math.round(toFiniteNumber(body['awakenings']) ?? 0)),
        notes: typeof body['notes'] === 'string' ? body['notes'].trim() : '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log sleep');
  }
});

healthRouter.delete('/sleep/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthSleepLogs).where(and(eq(healthSleepLogs.id, id), eq(healthSleepLogs.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete sleep log');
  }
});

// --- Heart & Vitals ---
healthRouter.post('/vitals', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const heartRateBpm = toFiniteNumber(body['heartRateBpm']);
    const systolicMmhg = toFiniteNumber(body['systolicMmhg']);
    const diastolicMmhg = toFiniteNumber(body['diastolicMmhg']);
    const spo2Percent = toFiniteNumber(body['spo2Percent']);
    const temperatureC = toFiniteNumber(body['temperatureC']);

    if (
      heartRateBpm === null &&
      systolicMmhg === null &&
      diastolicMmhg === null &&
      spo2Percent === null &&
      temperatureC === null
    ) {
      res.status(400).json({ error: 'Enter at least one vital measurement' });
      return;
    }

    const [created] = await db
      .insert(healthVitalsLogs)
      .values({
        userId: user.id,
        recordedAt: typeof body['recordedAt'] === 'string' && body['recordedAt'] ? body['recordedAt'] : new Date().toISOString().slice(0, 16),
        heartRateBpm: heartRateBpm !== null ? Math.round(heartRateBpm) : null,
        systolicMmhg: systolicMmhg !== null ? Math.round(systolicMmhg) : null,
        diastolicMmhg: diastolicMmhg !== null ? Math.round(diastolicMmhg) : null,
        spo2Percent,
        temperatureC,
        source: body['source'] === 'device' ? 'device' : 'manual',
        notes: typeof body['notes'] === 'string' ? body['notes'].trim() : '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to record vitals');
  }
});

healthRouter.delete('/vitals/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthVitalsLogs).where(and(eq(healthVitalsLogs.id, id), eq(healthVitalsLogs.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete vital reading');
  }
});

// --- Body Measurements ---
healthRouter.post('/measurements', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const weightKg = toFiniteNumber(body['weightKg']);
    const [created] = await db
      .insert(healthBodyMeasurements)
      .values({
        userId: user.id,
        recordedDate: typeof body['recordedDate'] === 'string' && body['recordedDate'] ? body['recordedDate'] : new Date().toISOString().slice(0, 10),
        weightKg,
        bodyFatPercent: toFiniteNumber(body['bodyFatPercent']),
        waistCm: toFiniteNumber(body['waistCm']),
        chestCm: toFiniteNumber(body['chestCm']),
        armCm: toFiniteNumber(body['armCm']),
        hipCm: toFiniteNumber(body['hipCm']),
        notes: typeof body['notes'] === 'string' ? body['notes'].trim() : '',
      })
      .returning();

    // Sync latest weight into profile if provided
    if (weightKg !== null) {
      const existing = await db.select().from(healthProfiles).where(eq(healthProfiles.userId, user.id)).limit(1);
      if (existing[0]) {
        await db
          .update(healthProfiles)
          .set({ weightKg, updatedAt: new Date() })
          .where(eq(healthProfiles.userId, user.id));
      } else {
        await db.insert(healthProfiles).values({ userId: user.id, ...DEFAULT_PROFILE, weightKg });
      }
    }

    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to record body measurements');
  }
});

healthRouter.delete('/measurements/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthBodyMeasurements).where(and(eq(healthBodyMeasurements.id, id), eq(healthBodyMeasurements.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete body measurement');
  }
});

// --- Medical Records Vault ---
healthRouter.post('/records', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const title = typeof body['title'] === 'string' ? body['title'].trim() : '';
    if (!title) {
      res.status(400).json({ error: 'Record title is required' });
      return;
    }
    const fileBase64 = typeof body['fileBase64'] === 'string' ? body['fileBase64'] : null;
    if (fileBase64 && fileBase64.length > 6_000_000) {
      res.status(400).json({ error: 'File exceeds the 4 MB limit.' });
      return;
    }
    const [created] = await db
      .insert(healthMedicalRecords)
      .values({
        userId: user.id,
        recordType: typeof body['recordType'] === 'string' ? body['recordType'] : 'report',
        title,
        recordDate: typeof body['recordDate'] === 'string' && body['recordDate'] ? body['recordDate'] : new Date().toISOString().slice(0, 10),
        provider: typeof body['provider'] === 'string' ? body['provider'].trim() : '',
        summary: typeof body['summary'] === 'string' ? body['summary'].trim() : '',
        fileName: typeof body['fileName'] === 'string' ? body['fileName'] : null,
        mimeType: typeof body['mimeType'] === 'string' ? body['mimeType'] : null,
        fileBase64,
        fileSizeBytes: toFiniteNumber(body['fileSizeBytes']) ? Math.round(Number(body['fileSizeBytes'])) : null,
      })
      .returning({
        id: healthMedicalRecords.id,
        userId: healthMedicalRecords.userId,
        recordType: healthMedicalRecords.recordType,
        title: healthMedicalRecords.title,
        recordDate: healthMedicalRecords.recordDate,
        provider: healthMedicalRecords.provider,
        summary: healthMedicalRecords.summary,
        fileName: healthMedicalRecords.fileName,
        mimeType: healthMedicalRecords.mimeType,
        fileSizeBytes: healthMedicalRecords.fileSizeBytes,
        createdAt: healthMedicalRecords.createdAt,
      });
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to save medical record');
  }
});

healthRouter.get('/records/:id/download', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const [rec] = await db
      .select()
      .from(healthMedicalRecords)
      .where(and(eq(healthMedicalRecords.id, id), eq(healthMedicalRecords.userId, user.id)))
      .limit(1);
    if (!rec || !rec.fileBase64) {
      res.status(404).json({ error: 'Record file not found' });
      return;
    }
    res.json({
      fileName: rec.fileName || `${rec.title}.bin`,
      mimeType: rec.mimeType || 'application/octet-stream',
      fileBase64: rec.fileBase64,
    });
  } catch (err) {
    handleError(res, err, 'Failed to download medical record');
  }
});

healthRouter.delete('/records/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthMedicalRecords).where(and(eq(healthMedicalRecords.id, id), eq(healthMedicalRecords.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete medical record');
  }
});

// --- Medication Reminders & Adherence Logs ---
healthRouter.post('/medications', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const name = typeof body['name'] === 'string' ? body['name'].trim() : '';
    if (!name) {
      res.status(400).json({ error: 'Medication name is required' });
      return;
    }
    const scheduleTimes = Array.isArray(body['scheduleTimes'])
      ? body['scheduleTimes'].map((t) => String(t).trim()).filter(Boolean)
      : ['08:00'];

    const [created] = await db
      .insert(healthMedications)
      .values({
        userId: user.id,
        name,
        dosage: typeof body['dosage'] === 'string' ? body['dosage'].trim() : '',
        frequency: typeof body['frequency'] === 'string' ? body['frequency'] : 'daily',
        scheduleTimes: scheduleTimes.length > 0 ? scheduleTimes : ['08:00'],
        startDate: typeof body['startDate'] === 'string' && body['startDate'] ? body['startDate'] : null,
        endDate: typeof body['endDate'] === 'string' && body['endDate'] ? body['endDate'] : null,
        instructions: typeof body['instructions'] === 'string' ? body['instructions'].trim() : '',
        enabled: body['enabled'] !== false,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to create medication reminder');
  }
});

healthRouter.patch('/medications/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const updates: Partial<typeof healthMedications.$inferInsert> = {};
    if (typeof body['name'] === 'string' && body['name'].trim()) updates.name = body['name'].trim();
    if (typeof body['dosage'] === 'string') updates.dosage = body['dosage'].trim();
    if (typeof body['frequency'] === 'string') updates.frequency = body['frequency'];
    if (Array.isArray(body['scheduleTimes'])) {
      updates.scheduleTimes = body['scheduleTimes'].map((t) => String(t).trim()).filter(Boolean);
    }
    if (typeof body['instructions'] === 'string') updates.instructions = body['instructions'].trim();
    if (typeof body['enabled'] === 'boolean') updates.enabled = body['enabled'];

    const [updated] = await db
      .update(healthMedications)
      .set(updates)
      .where(and(eq(healthMedications.id, id), eq(healthMedications.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Medication not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    handleError(res, err, 'Failed to update medication');
  }
});

healthRouter.delete('/medications/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthMedications).where(and(eq(healthMedications.id, id), eq(healthMedications.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete medication');
  }
});

healthRouter.post('/medications/:id/log', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const medicationId = Number(req.params['id']);
    const body = req.body as Record<string, unknown>;
    const status = body['status'] === 'skipped' ? 'skipped' : 'taken';
    const [med] = await db
      .select()
      .from(healthMedications)
      .where(and(eq(healthMedications.id, medicationId), eq(healthMedications.userId, user.id)))
      .limit(1);
    if (!med) {
      res.status(404).json({ error: 'Medication not found' });
      return;
    }
    const [created] = await db
      .insert(healthMedicationLogs)
      .values({
        userId: user.id,
        medicationId,
        logDate: typeof body['logDate'] === 'string' && body['logDate'] ? body['logDate'] : new Date().toISOString().slice(0, 10),
        scheduledTime: typeof body['scheduledTime'] === 'string' && body['scheduledTime'] ? body['scheduledTime'] : (med.scheduleTimes[0] ?? '08:00'),
        status,
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log medication dose');
  }
});

// --- Mental Wellness & Mood ---
healthRouter.post('/mood', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const body = req.body as Record<string, unknown>;
    const [created] = await db
      .insert(healthMoodLogs)
      .values({
        userId: user.id,
        logDate: typeof body['logDate'] === 'string' && body['logDate'] ? body['logDate'] : new Date().toISOString().slice(0, 10),
        mood: typeof body['mood'] === 'string' ? body['mood'] : 'focused',
        stressLevel: Math.max(1, Math.min(10, Math.round(toFiniteNumber(body['stressLevel']) ?? 4))),
        energyLevel: Math.max(1, Math.min(10, Math.round(toFiniteNumber(body['energyLevel']) ?? 7))),
        exerciseDone: typeof body['exerciseDone'] === 'string' ? body['exerciseDone'].trim() : '',
        journalNote: typeof body['journalNote'] === 'string' ? body['journalNote'].trim() : '',
      })
      .returning();
    res.status(201).json(created);
  } catch (err) {
    handleError(res, err, 'Failed to log mood');
  }
});

healthRouter.delete('/mood/:id', async (req: AuthRequest, res) => {
  try {
    const user = await resolveUser(req);
    const id = Number(req.params['id']);
    await db.delete(healthMoodLogs).where(and(eq(healthMoodLogs.id, id), eq(healthMoodLogs.userId, user.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete mood log');
  }
});

// --- JARVIS Health AI (reuses the unified optimized Gemini streaming backend with strict safety & consent rules) ---
healthRouter.post('/jarvis-health', async (req: AuthRequest, res) => {
  const reqStartMs = Date.now();
  const user = await resolveUser(req).catch((err) => {
    handleError(res, err, 'Authentication failed');
    return null;
  });
  if (!user) return;

  const { question, includeRecords, history, stream } = req.body as {
    question?: string;
    includeRecords?: boolean;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    stream?: boolean;
  };

  if (!question?.trim()) {
    res.status(400).json({ error: 'Question is required' });
    return;
  }

  const wantsStream = stream === true || (req.headers.accept ?? '').includes('text/event-stream');

  const [profileRows, activityRows, nutritionRows, sleepRows, vitalsRows, moodRows, medRows, recordRows] =
    await Promise.all([
      db.select().from(healthProfiles).where(eq(healthProfiles.userId, user.id)).limit(1),
      db.select().from(healthActivityLogs).where(eq(healthActivityLogs.userId, user.id)).orderBy(desc(healthActivityLogs.logDate)).limit(10),
      db.select().from(healthNutritionLogs).where(eq(healthNutritionLogs.userId, user.id)).orderBy(desc(healthNutritionLogs.logDate)).limit(14),
      db.select().from(healthSleepLogs).where(eq(healthSleepLogs.userId, user.id)).orderBy(desc(healthSleepLogs.sleepDate)).limit(10),
      db.select().from(healthVitalsLogs).where(eq(healthVitalsLogs.userId, user.id)).orderBy(desc(healthVitalsLogs.recordedAt)).limit(10),
      db.select().from(healthMoodLogs).where(eq(healthMoodLogs.userId, user.id)).orderBy(desc(healthMoodLogs.logDate)).limit(8),
      db.select({ name: healthMedications.name, dosage: healthMedications.dosage, frequency: healthMedications.frequency }).from(healthMedications).where(eq(healthMedications.userId, user.id)).limit(20),
      includeRecords
        ? db
            .select({
              title: healthMedicalRecords.title,
              recordType: healthMedicalRecords.recordType,
              recordDate: healthMedicalRecords.recordDate,
              summary: healthMedicalRecords.summary,
            })
            .from(healthMedicalRecords)
            .where(eq(healthMedicalRecords.userId, user.id))
            .orderBy(desc(healthMedicalRecords.recordDate))
            .limit(8)
        : Promise.resolve([]),
    ]);

  const profile = profileRows[0];
  const consentAllowed = Boolean(includeRecords && profile?.aiConsentGiven);

  const healthDirectiveLines = [
    'HEALTH CENTRE SAFETY & ROLE: You are JARVIS Health Guidance inside STARKCORE. Give practical, clear, empathetic educational wellness guidance based ONLY on the actual recorded user data below. NEVER diagnose medical conditions, NEVER prescribe or adjust medication dosages, NEVER fabricate missing biometric readings, and clearly advise consulting a qualified clinician or emergency services for serious/urgent symptoms.',
    `Profile: age=${profile?.age ?? 'unset'}, heightCm=${profile?.heightCm ?? 'unset'}, weightKg=${profile?.weightKg ?? 'unset'}, targetWeightKg=${profile?.targetWeightKg ?? 'unset'}, activityLevel=${profile?.activityLevel ?? 'moderate'}, fitnessGoal=${profile?.fitnessGoal ?? 'maintain'}, stepsGoal=${profile?.dailyStepsGoal ?? 8000}, caloriesGoal=${profile?.dailyCaloriesGoal ?? 2200}, waterGoalL=${profile?.dailyWaterLitersGoal ?? 2.5}, sleepGoalH=${profile?.dailySleepHoursGoal ?? 8}`,
    `Activity: ${activityRows.slice(0, 7).map((a) => `${a.logDate}: ${a.steps} steps, ${a.activeMinutes}m, ${a.caloriesBurned} kcal [${a.source}]`).join(' | ') || 'None logged'}`,
    `Nutrition: ${nutritionRows.slice(0, 8).map((n) => `${n.logDate} ${n.mealType}: ${n.foodName} ${n.calories}kcal P${n.proteinG}g C${n.carbsG}g F${n.fatG}g W${n.waterMl}ml`).join(' | ') || 'None logged'}`,
    `Sleep: ${sleepRows.slice(0, 7).map((s) => `${s.sleepDate}: ${s.durationHours}h (${s.bedTime}-${s.wakeTime}, q=${s.quality}/5)`).join(' | ') || 'None logged'}`,
    `Vitals: ${vitalsRows.slice(0, 7).map((v) => `${v.recordedAt}: HR=${v.heartRateBpm ?? '-'}, BP=${v.systolicMmhg ?? '-'}/${v.diastolicMmhg ?? '-'}, SpO2=${v.spo2Percent ?? '-'}%, Temp=${v.temperatureC ?? '-'}C [${v.source}]`).join(' | ') || 'None logged'}`,
    `Mood: ${moodRows.slice(0, 5).map((m) => `${m.logDate}: ${m.mood}, stress=${m.stressLevel}/10, energy=${m.energyLevel}/10`).join(' | ') || 'None logged'}`,
    `Medications (do NOT recommend dosage changes): ${medRows.map((m) => `${m.name} (${m.dosage}, ${m.frequency})`).join(', ') || 'None listed'}`,
  ];

  if (consentAllowed && recordRows.length > 0) {
    healthDirectiveLines.push(
      `User-consented medical record summaries: ${recordRows.map((r) => `[${r.recordDate} ${r.recordType}] ${r.title}: ${r.summary || '(no text summary)'}`).join(' | ')}`,
    );
  }

  const backendPrepMs = Date.now() - reqStartMs;
  const baseRequest = {
    message: question.trim(),
    history: Array.isArray(history) ? history.slice(-10) : [],
    mode: 'smart' as const,
    extraSystemDirective: healthDirectiveLines.join('\n'),
    disableTools: true,
    skipOperationalContext: true,
    backendPrepMs,
    endpointLabel: 'health' as const,
    context: {
      displayName: user.displayName || user.email.split('@')[0],
      persona: 'jarvis',
      timezone: 'UTC',
      tasksCompletedToday: 0,
      tasksCompletedThisWeek: 0,
      pendingTasksToday: [],
      memories: [],
      pendingTasks: [],
      upcomingReminders: [],
      overdueReminders: [],
      alarms: [],
      todayEvents: [],
      activeHabits: [],
      studySubjects: [],
    },
    currentDateIso: new Date().toISOString().slice(0, 16),
  };

  if (wantsStream) {
    const abortController = new AbortController();
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    res.on('close', () => {
      if (!res.writableEnded) abortController.abort();
    });

    const writeEv = (event: string, data: unknown) => {
      if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      const aiResponse = await aiProvider.streamChat(
        { ...baseRequest, signal: abortController.signal },
        {
          onDelta: (text) => writeEv('delta', { text }),
        },
      );
      writeEv('done', {
        reply: aiResponse.reply,
        modelUsed: aiResponse.modelUsed,
        recordsIncluded: consentAllowed,
        metrics: aiResponse.metrics,
      });
      res.end();
    } catch (err) {
      const classified = classifyAiError(err);
      writeEv('error', { error: classified.message, code: classified.code });
      res.end();
    }
    return;
  }

  try {
    const aiResponse = await aiProvider.chat(baseRequest);
    res.json({
      reply: aiResponse.reply,
      modelUsed: aiResponse.modelUsed,
      recordsIncluded: consentAllowed,
      metrics: aiResponse.metrics,
    });
  } catch (err) {
    const classified = classifyAiError(err);
    res.status(classified.status).json({ error: classified.message, code: classified.code });
  }
});
