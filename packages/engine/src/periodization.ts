import { PHASE_NAMES, PHASE_PARAMS, type Program, type ScheduleDay } from './programming';
import type { GoalKey, OptPhase } from './types';

/** Macrocycle = the whole journey (several mesocycles); mesocycle = one OPT phase block; microcycle = one week. */
export interface Mesocycle {
  index: number;
  phase: OptPhase;
  phaseName: string;
  startDate: string;
  endDate: string;
  weeks: number;
  goal: string;
  sets: string;
  reps: string;
  intensity: string;
  tempo: string;
  restSec: number;
  status: 'current' | 'upcoming';
  endsWith: string;
}

export type WeekKind = 'intro' | 'build' | 'overload' | 'deload' | 'clearance';

export interface Microcycle {
  week: number;
  startDate: string;
  endDate: string;
  kind: WeekKind;
  label: string;
  focus: string;
  volumePct: number;
  rpe: string;
  sessions: number;
  milestones: string[];
  days: ScheduleDay[];
}

export interface Periodization {
  startPhase: OptPhase;
  targetPhase: OptPhase;
  totalWeeks: number;
  startDate: string;
  endDate: string;
  macro: Mesocycle[];
  micro: Microcycle[];
}

export const GOAL_TARGET_PHASE: Record<GoalKey, OptPhase> = {
  fat_loss: 2, endurance: 2, general_health: 2, mobility: 1, posture: 1,
  recomposition: 3, muscle_gain: 3, strength: 4, sports_performance: 5,
};

const PHASE_GOALS: Record<OptPhase, string> = {
  1: 'Build stability, posture and muscular endurance; correct the compensations found in your assessment.',
  2: 'Turn stability into strength: supersets of a strength move with a stability move.',
  3: 'Build muscle with moderate loads and higher volume.',
  4: 'Lift heavier with low reps and long rests.',
  5: 'Convert strength into speed and power.',
};

const WEEK: Record<WeekKind, { label: string; focus: string; volumePct: number; rpe: string }> = {
  intro: { label: 'Intro', focus: 'Learn the movements and find your working loads.', volumePct: 85, rpe: '5–6' },
  build: { label: 'Build', focus: 'Add reps or load when the last set feels easy.', volumePct: 100, rpe: '6–7' },
  overload: { label: 'Overload', focus: 'Hardest week of the block — push for small personal records.', volumePct: 110, rpe: '7–8' },
  clearance: { label: 'Mobility & walking', focus: 'Low-intensity mobility and walking only until a clinician clears you for harder training.', volumePct: 100, rpe: '3–4' },
  deload: { label: 'Deload & reassess', focus: 'Lighter week to recover and re-test against your baseline.', volumePct: 70, rpe: '4–5' },
};

function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function weekKind(week: number, total: number, clearanceRequired = false): WeekKind {
  if (clearanceRequired) return 'clearance';
  if (week === 1) return 'intro';
  if (total >= 4 && week === total) return 'deload';
  return week % 2 === 0 ? 'build' : 'overload';
}

/** The microcycle week that contains `date`, or null outside the current block. */
export function weekOf(program: Program, date: string): { week: number; kind: WeekKind; label: string; volumePct: number; rpe: string } | null {
  const offset = Math.floor((Date.parse(date) - Date.parse(program.startDate)) / 86_400_000);
  if (!(offset >= 0 && offset < program.lengthDays)) return null;
  const week = Math.floor(offset / 7) + 1;
  const kind = weekKind(week, Math.ceil(program.lengthDays / 7), program.clearanceRequired);
  return { week, kind, ...WEEK[kind] };
}

/** Sets for a resistance prescription in a lighter week (e.g. 70% deload). */
export function weekSets(sets: number, volumePct: number): number {
  return volumePct < 100 ? Math.max(1, Math.round((sets * volumePct) / 100)) : sets;
}

export function periodize(program: Program, opts: { goal: GoalKey; youth: boolean; minWeeks?: number }): Periodization {
  const minWeeks = opts.minWeeks ?? 16;
  const cap: OptPhase = opts.youth ? 3 : 5;
  const startPhase = program.phase;
  const goalTarget = Math.min(GOAL_TARGET_PHASE[opts.goal] ?? 2, cap) as OptPhase;
  const targetPhase = (program.programType === 'mobility' ? startPhase : Math.max(startPhase, goalTarget)) as OptPhase;

  const firstWeeks = Math.ceil(program.lengthDays / 7);
  const blocks: { phase: OptPhase; weeks: number }[] = [{ phase: startPhase, weeks: firstWeeks }];
  for (let p = startPhase + 1; p <= targetPhase; p++) blocks.push({ phase: p as OptPhase, weeks: 4 });
  // After reaching the target, alternate a stabilization block with the target block (OPT recommends returning to Phase 1).
  while (blocks.reduce((s, b) => s + b.weeks, 0) < minWeeks) {
    const last = blocks[blocks.length - 1].phase;
    blocks.push({ phase: last === targetPhase && targetPhase > 1 ? 1 : targetPhase, weeks: 4 });
  }

  let cursor = program.startDate;
  const macro: Mesocycle[] = blocks.map((b, i) => {
    const days = i === 0 ? program.lengthDays : b.weeks * 7;
    const p = PHASE_PARAMS[b.phase];
    const m: Mesocycle = {
      index: i + 1, phase: b.phase, phaseName: PHASE_NAMES[b.phase], startDate: cursor, endDate: addDays(cursor, days - 1), weeks: b.weeks,
      goal: PHASE_GOALS[b.phase], sets: `${p.sets[0]}–${p.sets[1]}`, reps: `${p.reps[0]}–${p.reps[1]}`, intensity: p.intensity, tempo: p.tempo, restSec: p.restSec,
      status: i === 0 ? 'current' : 'upcoming', endsWith: 'Reassessment and new program version',
    };
    cursor = addDays(cursor, days);
    return m;
  });

  const micro: Microcycle[] = [];
  for (let w = 0; w < firstWeeks; w++) {
    const days = program.schedule.slice(w * 7, w * 7 + 7);
    if (!days.length) break;
    const kind = weekKind(w + 1, firstWeeks, program.clearanceRequired);
    micro.push({
      week: w + 1, startDate: days[0].date, endDate: days[days.length - 1].date, kind, ...WEEK[kind],
      sessions: days.filter((d) => d.type === 'workout').length,
      milestones: days.flatMap((d) => (d.milestone ? [d.milestone] : [])), days,
    });
  }

  return { startPhase, targetPhase, totalWeeks: blocks.reduce((s, b) => s + b.weeks, 0), startDate: program.startDate, endDate: macro[macro.length - 1].endDate, macro, micro };
}
