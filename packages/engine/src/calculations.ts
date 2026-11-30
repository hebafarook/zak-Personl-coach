export type ValueSource = 'measured' | 'calculated' | 'estimated' | 'self_reported';

export interface DerivedValue {
  key: string;
  value: number;
  unit: string;
  source: ValueSource;
  method: string;
  note?: string;
}

export const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export function bmi(weightKg: number, heightCm: number): DerivedValue {
  const m = heightCm / 100;
  return {
    key: 'bmi', value: round(weightKg / (m * m)), unit: 'kg/m²', source: 'calculated', method: 'weight / height²',
    note: 'BMI does not distinguish muscle from fat and is not a diagnostic measure.',
  };
}

export function waistToHip(waistCm: number, hipCm: number): DerivedValue {
  return { key: 'waist_to_hip', value: round(waistCm / hipCm, 2), unit: 'ratio', source: 'calculated', method: 'waist / hip circumference' };
}

/** U.S. Navy circumference method. Returns null if required inputs are missing. */
export function navyBodyFat(input: {
  sex: 'female' | 'male'; heightCm: number; neckCm?: number; waistCm?: number; hipCm?: number;
}): DerivedValue | null {
  const { sex, heightCm, neckCm, waistCm, hipCm } = input;
  if (!neckCm || !waistCm) return null;
  let bf: number;
  if (sex === 'male') {
    if (waistCm <= neckCm) return null;
    bf = 495 / (1.0324 - 0.19077 * Math.log10(waistCm - neckCm) + 0.15456 * Math.log10(heightCm)) - 450;
  } else {
    if (!hipCm || waistCm + hipCm <= neckCm) return null;
    bf = 495 / (1.29579 - 0.35004 * Math.log10(waistCm + hipCm - neckCm) + 0.221 * Math.log10(heightCm)) - 450;
  }
  return {
    key: 'body_fat_pct', value: round(bf), unit: '%', source: 'estimated', method: 'U.S. Navy circumference equation',
    note: 'Circumference-based estimate; typical error is several percentage points.',
  };
}

export function leanMass(weightKg: number, bodyFatPct: number): DerivedValue {
  return { key: 'lean_mass', value: round(weightKg * (1 - bodyFatPct / 100)), unit: 'kg', source: 'estimated', method: 'weight × (1 − body fat %)' };
}

/** Rockport 1-mile walk (Kline et al., 1987). Valid only for a brisk walk of exactly 1 mile with HR measured at finish. */
export function rockportVo2(input: {
  weightKg: number; age: number; sex: 'female' | 'male'; timeMinutes: number; finishHr: number; distanceMiles: number;
}): DerivedValue | null {
  const { weightKg, age, sex, timeMinutes, finishHr, distanceMiles } = input;
  if (Math.abs(distanceMiles - 1) > 0.02 || age < 18 || timeMinutes <= 0 || finishHr <= 0) return null;
  const lb = weightKg * 2.20462;
  const v = 132.853 - 0.0769 * lb - 0.3877 * age + 6.315 * (sex === 'male' ? 1 : 0) - 3.2649 * timeMinutes - 0.1565 * finishHr;
  return { key: 'vo2max', value: round(v), unit: 'ml/kg/min', source: 'estimated', method: 'Rockport 1-mile walk test' };
}

/** Mifflin–St Jeor resting energy expenditure (adults only). */
export function mifflinStJeor(input: { weightKg: number; heightCm: number; age: number; sex: 'female' | 'male' }): DerivedValue | null {
  if (input.age < 18) return null;
  const base = 10 * input.weightKg + 6.25 * input.heightCm - 5 * input.age + (input.sex === 'male' ? 5 : -161);
  return { key: 'ree', value: Math.round(base), unit: 'kcal/day', source: 'estimated', method: 'Mifflin–St Jeor' };
}

export function estimatedMaxHr(age: number): DerivedValue {
  return { key: 'hr_max', value: Math.round(208 - 0.7 * age), unit: 'bpm', source: 'estimated', method: 'Tanaka (208 − 0.7 × age)' };
}

/** Percent difference between left and right; flags >= 10% as a notable asymmetry. */
export function asymmetry(left: number, right: number): { pct: number; notable: boolean; weaker: 'left' | 'right' | 'equal' } {
  const max = Math.max(left, right);
  if (max === 0) return { pct: 0, notable: false, weaker: 'equal' };
  const pct = round((Math.abs(left - right) / max) * 100);
  return { pct, notable: pct >= 10, weaker: left === right ? 'equal' : left < right ? 'left' : 'right' };
}

/** Epley estimated 1RM from submaximal set (reps <= 10 only). */
export function epley1RM(weight: number, reps: number): number | null {
  if (reps < 1 || reps > 10 || weight <= 0) return null;
  return round(weight * (1 + reps / 30));
}
