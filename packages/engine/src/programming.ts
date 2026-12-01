import type { AssessmentReport, Limitations } from './report';
import { EXERCISES, getExercise, hasEquipment, type Exercise, type ExerciseCategory, type MovementPattern, type PainArea } from './exercises';
import { epley1RM, round } from './calculations';
import { ageFromDob, type Equipment, type Goals, type MuscleGroup, type OptPhase, type Profile, type ProgramType } from './types';

export const PHASE_NAMES: Record<OptPhase, string> = {
  1: 'Stabilization Endurance', 2: 'Strength Endurance', 3: 'Muscular Development', 4: 'Maximal Strength', 5: 'Power',
};

interface PhaseParams { sets: [number, number]; reps: [number, number]; tempo: string; restSec: number; intensity: string; pctMin: number; pctMax: number }

/** NASM OPT acute variables (resistance training). */
export const PHASE_PARAMS: Record<OptPhase, PhaseParams> = {
  1: { sets: [1, 3], reps: [12, 20], tempo: '4/2/1', restSec: 60, intensity: '50–70% 1RM', pctMin: 0.5, pctMax: 0.7 },
  2: { sets: [2, 4], reps: [8, 12], tempo: '2/0/2', restSec: 60, intensity: '70–80% 1RM', pctMin: 0.7, pctMax: 0.8 },
  3: { sets: [3, 5], reps: [6, 12], tempo: '2/0/2', restSec: 60, intensity: '75–85% 1RM', pctMin: 0.75, pctMax: 0.85 },
  4: { sets: [4, 6], reps: [1, 5], tempo: 'explosive / controlled', restSec: 180, intensity: '85–100% 1RM', pctMin: 0.85, pctMax: 0.95 },
  5: { sets: [3, 5], reps: [1, 5], tempo: 'explosive', restSec: 120, intensity: '85–100% 1RM superset with 30–45% power', pctMin: 0.85, pctMax: 0.95 },
};

export type SectionKey = 'warmup' | 'foam_roll' | 'mobility' | 'flexibility' | 'activation' | 'core' | 'balance' | 'plyometric' | 'speed_agility' | 'resistance' | 'cardio' | 'cooldown';

export const SECTION_TITLES: Record<SectionKey, string> = {
  warmup: 'Warm-up', foam_roll: 'Foam rolling (inhibit)', mobility: 'Mobility', flexibility: 'Flexibility (lengthen)', activation: 'Activation',
  core: 'Core', balance: 'Balance', plyometric: 'Reactive / plyometric', speed_agility: 'Speed & agility', resistance: 'Resistance training',
  cardio: 'Cardiovascular conditioning', cooldown: 'Cool-down & recovery',
};

export interface Prescription {
  exerciseId: string;
  sets: number;
  reps: number; // target reps (or seconds when `timed`)
  repRange: [number, number];
  timed: boolean;
  tempo: string;
  restSec: number;
  intensity: string;
  loadKg: number | null;
  loadGuidance: string;
  supersetWith?: string;
  notes?: string;
}

export interface WorkoutSection { key: SectionKey; title: string; items: Prescription[] }

export interface WorkoutTemplate {
  key: string;
  title: string;
  focus: string;
  muscleGroups: MuscleGroup[];
  estimatedMinutes: number;
  sections: WorkoutSection[];
}

export type DayType = 'workout' | 'active_recovery' | 'rest' | 'reassessment';

export interface ScheduleDay {
  day: number; // 1-based
  date: string; // YYYY-MM-DD
  type: DayType;
  templateKey?: string;
  milestone?: string;
  photoDay?: boolean;
}

export interface Program {
  programType: ProgramType;
  phase: OptPhase;
  phaseName: string;
  startDate: string;
  lengthDays: number;
  templates: WorkoutTemplate[];
  schedule: ScheduleDay[];
  rationale: string[];
  correctiveFocus: string[];
  avoidAreas: PainArea[];
  clearanceRequired?: boolean;
}

export interface ProgramInput {
  profile: Profile;
  goals: Goals;
  programType: ProgramType;
  report: AssessmentReport;
  benchmarks?: Record<string, { kg: number; reps: number }>; // exerciseId -> submax set
  startDate: string; // YYYY-MM-DD
  phaseOverride?: OptPhase;
}

