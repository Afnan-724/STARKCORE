export type ModuleId =
  | 'home'
  | 'ai'
  | 'health'
  | 'missions'
  | 'alarms'
  | 'reminders'
  | 'fitness'
  | 'discipline'
  | 'planner'
  | 'intelligence'
  | 'knowledge'
  | 'finance'
  | 'journal'
  | 'utilities'
  | 'settings';

export type AlarmSoundId = 'arc_chime' | 'repulsor_pulse' | 'jarvis_tone' | 'classic_bell';

export interface ProposedAiAction {
  id: string;
  type:
    | 'create_task'
    | 'create_alarm'
    | 'schedule_reminder'
    | 'add_calendar_event'
    | 'create_habit'
    | 'save_note'
    | 'save_memory';
  summary: string;
  payload: Record<string, unknown>;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
}

export interface UserPreferences {
  id: number;
  userId: number;
  aiPersona: string;
  voiceEnabled: boolean;
  voiceRate: number;
  themeAccent: string;
  notificationsEnabled: boolean;
  briefingTime: string;
  characterArtOverrides: Record<string, string>;
}

export interface TaskItem {
  id: number;
  title: string;
  description: string;
  priority: 'critical' | 'high' | 'medium' | 'low' | string;
  category: string;
  status: 'pending' | 'in_progress' | 'completed' | string;
  dueDate: string | null;
  dueTime: string | null;
  recurring: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface ReminderItem {
  id: number;
  title: string;
  description?: string;
  remindAt: string;
  recurring: 'none' | 'daily' | 'weekly' | 'custom' | string;
  recurrenceDays?: number[];
  isTriggered: boolean;
  isCompleted: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface AlarmItem {
  id: number;
  label: string;
  hour: number;
  minute: number;
  repeatDays: number[];
  sound: AlarmSoundId | string;
  timezone: string;
  enabled: boolean;
  snoozeUntil: string | null;
  lastTriggeredKey: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AlarmHistoryItem {
  id: number;
  alarmId: number | null;
  label: string;
  eventType: 'triggered' | 'snoozed' | 'dismissed' | string;
  triggeredAt: string;
}

export interface CalendarEventItem {
  id: number;
  title: string;
  eventDate: string;
  startTime: string;
  endTime: string | null;
  category: string;
  notes: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface HabitItem {
  id: number;
  title: string;
  frequency: string;
  streak: number;
  bestStreak: number;
  lastCompletedDate: string | null;
  totalCompletions: number;
}

export interface GoalItem {
  id: number;
  title: string;
  domain: string;
  targetValue: number;
  currentValue: number;
  unit: string;
  deadline: string | null;
  status: string;
}

export interface FocusSessionItem {
  id: number;
  taskTitle: string;
  durationMinutes: number;
  mode: string;
  completedAt: string;
}

export interface WorkoutExercise {
  name: string;
  sets: number;
  reps: number;
  weightKg: number;
}

export interface WorkoutItem {
  id: number;
  title: string;
  workoutDate: string;
  durationMinutes: number;
  exercises: WorkoutExercise[];
  notes: string;
}

export interface BodyMetricItem {
  id: number;
  recordedDate: string;
  weightKg: number | null;
  calories: number | null;
  proteinGrams: number | null;
  waterLiters: number | null;
}

export interface TransactionItem {
  id: number;
  type: 'income' | 'expense' | string;
  amount: number;
  category: string;
  description: string;
  txDate: string;
}

export interface BudgetItem {
  id: number;
  category: string;
  monthlyLimit: number;
}

export interface NoteItem {
  id: number;
  title: string;
  content: string;
  tags: string;
  sourceUrl: string | null;
  kind: 'note' | 'link' | 'document' | string;
  isPinned: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface JournalEntryItem {
  id: number;
  entryDate: string;
  title: string;
  content: string;
  mood: string;
  isPrivate: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface StudySubjectItem {
  id: number;
  title: string;
  roadmap: string;
  progressPercent: number;
  hoursLogged: number;
  notes: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  createdAt: string;
}

export interface AiMemoryItem {
  id: number;
  category: 'goal' | 'preference' | 'routine' | 'plan' | string;
  content: string;
  createdAt: string;
}

export type AiResponseMode = 'quick' | 'smart' | 'deep';

export interface AiConversationItem {
  id: number;
  title: string;
  createdAt?: string;
  updatedAt: string;
  messageCount?: number;
  lastMessagePreview?: string;
  hasSummary?: boolean;
}

export interface AiContextStats {
  totalMessages: number;
  summarizedMessages: number;
  memoryCount: number;
  retrievedHistoryCount: number;
  inputTokenLimit: number;
  estimatedContextTokens: number;
}

export interface AiMessageItem {
  id: number;
  conversationId: number;
  role: 'user' | 'assistant' | string;
  content: string;
  proposedActions: ProposedAiAction[];
  actionsStatus: 'none' | 'pending' | 'confirmed' | 'cancelled' | string;
  attachmentName: string | null;
  createdAt: string;
}

export interface LifeItem {
  id: number;
  module: 'birthday' | 'shopping' | 'travel' | 'emergency' | 'document' | string;
  title: string;
  subtitle: string;
  metaDate: string | null;
  isDone: boolean;
  details: Record<string, string>;
}

export interface DashboardState {
  user: UserProfile;
  preferences: UserPreferences;
  tasks: TaskItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  alarmHistory: AlarmHistoryItem[];
  calendarEvents: CalendarEventItem[];
  habits: HabitItem[];
  goals: GoalItem[];
  focusSessions: FocusSessionItem[];
  workouts: WorkoutItem[];
  bodyMetrics: BodyMetricItem[];
  transactions: TransactionItem[];
  budgets: BudgetItem[];
  notes: NoteItem[];
  journalEntries: JournalEntryItem[];
  studySubjects: StudySubjectItem[];
  notifications: NotificationItem[];
  aiMemories: AiMemoryItem[];
  lifeItems: LifeItem[];
}

// --- Health Centre Types ---
export interface HealthProfile {
  id: number;
  userId: number;
  age: number | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  sex: string;
  activityLevel: string;
  dailyStepsGoal: number;
  dailyCaloriesGoal: number;
  dailyProteinGoalG: number;
  dailyCarbsGoalG: number;
  dailyFatGoalG: number;
  dailyWaterLitersGoal: number;
  dailySleepHoursGoal: number;
  fitnessGoal: string;
  bloodType: string;
  allergies: string;
  emergencyContact: string;
  aiConsentGiven: boolean;
  updatedAt?: string;
}

export interface HealthActivityLog {
  id: number;
  userId?: number;
  logDate: string;
  steps: number;
  activeMinutes: number;
  caloriesBurned: number;
  distanceKm: number;
  source: 'manual' | 'device' | string;
  notes: string;
  createdAt?: string;
}

export interface HealthNutritionLog {
  id: number;
  userId?: number;
  logDate: string;
  mealType: 'breakfast' | 'lunch' | 'snack' | 'dinner' | 'water' | string;
  foodName: string;
  servingSize: string;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  waterMl: number;
  createdAt?: string;
}

export interface HealthSleepLog {
  id: number;
  userId?: number;
  sleepDate: string;
  bedTime: string;
  wakeTime: string;
  durationHours: number;
  quality: number;
  awakenings: number;
  notes: string;
  createdAt?: string;
}

export interface HealthVitalsLog {
  id: number;
  userId?: number;
  recordedAt: string;
  heartRateBpm: number | null;
  systolicMmhg: number | null;
  diastolicMmhg: number | null;
  spo2Percent: number | null;
  temperatureC: number | null;
  source: 'manual' | 'device' | string;
  notes: string;
  createdAt?: string;
}

export interface HealthBodyMeasurement {
  id: number;
  userId?: number;
  recordedDate: string;
  weightKg: number | null;
  bodyFatPercent: number | null;
  waistCm: number | null;
  chestCm: number | null;
  armCm: number | null;
  hipCm: number | null;
  notes: string;
  createdAt?: string;
}

export interface HealthMedicalRecord {
  id: number;
  userId?: number;
  recordType: 'report' | 'prescription' | 'lab' | 'imaging' | 'vaccination' | 'other' | string;
  title: string;
  recordDate: string;
  provider: string;
  summary: string;
  fileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  createdAt?: string;
}

export interface HealthMedication {
  id: number;
  userId?: number;
  name: string;
  dosage: string;
  frequency: string;
  scheduleTimes: string[];
  startDate: string | null;
  endDate: string | null;
  instructions: string;
  enabled: boolean;
  createdAt?: string;
}

export interface HealthMedicationLog {
  id: number;
  userId?: number;
  medicationId: number;
  logDate: string;
  scheduledTime: string;
  status: 'taken' | 'skipped' | string;
  loggedAt?: string;
}

export interface HealthMoodLog {
  id: number;
  userId?: number;
  logDate: string;
  mood: string;
  stressLevel: number;
  energyLevel: number;
  exerciseDone: string;
  journalNote: string;
  createdAt?: string;
}

export interface HealthOverviewData {
  profile: HealthProfile;
  activityLogs: HealthActivityLog[];
  nutritionLogs: HealthNutritionLog[];
  sleepLogs: HealthSleepLog[];
  vitalsLogs: HealthVitalsLog[];
  bodyMeasurements: HealthBodyMeasurement[];
  medicalRecords: HealthMedicalRecord[];
  medications: HealthMedication[];
  medicationLogs: HealthMedicationLog[];
  moodLogs: HealthMoodLog[];
  workouts: WorkoutItem[];
  bodyMetrics: BodyMetricItem[];
}

