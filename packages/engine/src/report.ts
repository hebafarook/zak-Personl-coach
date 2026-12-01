import { COMPENSATION_GUIDE, ITEM_BY_ID, type AssessmentResult, type Context, type Interpretation } from './assessment';
import { asymmetry, bmi, estimatedMaxHr, leanMass, navyBodyFat, rockportVo2, waistToHip, type DerivedValue } from './calculations';
import type { PainArea } from './exercises';
import type { MuscleGroup, OptPhase, ProgramType } from './types';

export type Domain = 'movement' | 'mobility' | 'balance' | 'stability' | 'strength' | 'endurance' | 'cardio' | 'recovery';

const DOMAIN_ITEMS: Record<Domain, string[]> = {
  movement: ['E_overhead_squat', 'E_single_leg_squat', 'E_sit_to_stand', 'E_push_pull', 'E_hip_hinge', 'E_landing', 'D_posture'],
  mobility: ['F_ankle_dorsiflexion', 'F_hip_flexor', 'F_hamstring', 'F_hip_internal_rotation', 'F_hip_external_rotation', 'F_thoracic_rotation', 'F_shoulder_flexion', 'F_shoulder_reach'],
  balance: ['G_single_leg_balance', 'G_tandem_stance'],
  stability: ['G_dead_bug', 'G_bird_dog'],
  strength: ['H_submax_strength', 'H_chair_stand', 'H_grip', 'J_jumps'],
  endurance: ['H_pushup', 'H_plank', 'H_side_plank', 'H_squat_endurance'],
  cardio: ['A_resting_hr', 'I_rockport', 'I_six_min_walk', 'I_step_test', 'I_talk_test', 'J_endurance'],
  recovery: ['A_sleep', 'A_stress', 'A_energy'],
};

export interface ReportLine {
  itemId: string;
  label: string;
  summary: string;
  level?: Interpretation['level'];
  source: 'observed' | 'estimated' | 'self_reported' | 'calculated';
  recordedAt: string;
}

export interface DomainReport {
  domain: Domain;
  status: 'assessed' | 'partial' | 'not_assessed';
  lines: ReportLine[];
  level: Interpretation['level'] | null;
}

export interface Limitations {
  painAreas: PainArea[];
  compensations: string[];
  posture: string[];
  limitedAnkle: boolean;
  limitedHipFlexor: boolean;
  limitedShoulderFlexion: boolean;
  poorCoreControl: boolean;
  poorBalance: boolean;
  poorLanding: boolean;
  canDoHighImpact: boolean;
  clearanceRequired: boolean;
}

export interface BodyMapRegion { region: MuscleGroup | string; severity: 'attention' | 'monitor'; reasons: string[] }

export interface AssessmentReport {
  generatedAt: string;
  domains: DomainReport[];
  derived: DerivedValue[];
  asymmetries: { test: string; pct: number; unit: '%' | 'cm'; weaker: string }[];
  compensationInsights: { compensation: string; possiblyTight: string[]; possiblyWeak: string[]; followUp: string[]; note: string }[];
  selfReported: { label: string; value: string }[];
  bodyMap: BodyMapRegion[];
  limitations: Limitations;
  fitnessLevel: { level: 'beginner' | 'intermediate' | 'advanced' | null; reason: string };
  recommendedProgram: ProgramType;
  startingPhase: OptPhase;
  phaseReasons: string[];
  modifications: string[];
  improvementAreas: string[];
  missing: string[];
  safety: Context['safety'];
}

const LEVEL_SCORE = { needs_work: 1, fair: 2, good: 3, excellent: 4 } as const;
const scoreToLevel = (s: number): Interpretation['level'] => (s < 1.75 ? 'needs_work' : s < 2.5 ? 'fair' : s < 3.5 ? 'good' : 'excellent');