// ---------- corrective mapping (Inhibit → Lengthen → Activate → Integrate) ----------
export const CORRECTIVE_MAP: Record<string, { inhibit: string[]; lengthen: string[]; activate: string[]; integrate: string[] }> = {
  feet_turn_out: { inhibit: ['roll_calves'], lengthen: ['stretch_calf_wall'], activate: ['act_tib_raise'], integrate: ['res_sit_to_stand'] },
  foot_pronation: { inhibit: ['roll_calves'], lengthen: ['stretch_calf_wall'], activate: ['act_tib_raise', 'act_band_clamshell'], integrate: ['bal_single_leg_reach'] },
  heel_lift: { inhibit: ['roll_calves'], lengthen: ['stretch_calf_wall', 'mob_ankle_knee_wall'], activate: ['act_tib_raise'], integrate: ['res_sit_to_stand'] },
  knees_in: { inhibit: ['roll_adductors', 'roll_it_band_tfl'], lengthen: ['stretch_adductor_standing'], activate: ['act_band_clamshell', 'act_band_lateral_walk'], integrate: ['res_bodyweight_squat'] },
  knees_out: { inhibit: ['roll_it_band_tfl'], lengthen: ['stretch_hamstring_supine'], activate: ['res_copenhagen_short'], integrate: ['res_bodyweight_squat'] },
  forward_lean: { inhibit: ['roll_calves'], lengthen: ['stretch_calf_wall', 'stretch_hip_flexor_kneeling'], activate: ['act_glute_bridge', 'core_dead_bug'], integrate: ['res_bodyweight_squat'] },
  low_back_arch: { inhibit: ['roll_lats'], lengthen: ['stretch_hip_flexor_kneeling', 'stretch_lat_ball'], activate: ['act_glute_bridge', 'core_dead_bug'], integrate: ['res_bodyweight_squat'] },
  arms_fall: { inhibit: ['roll_lats', 'roll_thoracic'], lengthen: ['stretch_lat_ball', 'stretch_pec_doorway'], activate: ['act_ball_wall_squat_cobra', 'act_band_pull_apart'], integrate: ['res_seated_cable_row'] },
  asym_shift: { inhibit: ['roll_adductors', 'roll_it_band_tfl'], lengthen: ['stretch_adductor_standing'], activate: ['act_band_clamshell'], integrate: ['res_split_squat_supported'] },
  forward_head: { inhibit: ['roll_thoracic'], lengthen: ['stretch_upper_trap'], activate: ['act_chin_tuck'], integrate: ['res_face_pull'] },
  rounded_shoulders: { inhibit: ['roll_thoracic', 'roll_lats'], lengthen: ['stretch_pec_doorway'], activate: ['act_band_pull_apart', 'act_ball_wall_squat_cobra'], integrate: ['res_seated_cable_row'] },
  anterior_tilt: { inhibit: [], lengthen: ['stretch_hip_flexor_kneeling'], activate: ['act_glute_bridge', 'core_dead_bug'], integrate: ['res_bodyweight_squat'] },
  knee_valgus: { inhibit: ['roll_adductors'], lengthen: ['stretch_adductor_standing'], activate: ['act_band_clamshell'], integrate: ['res_bodyweight_squat'] },
};

// ---------- day templates ----------
type DayKind = 'full_a' | 'full_b' | 'full_c' | 'upper' | 'lower' | 'glutes_legs' | 'speed' | 'mobility' | 'conditioning';

