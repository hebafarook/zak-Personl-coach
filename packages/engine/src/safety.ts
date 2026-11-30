import { ageFromDob, type Profile } from './types';

/**
 * Exercise readiness screening written for ZAK Coach. This is NOT the PAR-Q+;
 * a licensed questionnaire can be dropped in by replacing READINESS_QUESTIONS.
 */
export interface ReadinessQuestion {
  id: string;
  text: string;
  severity: 'clearance' | 'caution';
  appliesTo?: (p: Profile) => boolean;
}

export const READINESS_QUESTIONS: ReadinessQuestion[] = [
  { id: 'heart_condition', text: 'Has a doctor ever told you that you have a heart condition or high blood pressure?', severity: 'clearance' },
  { id: 'chest_pain', text: 'Do you feel pain or pressure in your chest at rest, during daily activities, or when you exercise?', severity: 'clearance' },
  { id: 'dizziness', text: 'In the past 12 months, have you lost balance because of dizziness or lost consciousness?', severity: 'clearance' },
  { id: 'chronic_condition', text: 'Have you been diagnosed with another chronic condition (other than heart disease or high blood pressure) that is not well controlled?', severity: 'clearance' },
  { id: 'medications', text: 'Are you currently taking prescribed medication for a chronic condition?', severity: 'caution' },
  { id: 'bone_joint', text: 'Do you have a bone, joint, or soft-tissue problem that could be made worse by becoming more physically active?', severity: 'caution' },
  { id: 'recent_surgery', text: 'Have you had surgery in the past 6 months?', severity: 'clearance' },
  { id: 'pregnancy', text: 'Are you currently pregnant or less than 6 months postpartum?', severity: 'clearance', appliesTo: (p) => p.category === 'adult_woman' },
  { id: 'doctor_supervised', text: 'Has a doctor ever said you should only do medically supervised physical activity?', severity: 'clearance' },
  { id: 'exercise_symptoms', text: 'Do you experience unusual shortness of breath, palpitations, or leg pain when walking?', severity: 'clearance' },
];

export type SafetyStatus = 'cleared' | 'caution' | 'clearance_required';

export interface SafetyGate {
  status: SafetyStatus;
  reasons: string[];
  /** Whether exertion-based physical tests (strength, cardio, power) are allowed. */
  allowExertionTests: boolean;
  /** Whether jump/landing/sprint tests are allowed. */
  allowHighImpact: boolean;
  requiresSupervision: boolean;
}

export function evaluateSafety(
  profile: Profile,
  answers: Record<string, boolean | undefined>,
  opts: { clearanceConfirmed?: boolean; painAreas?: string[]; restingHr?: number; systolic?: number; diastolic?: number } = {},
): SafetyGate {
  const reasons: string[] = [];
  let clearance = false;
  let caution = false;
  for (const q of READINESS_QUESTIONS) {
    if (q.appliesTo && !q.appliesTo(profile)) continue;
    if (answers[q.id]) {
      reasons.push(q.text);
      if (q.severity === 'clearance') clearance = true; else caution = true;
    }
  }
  if (opts.systolic && opts.diastolic && (opts.systolic >= 160 || opts.diastolic >= 100)) {
    clearance = true; reasons.push(`Blood pressure ${opts.systolic}/${opts.diastolic} mmHg is above the threshold for unsupervised exercise testing.`);
  }
  if (opts.restingHr && opts.restingHr > 100) { caution = true; reasons.push(`Resting heart rate ${opts.restingHr} bpm is elevated.`); }
  if (opts.painAreas?.length) { caution = true; reasons.push(`Reported pain: ${opts.painAreas.join(', ')}.`); }

  const age = ageFromDob(profile.dateOfBirth);
  const youth = age < 18;
  const status: SafetyStatus = clearance && !opts.clearanceConfirmed ? 'clearance_required' : clearance || caution ? 'caution' : 'cleared';
  return {
    status,
    reasons,
    allowExertionTests: status !== 'clearance_required',
    allowHighImpact: status === 'cleared' && !opts.painAreas?.some((a) => ['knee', 'ankle', 'hip', 'low_back'].includes(a)),
    requiresSupervision: youth,
  };
}

/** Youth guardrails: never apply adult weight-loss programming to minors. */
export function youthGuard(profile: Profile): { allowed: boolean; reason?: string } {
  if (ageFromDob(profile.dateOfBirth) >= 18) return { allowed: true };
  if (!profile.guardianConsent) return { allowed: false, reason: 'Guardian consent is required before a youth account can start assessments or training.' };
  return { allowed: true };
}