export function buildReport(ctx: Context, results: Record<string, AssessmentResult>, now = new Date()): AssessmentReport {
  const answered = (id: string) => (results[id]?.status === 'answered' ? results[id] : undefined);
  const v = (id: string) => answered(id)?.values ?? {};

  // ---- domains ----
  const domains: DomainReport[] = (Object.keys(DOMAIN_ITEMS) as Domain[]).map((domain) => {
    const lines: ReportLine[] = [];
    for (const id of DOMAIN_ITEMS[domain]) {
      const r = answered(id); const item = ITEM_BY_ID[id];
      if (!r || !item) continue;
      const interp = r.interpretation ?? (item.interpret ? item.interpret(r.values, ctx) : null);
      lines.push({
        itemId: id, label: item.prompt, recordedAt: r.recordedAt,
        summary: interp?.summary ?? summarizeValues(r.values), level: interp?.level,
        source: item.kind === 'question' ? 'self_reported' : interp?.source ?? 'observed',
      });
    }
    const applicable = DOMAIN_ITEMS[domain].filter((id) => results[id]);
    const scored = lines.filter((l) => l.level).map((l) => LEVEL_SCORE[l.level!]);
    return {
      domain, lines,
      status: lines.length === 0 ? 'not_assessed' : lines.length < Math.max(1, applicable.length) ? 'partial' : 'assessed',
      level: scored.length ? scoreToLevel(scored.reduce((a, b) => a + b, 0) / scored.length) : null,
    };
  });

  // ---- derived values ----
  const derived: DerivedValue[] = [];
  const weight = Number(v('C_weight').kg) || ctx.profile.weightKg;
  const circ = v('C_circumferences');
  if (ctx.age >= 18) derived.push(bmi(weight, ctx.profile.heightCm));
  if (circ.waist && circ.hips) derived.push(waistToHip(Number(circ.waist), Number(circ.hips)));
  const sex = ctx.profile.sex ?? (ctx.profile.category === 'adult_woman' ? 'female' : 'male');
  const measuredBf = Number(v('C_body_fat_measured').pct);
  if (measuredBf) {
    derived.push({ key: 'body_fat_pct', value: measuredBf, unit: '%', source: 'measured', method: String(v('C_body_fat_measured').method ?? 'user-provided measurement') });
    derived.push(leanMass(weight, measuredBf));
  } else if (ctx.age >= 18) {
    const bf = navyBodyFat({ sex, heightCm: ctx.profile.heightCm, neckCm: Number(circ.neck) || undefined, waistCm: Number(circ.waist) || undefined, hipCm: Number(circ.hips) || undefined });
    if (bf) { derived.push(bf); derived.push(leanMass(weight, bf.value)); }
  }
  const rp = v('I_rockport');
  if (rp.time_min) {
    const vo2 = rockportVo2({ weightKg: weight, age: ctx.age, sex, timeMinutes: Number(rp.time_min), finishHr: Number(rp.finish_hr), distanceMiles: Number(rp.distance_miles) });
    if (vo2) derived.push(vo2);
  }
  derived.push(estimatedMaxHr(ctx.age));

  // ---- asymmetries ----
  const asymmetries: AssessmentReport['asymmetries'] = [];
  for (const [id, r] of Object.entries(results)) {
    if (r.status !== 'answered') continue;
    const item = ITEM_BY_ID[id]; if (!item) continue;
    for (const f of item.fields.filter((f) => f.sided && f.type === 'number')) {
      const l = Number(r.values[`${f.key}_left`]), rt = Number(r.values[`${f.key}_right`]);
      if (!l || !rt) continue;
      const lowerIsBetter = id === 'F_shoulder_reach';
      if (lowerIsBetter) {
        const diff = Math.abs(l - rt);
        if (diff >= 5) asymmetries.push({ test: item.prompt, pct: diff, unit: 'cm', weaker: l > rt ? 'left' : 'right' });
      } else {
        const a = asymmetry(l, rt);
        if (a.notable) asymmetries.push({ test: item.prompt, pct: a.pct, unit: '%', weaker: a.weaker });
      }
    }
  }

  // ---- limitations ----
  const painAreas = ((v('A_pain').value as string[]) ?? []).filter((p) => p !== 'none') as PainArea[];
  const ohsa = v('E_overhead_squat');
  const compensations = [...new Set([...((ohsa.front as string[]) ?? []), ...((ohsa.side as string[]) ?? [])])].filter((c) => c !== 'none');
  const posture = ((v('D_posture').observations as string[]) ?? []).filter((o) => o !== 'none');
  const ankle = v('F_ankle_dorsiflexion');
  const hipFlex = v('F_hip_flexor');
  const shoulder = v('F_shoulder_flexion');
  const slb = v('G_single_leg_balance');
  const landing = v('E_landing');
  const limitations: Limitations = {
    painAreas, compensations, posture,
    limitedAnkle: Math.min(Number(ankle.cm_left) || 99, Number(ankle.cm_right) || 99) < 8 || compensations.includes('heel_lift') || compensations.includes('feet_turn_out'),
    limitedHipFlexor: [hipFlex.left, hipFlex.right].some((x) => x === 'raised' || x === 'knee_straight') || compensations.includes('low_back_arch'),
    limitedShoulderFlexion: [shoulder.left, shoulder.right].some((x) => x === 'short' || x === 'arch') || compensations.includes('arms_fall'),
    poorCoreControl: ['some_lift', 'unable'].includes(String(v('G_dead_bug').quality)) || ['wobble', 'unable'].includes(String(v('G_bird_dog').quality)),
    poorBalance: (slb.seconds_left !== undefined && Math.min(Number(slb.seconds_left), Number(slb.seconds_right)) < 15),
    poorLanding: [...((landing.left as string[]) ?? []), ...((landing.right as string[]) ?? [])].some((x) => x !== 'none'),
    canDoHighImpact: ctx.safety.allowHighImpact,
    clearanceRequired: ctx.safety.status === 'clearance_required',
  };
  if (limitations.poorLanding) limitations.canDoHighImpact = false;

  // ---- compensation insights ----
  const compensationInsights = compensations.filter((c) => COMPENSATION_GUIDE[c]).map((c) => ({
    compensation: c, ...COMPENSATION_GUIDE[c],
    note: 'Possible contributors based on movement observation only. Confirm with the follow-up tests before drawing conclusions.',
  }));

  // ---- self-reported ----
  const selfReported: AssessmentReport['selfReported'] = [];
  for (const [id, r] of Object.entries(results)) {
    const item = ITEM_BY_ID[id];
    if (!item || item.kind !== 'question' || r.status !== 'answered' || id.startsWith('A_par_')) continue;
    selfReported.push({ label: item.prompt, value: summarizeValues(r.values) });
  }

  // ---- body map ----
  const regions = new Map<string, BodyMapRegion>();
  const mark = (region: string, severity: BodyMapRegion['severity'], reason: string) => {
    const cur = regions.get(region) ?? { region, severity, reasons: [] };
    if (severity === 'attention') cur.severity = 'attention';
    cur.reasons.push(reason); regions.set(region, cur);
  };
  for (const p of painAreas) mark(p, 'attention', 'Reported pain');
  for (const c of compensations) if (COMPENSATION_GUIDE[c]) mark(COMPENSATION_GUIDE[c].region, 'monitor', `Overhead squat: ${c.replace(/_/g, ' ')}`);
  if (limitations.limitedAnkle) mark('calves', 'monitor', 'Limited ankle mobility');
  if (limitations.limitedHipFlexor) mark('hip_flexors', 'monitor', 'Hip flexor tightness');
  if (limitations.limitedShoulderFlexion) mark('shoulders', 'monitor', 'Limited overhead reach');
  if (limitations.poorCoreControl) mark('core', 'monitor', 'Core control');
  for (const p of posture) mark(p.includes('head') ? 'neck' : p.includes('shoulder') ? 'upper_back' : p.includes('tilt') || p.includes('hip') ? 'hips' : p.includes('knee') ? 'knees' : 'feet', 'monitor', `Posture: ${p.replace(/_/g, ' ')}`);
  for (const a of asymmetries) mark(a.test.toLowerCase().includes('shoulder') ? 'shoulders' : 'hips', 'monitor', `Asymmetry ${a.pct}% (${a.weaker} side) in ${a.test}`);

  // ---- missing / fitness level ----
  const missing = domains.filter((d) => d.status === 'not_assessed').map((d) => d.domain);
  const core: Domain[] = ['movement', 'endurance', 'cardio'];
  const coreMissing = core.filter((d) => missing.includes(d));
  let fitnessLevel: AssessmentReport['fitnessLevel'];
  if (coreMissing.length) {
    fitnessLevel = { level: null, reason: `Not calculated — ${coreMissing.join(', ')} not yet assessed. We won't show an overall score with important tests missing.` };
  } else {
    const scored = domains.filter((d) => d.level && d.domain !== 'recovery').map((d) => LEVEL_SCORE[d.level!]);
    const avg = scored.reduce((a, b) => a + b, 0) / scored.length;
    fitnessLevel = { level: avg < 2 ? 'beginner' : avg < 3.2 ? 'intermediate' : 'advanced', reason: `Average of ${scored.length} assessed domains.` };
  }

  // ---- starting phase ----
  const { phase, reasons } = chooseStartingPhase(ctx, limitations, fitnessLevel.level);

  const modifications: string[] = [];
  if (painAreas.includes('knee')) modifications.push('Knee: limit deep knee flexion and jumping; use box squats, leg press partial range, and bikes.');
  if (painAreas.includes('low_back')) modifications.push('Lower back: avoid loaded spinal flexion and heavy hinges; emphasise core stability and glute bridges.');
  if (painAreas.includes('shoulder') || limitations.limitedShoulderFlexion) modifications.push('Shoulder: avoid overhead pressing until overhead reach improves; use landmine or machine presses in a pain-free range.');
  if (painAreas.includes('wrist')) modifications.push('Wrist: use fists or push-up handles, or machine alternatives.');
  if (!limitations.canDoHighImpact) modifications.push('No jumping or sprint work until landing control and pain-free status are confirmed.');
  if (limitations.clearanceRequired) modifications.push('Medical clearance required: only low-intensity mobility and walking until clearance is confirmed.');

  const improvementAreas = [
    ...compensationInsights.map((c) => `Movement: ${c.compensation.replace(/_/g, ' ')}`),
    ...(limitations.limitedAnkle ? ['Ankle mobility'] : []),
    ...(limitations.limitedHipFlexor ? ['Hip flexor length'] : []),
    ...(limitations.poorCoreControl ? ['Core control'] : []),
    ...(limitations.poorBalance ? ['Single-leg balance'] : []),
    ...domains.filter((d) => d.level === 'needs_work').map((d) => `${d.domain[0].toUpperCase()}${d.domain.slice(1)}`),
  ];

  return {
    generatedAt: now.toISOString(), domains, derived, asymmetries, compensationInsights, selfReported,
    bodyMap: [...regions.values()], limitations, fitnessLevel,
    recommendedProgram: recommendProgram(ctx, limitations), startingPhase: phase, phaseReasons: reasons,
    modifications, improvementAreas: [...new Set(improvementAreas)], missing, safety: ctx.safety,
  };
}