const DAY_PATTERNS: Record<DayKind, { title: string; focus: string; patterns: MovementPattern[]; extra?: MuscleGroup[] }> = {
  full_a: { title: 'Full Body A', focus: 'Squat, push, pull, core', patterns: ['squat', 'push_horizontal', 'pull_horizontal', 'hinge'] },
  full_b: { title: 'Full Body B', focus: 'Hinge, lunge, vertical push/pull', patterns: ['hinge', 'lunge', 'pull_vertical', 'push_vertical'] },
  full_c: { title: 'Full Body C', focus: 'Single-leg, push, pull, carry', patterns: ['lunge', 'squat', 'push_horizontal', 'pull_vertical'] },
  upper: { title: 'Upper Body', focus: 'Chest, back, shoulders, arms', patterns: ['push_horizontal', 'pull_horizontal', 'push_vertical', 'pull_vertical'], extra: ['shoulders', 'biceps', 'triceps'] },
  lower: { title: 'Lower Body', focus: 'Quads, hamstrings, glutes', patterns: ['squat', 'hinge', 'lunge'], extra: ['calves', 'hamstrings'] },
  glutes_legs: { title: 'Glutes & Legs', focus: 'Glutes, inner/outer thigh, legs', patterns: ['hinge', 'lunge', 'squat'], extra: ['glutes', 'abductors', 'adductors'] },
  speed: { title: 'Speed, Agility & Power', focus: 'Acceleration, deceleration, change of direction', patterns: ['squat', 'hinge', 'lunge'] },
  mobility: { title: 'Mobility & Corrective', focus: 'Mobility, stability, posture', patterns: [] },
  conditioning: { title: 'Conditioning & Core', focus: 'Cardio and core endurance', patterns: [] },
};

function weeklyLayout(days: number, program: ProgramType, youth: boolean): DayKind[] {
  const d = Math.max(2, Math.min(6, days));
  if (program === 'corrective' || program === 'mobility') return Array.from({ length: d }, (_, i) => (i % 2 ? 'full_a' : 'mobility'));
  if (program === 'sports_performance' || program === 'youth_soccer') {
    const base: DayKind[] = ['speed', 'full_a', 'speed', 'full_b', 'mobility', 'full_c'];
    return youth ? base.slice(0, Math.min(d, 4)) : base.slice(0, d);
  }
  const lowerBias = program === 'women_sculpt' || program === 'transformation_40';
  if (d === 2) return ['full_a', 'full_b'];
  if (d === 3) return lowerBias ? ['full_a', 'glutes_legs', 'full_b'] : ['full_a', 'full_b', 'full_c'];
  if (d === 4) return lowerBias ? ['glutes_legs', 'upper', 'lower', 'conditioning'] : ['upper', 'lower', 'upper', 'lower'];
  if (d === 5) return lowerBias ? ['glutes_legs', 'upper', 'conditioning', 'lower', 'full_a'] : ['upper', 'lower', 'conditioning', 'upper', 'lower'];
  return lowerBias ? ['glutes_legs', 'upper', 'conditioning', 'lower', 'upper', 'mobility'] : ['upper', 'lower', 'conditioning', 'upper', 'lower', 'mobility'];
}

/** Which weekdays (0=Mon) to train for a given count; spreads sessions to allow recovery. */
export function trainingWeekdays(days: number): number[] {
  const map: Record<number, number[]> = { 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] };
  return map[Math.max(2, Math.min(6, days))];
}

// ---------- helpers ----------
interface Selector {
  equipment: Equipment[];
  phase: OptPhase;
  avoid: Set<PainArea>;
  maxDifficulty: number;
  used: Set<string>;
  focus: MuscleGroup[];
  allowImpact: boolean;
}

function pick(sel: Selector, filter: (e: Exercise) => boolean, preferFocus = true): Exercise | null {
  const ok = EXERCISES.filter((e) => filter(e) && hasEquipment(e, sel.equipment) && e.phases.includes(sel.phase) &&
    e.difficulty <= sel.maxDifficulty && !e.stresses.some((s) => sel.avoid.has(s)) && !sel.used.has(e.id) &&
    (sel.allowImpact || (e.category !== 'plyometric' && e.category !== 'speed_agility')));
  if (!ok.length) return null;
  const scored = ok.map((e) => ({
    e,
    s: (preferFocus ? e.primary.filter((m) => sel.focus.includes(m)).length * 3 : 0) +
      (sel.phase >= 3 ? e.difficulty : 3 - e.difficulty) +
      (e.equipment.includes('machines') || e.equipment.includes('cable') ? (sel.maxDifficulty <= 1 ? 1 : 0) : 0),
  }));
  scored.sort((a, b) => b.s - a.s || a.e.id.localeCompare(b.e.id));
  const chosen = scored[0].e;
  sel.used.add(chosen.id);
  return chosen;
}

