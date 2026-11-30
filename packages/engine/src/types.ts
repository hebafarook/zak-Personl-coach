export type TrainingCategory = 'adult_woman' | 'adult_man' | 'youth_athlete';
export type Units = 'metric' | 'imperial';
export type Experience = 'none' | 'beginner' | 'intermediate' | 'advanced';
export type Locale = 'en' | 'ar';

export type Equipment =
  | 'bodyweight' | 'dumbbells' | 'barbell' | 'bands' | 'cable' | 'machines' | 'smith'
  | 'kettlebell' | 'stability_ball' | 'foam_roller' | 'bench' | 'pullup_bar' | 'box'
  | 'treadmill' | 'bike' | 'elliptical' | 'rower' | 'cones' | 'soccer_ball';

export const GYM_EQUIPMENT: Equipment[] = [
  'bodyweight', 'dumbbells', 'barbell', 'bands', 'cable', 'machines', 'smith', 'kettlebell',
  'stability_ball', 'foam_roller', 'bench', 'pullup_bar', 'box', 'treadmill', 'bike', 'elliptical', 'rower',
];

export type ProgramType =
  | 'transformation_40' | 'women_sculpt' | 'men_muscle' | 'fat_loss_preserve' | 'general_fitness'
  | 'corrective' | 'strength_conditioning' | 'sports_performance' | 'youth_soccer' | 'over_40'
  | 'over_50' | 'home' | 'gym' | 'mobility' | 'beginner' | 'custom';

export type OptPhase = 1 | 2 | 3 | 4 | 5;

export type MuscleGroup =
  | 'neck' | 'chest' | 'upper_back' | 'lats' | 'shoulders' | 'biceps' | 'triceps' | 'forearms'
  | 'core' | 'obliques' | 'lower_back' | 'glutes' | 'hip_flexors' | 'adductors' | 'abductors'
  | 'quads' | 'hamstrings' | 'calves' | 'tibialis' | 'full_body' | 'cardio';

export interface Profile {
  name: string;
  dateOfBirth: string; // ISO date
  category: TrainingCategory;
  sex?: 'female' | 'male';
  heightCm: number;
  weightKg: number;
  units: Units;
  experience: Experience;
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'very_active';
  occupation?: string;
  locale: Locale;
  trainingDays: number; // per week
  sessionMinutes: number;
  access: 'gym' | 'home' | 'both';
  equipment: Equipment[];
  coachVoice?: string;
  timeZone: string;
  guardianConsent?: { guardianName: string; guardianEmail: string; consentedAt: string } | null;
}

export interface Goals {
  primary: GoalKey;
  secondary?: GoalKey;
  focusRegions: MuscleGroup[];
  timelineWeeks?: number;
  enjoys?: string[];
  barriers?: string[];
}

export type GoalKey =
  | 'fat_loss' | 'muscle_gain' | 'recomposition' | 'strength' | 'endurance' | 'mobility'
  | 'posture' | 'sports_performance' | 'general_health';

export function ageFromDob(dob: string, now: Date = new Date()): number {
  const d = new Date(dob);
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export function isMinor(profile: Pick<Profile, 'dateOfBirth'>, now?: Date): boolean {
  return ageFromDob(profile.dateOfBirth, now) < 18;
}
