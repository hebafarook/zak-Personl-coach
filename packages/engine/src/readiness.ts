import type { PainArea } from './exercises';

export interface CheckIn {
  sleepHours: number;
  energy: number; // 1-10
  soreness: number; // 0-10
  pain: { present: boolean; areas?: PainArea[]; severity?: number }; // severity 0-10
  stress: number; // 1-10
  feelsReady: boolean;
}

export type ReadinessDecision = 'normal' | 'modified' | 'reduced_intensity' | 'mobility' | 'active_recovery' | 'rest' | 'professional_evaluation';

export interface ReadinessResult {
  score: number; // 0-100, explainable
  decision: ReadinessDecision;
  intensityMultiplier: number; // applied to load/volume
  reasons: string[];
  avoidAreas: PainArea[];
}

export function evaluateReadiness(c: CheckIn): ReadinessResult {
  const reasons: string[] = [];
  const avoidAreas = c.pain.present ? (c.pain.areas ?? []) : [];
  const sev = c.pain.present ? (c.pain.severity ?? 5) : 0;

  if (c.pain.present && sev >= 7) {
    return { score: 0, decision: 'professional_evaluation', intensityMultiplier: 0, avoidAreas,
      reasons: [`Pain rated ${sev}/10. Please don't train through this — get it checked by a qualified health professional.`] };
  }

  const sleep = Math.max(0, Math.min(1, (c.sleepHours - 4) / 4)); // 4h→0, 8h→1
  const energy = (c.energy - 1) / 9;
  const soreness = 1 - c.soreness / 10;
  const stress = 1 - (c.stress - 1) / 9;
  const score = Math.round((sleep * 0.3 + energy * 0.3 + soreness * 0.2 + stress * 0.2) * 100);

  if (c.sleepHours < 6) reasons.push(`Only ${c.sleepHours} h of sleep.`);
  if (c.energy <= 4) reasons.push(`Low energy (${c.energy}/10).`);
  if (c.soreness >= 7) reasons.push(`High soreness (${c.soreness}/10).`);
  if (c.stress >= 8) reasons.push(`High stress (${c.stress}/10).`);
  if (c.pain.present) reasons.push(`Pain reported${avoidAreas.length ? ` (${avoidAreas.join(', ')})` : ''} at ${sev}/10 — exercises loading that area will be swapped.`);
  if (!c.feelsReady) reasons.push('You said you are not feeling ready.');

  let decision: ReadinessDecision;
  let mult: number;
  if (score >= 70 && !c.pain.present && c.feelsReady) { decision = 'normal'; mult = 1; reasons.unshift('Readiness is good — train as planned.'); }
  else if (score >= 55) { decision = c.pain.present ? 'modified' : 'reduced_intensity'; mult = c.pain.present ? 0.9 : 0.85; }
  else if (score >= 40) { decision = 'modified'; mult = 0.75; }
  else if (score >= 25) { decision = 'mobility'; mult = 0.5; }
  else if (score >= 15) { decision = 'active_recovery'; mult = 0.3; }
  else { decision = 'rest'; mult = 0; }
  if (!c.feelsReady && decision === 'normal') { decision = 'reduced_intensity'; mult = 0.85; }
  return { score, decision, intensityMultiplier: mult, reasons, avoidAreas };
}