function byId(sel: Selector, id: string): Exercise | null {
  try {
    const e = getExercise(id);
    if (sel.used.has(id) || !hasEquipment(e, sel.equipment) || e.stresses.some((s) => sel.avoid.has(s))) return null;
    sel.used.add(id);
    return e;
  } catch { return null; }
}

function flexPrescription(e: Exercise, phase: OptPhase): Prescription {
  const isRoll = e.category === 'foam_roll';
  const isStretch = e.category === 'stretch';
  const timed = isRoll || isStretch;
  return {
    exerciseId: e.id, sets: 1, reps: timed ? (isRoll ? 45 : 30) : 10, repRange: timed ? [30, 60] : [8, 12], timed,
    tempo: timed ? 'hold' : 'controlled', restSec: 0, intensity: isRoll ? 'Light–moderate pressure' : isStretch ? 'Mild stretch' : 'Easy',
    loadKg: null, loadGuidance: isRoll ? 'Hold tender spots 30–60 s.' : isStretch ? (phase === 1 ? 'Static hold 30 s.' : 'Active stretch, 1–2 s holds, 5–10 reps.') : 'Bodyweight.',
  };
}

function stabilizationPrescription(e: Exercise, phase: OptPhase, beginner: boolean): Prescription {
  const timed = e.id === 'core_plank' || e.id === 'core_side_plank' || e.id === 'bal_single_leg_stand' || e.id === 'res_copenhagen_short';
  const sets = phase === 1 ? (beginner ? 1 : 2) : 2;
  return {
    exerciseId: e.id, sets, reps: timed ? (beginner ? 20 : 30) : phase === 1 ? 12 : 10, repRange: timed ? [15, 45] : phase === 1 ? [12, 20] : [8, 12], timed,
    tempo: phase === 1 ? '4/2/1' : 'medium', restSec: phase === 1 ? 30 : 45, intensity: 'Controlled, perfect form', loadKg: null,
    loadGuidance: 'Bodyweight. Move slowly and keep perfect alignment.',
  };
}

function resistancePrescription(e: Exercise, phase: OptPhase, beginner: boolean, oneRM: number | null, youth: boolean): Prescription {
  const p = PHASE_PARAMS[phase];
  const sets = beginner ? p.sets[0] + (phase === 1 ? 1 : 0) : Math.round((p.sets[0] + p.sets[1]) / 2);
  const reps = phase === 1 ? (beginner ? 15 : 12) : Math.round((p.reps[0] + p.reps[1]) / 2);
  let loadKg: number | null = null;
  if (oneRM && !youth) loadKg = roundLoad(oneRM * ((p.pctMin + p.pctMax) / 2), e);
  const rir = phase <= 2 ? '2–3' : phase === 3 ? '1–2' : '1–2';
  return {
    exerciseId: e.id, sets, reps, repRange: [p.reps[0], p.reps[1]], timed: false, tempo: p.tempo, restSec: p.restSec, intensity: p.intensity,
    loadKg,
    loadGuidance: e.equipment.length === 1 && e.equipment[0] === 'bodyweight'
      ? 'Bodyweight.'
      : loadKg ? `Start at ${loadKg} kg, based on your benchmark. Adjust so ${rir} reps remain in reserve.` : `Choose a weight you can lift ${reps} times with ${rir} reps in reserve.`,
  };
}

export function roundLoad(kg: number, e?: Exercise): number {
  const step = e && (e.equipment.includes('dumbbells') || e.equipment.includes('kettlebell')) ? 1 : 2.5;
  return Math.max(step, Math.round(kg / step) * step);
}

const BENCHMARK_MAP: Record<string, string[]> = {
  res_chest_press_machine: ['res_chest_press_machine', 'res_db_bench_press', 'res_barbell_bench'],
  res_lat_pulldown: ['res_lat_pulldown', 'res_seated_cable_row'],
  res_leg_press: ['res_leg_press'],
};