function summarizeValues(values: Record<string, unknown>): string {
  return Object.entries(values)
    .filter(([, x]) => x !== undefined && x !== '' && !(Array.isArray(x) && !x.length))
    .map(([k, x]) => `${k === 'value' ? '' : `${k.replace(/_/g, ' ')}: `}${Array.isArray(x) ? x.join(', ').replace(/_/g, ' ') : String(x)}`)
    .join('; ');
}

export function chooseStartingPhase(ctx: Context, lim: Limitations, level: 'beginner' | 'intermediate' | 'advanced' | null): { phase: OptPhase; reasons: string[] } {
  const reasons: string[] = [];
  const exp = ctx.profile.experience;
  if (lim.clearanceRequired) return { phase: 1, reasons: ['Medical clearance is pending, so we start with Stabilization Endurance at low intensity.'] };
  if (ctx.age < 18) reasons.push('Youth athletes start with stabilization and technique before heavier loading.');
  if (lim.compensations.length >= 2) reasons.push(`${lim.compensations.length} movement compensations observed — Phase 1 builds control first.`);
  if (lim.painAreas.length) reasons.push('Current pain reported — Phase 1 keeps loads light and controlled.');
  if (lim.poorCoreControl) reasons.push('Core control needs work before heavier loading.');
  if (lim.poorBalance) reasons.push('Single-leg balance needs work.');
  if (exp === 'none' || exp === 'beginner') reasons.push('New to structured training — everyone starts with stabilization endurance.');
  if (reasons.length || ctx.age < 18 || ctx.program === 'corrective' || ctx.program === 'mobility') {
    if (ctx.program === 'corrective' || ctx.program === 'mobility') reasons.push('Corrective/mobility programs are built around Phase 1.');
    return { phase: 1, reasons };
  }
  const goal = ctx.goals?.primary;
  if (exp === 'advanced' && level !== 'beginner' && (goal === 'strength' || ctx.program === 'strength_conditioning')) {
    return { phase: 4, reasons: ['Advanced lifter with good movement quality and a strength goal.'] };
  }
  if (exp === 'advanced' && ctx.program === 'sports_performance' && lim.canDoHighImpact) {
    return { phase: 5, reasons: ['Advanced athlete with good landing control and a performance goal.'] };
  }
  if ((exp === 'intermediate' || exp === 'advanced') && (goal === 'muscle_gain' || ['men_muscle', 'women_sculpt'].includes(ctx.program))) {
    return { phase: 3, reasons: ['Experienced, good movement quality, and a muscle development goal.'] };
  }
  return { phase: 2, reasons: ['Good movement quality and training experience — Strength Endurance is the right start.'] };
}

function recommendProgram(ctx: Context, lim: Limitations): ProgramType {
  if (lim.clearanceRequired) return 'mobility';
  if (lim.compensations.length >= 4 || lim.painAreas.length >= 2) return 'corrective';
  return ctx.program;
}