function estimateOneRM(exId: string, bench?: ProgramInput['benchmarks']): number | null {
  if (!bench) return null;
  for (const [src, targets] of Object.entries(BENCHMARK_MAP)) {
    if (targets.includes(exId) && bench[src]) {
      const est = epley1RM(bench[src].kg, bench[src].reps);
      if (!est) return null;
      // Dumbbell / free-weight translation factors from machine benchmark
      if (exId === 'res_db_bench_press') return round(est * 0.35, 1); // per dumbbell
      if (exId === 'res_barbell_bench') return round(est * 0.8, 1);
      if (exId === 'res_seated_cable_row') return round(est * 0.9, 1);
      return est;
    }
  }
  if (bench[exId]) return epley1RM(bench[exId].kg, bench[exId].reps);
  return null;
}

// ---------- main ----------
export function generateProgram(input: ProgramInput): Program {
  const { profile, goals, report } = input;
  const youth = ageFromDob(profile.dateOfBirth) < 18;
  const lim: Limitations = report.limitations;
  let phase: OptPhase = input.phaseOverride ?? report.startingPhase;
  const rationale = [...report.phaseReasons];
  if (youth && phase > 3) { phase = 3; rationale.push('Youth athletes are capped at Phase 3 loading; power work uses bodyweight drills only.'); }
  if (lim.clearanceRequired) { phase = 1; }

  const programType = lim.clearanceRequired ? 'mobility' : input.programType;
  const equipment: Equipment[] = profile.access === 'home' ? profile.equipment : [...new Set([...profile.equipment, ...(['dumbbells', 'barbell', 'bands', 'cable', 'machines', 'smith', 'bench', 'pullup_bar', 'box', 'treadmill', 'bike', 'elliptical', 'rower', 'foam_roller', 'stability_ball', 'kettlebell'] as Equipment[])])];
  const beginner = profile.experience === 'none' || profile.experience === 'beginner';
  const avoid = new Set<PainArea>(lim.painAreas);
  const allowImpact = lim.canDoHighImpact && !lim.clearanceRequired;

  // corrective focus from compensations + posture
  const correctiveKeys = [...lim.compensations, ...lim.posture].filter((k) => CORRECTIVE_MAP[k]);
  const correctiveFocus = correctiveKeys.map((k) => k.replace(/_/g, ' '));
  if (correctiveKeys.length) rationale.push(`Corrective sequence (inhibit → lengthen → activate → integrate) added for: ${correctiveFocus.join(', ')}.`);
  if (avoid.size) rationale.push(`Exercises that load your ${[...avoid].join(', ')} are avoided or modified.`);
  if (!allowImpact) rationale.push('Jumping and sprint drills are excluded until landing control and pain-free status are confirmed.');
  if (youth && (goals.primary === 'fat_loss')) rationale.push('Youth programs focus on skills, strength, and health — not weight loss.');

  const layout = lim.clearanceRequired ? (['mobility', 'mobility'] as DayKind[]) : weeklyLayout(profile.trainingDays, programType, youth);
  const fatLossFocus = !youth && (goals.primary === 'fat_loss' || goals.primary === 'recomposition' || programType === 'fat_loss_preserve' || programType === 'transformation_40');

  const templates: WorkoutTemplate[] = [];
  const seen = new Map<DayKind, number>();
  for (const kind of layout) {
    const n = (seen.get(kind) ?? 0) + 1; seen.set(kind, n);
    const key = n > 1 ? `${kind}_${n}` : kind;
    if (templates.some((t) => t.key === key)) continue;
    const def = DAY_PATTERNS[kind];
    const sel: Selector = {
      equipment, phase, avoid, maxDifficulty: beginner ? 2 : 3, used: new Set(), allowImpact,
      focus: [...goals.focusRegions, ...(def.extra ?? [])],
    };
    const sections: WorkoutSection[] = [];
    const add = (k: SectionKey, items: (Prescription | null)[]) => {
      const f = items.filter(Boolean) as Prescription[];
      if (f.length) sections.push({ key: k, title: SECTION_TITLES[k], items: f });
    };

    // Warm-up
    const warm = pick(sel, (e) => e.category === 'cardio', false);
    add('warmup', [warm && { exerciseId: warm.id, sets: 1, reps: 300, repRange: [300, 600], timed: true, tempo: 'easy', restSec: 0, intensity: 'Easy (RPE 3–4)', loadKg: null, loadGuidance: '5 minutes, easy pace.' }]);

    // Corrective / inhibit + lengthen
    const inhibitIds = [...new Set(correctiveKeys.flatMap((k) => CORRECTIVE_MAP[k].inhibit))].slice(0, 3);
    const lengthenIds = [...new Set(correctiveKeys.flatMap((k) => CORRECTIVE_MAP[k].lengthen))].slice(0, 3);
    const activateIds = [...new Set(correctiveKeys.flatMap((k) => CORRECTIVE_MAP[k].activate))].slice(0, 2);
    const rollFallback = (kind === 'upper' ? ['roll_thoracic', 'roll_lats'] : ['roll_calves', 'roll_it_band_tfl']);
    add('foam_roll', (inhibitIds.length ? inhibitIds : rollFallback.slice(0, 1)).map((id) => byId(sel, id)).map((e) => e && flexPrescription(e, phase)));
    add('flexibility', (lengthenIds.length ? lengthenIds : kind === 'upper' ? ['stretch_pec_doorway'] : ['stretch_hip_flexor_kneeling']).map((id) => byId(sel, id)).map((e) => e && flexPrescription(e, phase)));
    if (kind === 'mobility' || kind === 'speed') {
      add('mobility', ['mob_worlds_greatest', 'mob_thoracic_open_book', 'mob_ankle_knee_wall', 'mob_cat_cow'].map((id) => byId(sel, id)).map((e) => e && flexPrescription({ ...e, category: 'mobility' }, phase)));
    } else {
      const m = pick(sel, (e) => e.category === 'mobility', false);
      add('mobility', [m && flexPrescription(m, phase)]);
    }
    add('activation', (activateIds.length ? activateIds : [kind === 'upper' ? 'act_band_pull_apart' : 'act_glute_bridge']).map((id) => byId(sel, id) ?? null)
      .map((e) => e && stabilizationPrescription(e, phase, beginner)));

    // Core + balance
    const coreN = kind === 'mobility' || kind === 'conditioning' ? 3 : lim.poorCoreControl ? 2 : 1;
    add('core', Array.from({ length: coreN }, () => pick(sel, (e) => e.category === 'core')).map((e) => e && stabilizationPrescription(e, phase, beginner)));
    const balN = lim.poorBalance || kind === 'mobility' || youth ? 2 : 1;
    add('balance', Array.from({ length: balN }, () => pick(sel, (e) => e.category === 'balance')).map((e) => e && stabilizationPrescription(e, phase, beginner)));

    // Plyometric / speed
    if (allowImpact && (kind === 'speed' || (phase === 5 && kind !== 'mobility' && kind !== 'conditioning'))) {
      const pl = pick(sel, (e) => e.category === 'plyometric');
      add('plyometric', [pl && { ...stabilizationPrescription(pl, phase, beginner), reps: phase === 5 ? 8 : 5, repRange: [5, 10], restSec: 60, intensity: 'Max intent, perfect landings', loadGuidance: 'Bodyweight.' }]);
    }
    if (kind === 'speed') {
      const drills = [pick(sel, (e) => e.category === 'speed_agility' && e.id === 'spd_a_skip'), pick(sel, (e) => e.category === 'speed_agility' && e.id === 'spd_decel_drill'),
        allowImpact ? pick(sel, (e) => e.category === 'speed_agility') : null,
        programType === 'youth_soccer' ? byId(sel, 'spd_ball_dribble_cones') : null];
      add('speed_agility', drills.map((e) => e && { exerciseId: e.id, sets: 3, reps: 4, repRange: [3, 6], timed: false, tempo: 'max intent', restSec: 60, intensity: 'Full recovery between reps', loadKg: null, loadGuidance: 'Quality over quantity — stop if speed drops.' }));
    }

    // Resistance
    if (def.patterns.length) {
      const items: Prescription[] = [];
      for (const pattern of def.patterns) {
        const e = pick(sel, (x) => x.category === 'resistance' && x.pattern === pattern);
        if (e) items.push(resistancePrescription(e, phase, beginner, estimateOneRM(e.id, input.benchmarks), youth));
      }
      for (const m of (def.extra ?? []).concat(goals.focusRegions).slice(0, kind === 'upper' || kind === 'lower' || kind === 'glutes_legs' ? 3 : 1)) {
        const e = pick(sel, (x) => x.category === 'resistance' && x.primary.includes(m));
        if (e) items.push(resistancePrescription(e, phase, beginner, estimateOneRM(e.id, input.benchmarks), youth));
      }
      if (phase === 2) {
        // Strength endurance: superset each strength move with a stabilization move of the same pattern
        for (const it of items.slice(0, 3)) {
          const base = getExercise(it.exerciseId);
          const stab = pick(sel, (x) => (x.category === 'balance' || x.category === 'core' || x.difficulty === 1) && x.category !== 'cardio' && x.pattern === base.pattern && x.id !== base.id, false);
          if (stab) { it.supersetWith = stab.id; items.push({ ...stabilizationPrescription(stab, 1, beginner), notes: `Superset with ${base.name}` }); }
        }
      }
      if (phase === 5 && allowImpact) {
        for (const it of items.slice(0, 2)) {
          const base = getExercise(it.exerciseId);
          const pw = pick(sel, (x) => x.category === 'plyometric' && x.pattern === base.pattern, false);
          if (pw) { it.supersetWith = pw.id; items.push({ ...stabilizationPrescription(pw, 5, beginner), reps: 8, repRange: [8, 10], intensity: 'Explosive', notes: `Superset with ${base.name}` }); }
        }
      }
      add('resistance', items);
    }

    // Cardio
    if (kind === 'conditioning' || fatLossFocus || kind === 'mobility') {
      const c = pick(sel, (e) => e.category === 'cardio', false);
      const mins = kind === 'conditioning' ? 25 : kind === 'mobility' ? 15 : 15;
      add('cardio', [c && {
        exerciseId: c.id, sets: 1, reps: mins * 60, repRange: [(mins - 5) * 60, (mins + 5) * 60], timed: true, tempo: phase === 1 ? 'steady' : 'intervals', restSec: 0,
        intensity: phase === 1 ? 'Zone 1–2 (talk test: can talk, not sing)' : 'Intervals: 1 min hard (RPE 7–8) / 2 min easy', loadKg: null, loadGuidance: `${mins} minutes.`,
      }]);
    }

    // Cool-down
    const cool = [pick(sel, (e) => e.category === 'stretch', false), pick(sel, (e) => e.category === 'stretch', false)];
    add('cooldown', cool.map((e) => e && flexPrescription(e, 1)));

    const muscleGroups = [...new Set(sections.filter((s) => s.key === 'resistance' || s.key === 'core' || s.key === 'speed_agility').flatMap((s) => s.items.flatMap((i) => getExercise(i.exerciseId).primary)))];
    templates.push({ key, title: def.title, focus: def.focus, muscleGroups, sections, estimatedMinutes: estimateMinutes(sections) });
  }

  const schedule = buildSchedule(input, layout);
  return {
    programType, phase, phaseName: PHASE_NAMES[phase], startDate: input.startDate, lengthDays: schedule.length, templates, schedule,
    rationale, correctiveFocus, avoidAreas: [...avoid], clearanceRequired: lim.clearanceRequired,
  };
}

export function estimateMinutes(sections: WorkoutSection[]): number {
  let sec = 0;
  for (const s of sections) for (const i of s.items) {
    const work = i.timed ? i.reps : i.reps * 4;
    sec += i.sets * (work + i.restSec) + 20;
  }
  return Math.round(sec / 60);
}

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

function buildSchedule(input: ProgramInput, layout: DayKind[]): ScheduleDay[] {
  const is40 = input.programType === 'transformation_40';
  const length = is40 ? 40 : 28;
  const weekdays = trainingWeekdays(layout.length);
  const start = new Date(`${input.startDate}T00:00:00Z`);
  const startDow = (start.getUTCDay() + 6) % 7; // 0 = Monday
  const milestones: Record<number, string> = is40
    ? { 1: 'Day 1 kickoff review', 14: 'Day 14 milestone review', 21: 'Day 21 midpoint review', 35: 'Day 35 milestone review', 40: 'Day 40 final review' }
    : { 14: 'Two-week check-in', 28: 'Reassessment' };
  const photoDays = is40 ? [1, 21, 40] : [1, 28];
  const keys = new Map<DayKind, number>();
  const keyFor = (k: DayKind) => { const n = (keys.get(k) ?? 0) % layout.filter((x) => x === k).length + 1; keys.set(k, n); return n > 1 ? `${k}_${n}` : k; };
  const days: ScheduleDay[] = [];
  let slot = 0;
  for (let i = 1; i <= length; i++) {
    const dow = (startDow + i - 1) % 7;
    let type: DayType = 'rest';
    let templateKey: string | undefined;
    if ((is40 && i === 40) || (!is40 && i === length)) type = 'reassessment';
    else if (weekdays.includes(dow)) {
      type = 'workout';
      const kind = layout[slot % layout.length];
      templateKey = keyFor(kind); slot++;
    } else if (dow === 6) type = 'rest';
    else type = 'active_recovery';
    days.push({ day: i, date: addDays(input.startDate, i - 1), type, templateKey, milestone: milestones[i], photoDay: photoDays.includes(i) || undefined });
  }
  return days;
}

const RECOVERY_SECTIONS: SectionKey[] = ['warmup', 'foam_roll', 'mobility', 'flexibility', 'activation', 'balance', 'cooldown'];

/** Apply today's readiness and any reported pain to a template — never modifies the stored program. */
export function adaptTemplateForToday(
  template: WorkoutTemplate, opts: { multiplier: number; avoidAreas: PainArea[]; equipment: Equipment[]; phase: OptPhase; recoveryOnly?: boolean; week?: { label: string; volumePct: number } },
): { template: WorkoutTemplate; changes: string[] } {
  const changes: string[] = [];
  const avoid = new Set(opts.avoidAreas);
  const used = new Set(template.sections.flatMap((s) => s.items.map((i) => i.exerciseId)));
  const kept = opts.recoveryOnly ? template.sections.filter((s) => RECOVERY_SECTIONS.includes(s.key)) : template.sections;
  if (opts.recoveryOnly && kept.length < template.sections.length) changes.push('Recovery day: resistance, power and conditioning removed — mobility and light movement only.');
  const sections = kept.map((s) => ({
    ...s,
    items: s.items.flatMap((it) => {
      const e = getExercise(it.exerciseId);
      let out: Prescription = { ...it };
      if (e.stresses.some((x) => avoid.has(x))) {
        const sub = EXERCISES.find((x) => !used.has(x.id) && x.category === e.category && (x.pattern === e.pattern || x.primary.some((m) => e.primary.includes(m))) &&
          hasEquipment(x, opts.equipment) && !x.stresses.some((st) => avoid.has(st)));
        if (!sub) { changes.push(`Removed ${e.name} today because it loads a painful area.`); return []; }
        used.add(sub.id);
        changes.push(`Swapped ${e.name} → ${sub.name} to avoid your ${e.stresses.filter((x) => avoid.has(x)).join('/')}.`);
        out = { ...out, exerciseId: sub.id, loadKg: null, loadGuidance: 'Substitute — choose a comfortable, pain-free load.' };
      }
      if (opts.multiplier < 1 && s.key === 'resistance') {
        const sets = Math.max(1, Math.round(out.sets * opts.multiplier));
        const load = out.loadKg ? roundLoad(out.loadKg * Math.max(0.6, opts.multiplier), e) : null;
        out = { ...out, sets, loadKg: load };
      }
      if (opts.week && opts.week.volumePct < 100 && s.key === 'resistance') out = { ...out, sets: Math.max(1, Math.round((out.sets * opts.week.volumePct) / 100)) };
      return [out];
    }),
  })).filter((s) => s.items.length);
  if (opts.week && opts.week.volumePct < 100) changes.push(`${opts.week.label} week: resistance sets set to about ${opts.week.volumePct}% of a regular week.`);
  if (opts.multiplier < 1) changes.push(`Resistance volume and load reduced to about ${Math.round(opts.multiplier * 100)}% based on today's readiness.`);
  return { template: { ...template, sections, estimatedMinutes: estimateMinutes(sections) }, changes };
}
