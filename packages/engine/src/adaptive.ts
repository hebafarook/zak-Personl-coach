import { getExercise } from './exercises';
import { PHASE_NAMES, roundLoad, type Program, type Prescription, type ScheduleDay } from './programming';
import type { Goals, OptPhase } from './types';

export interface SetLog { reps: number; loadKg?: number | null; rpe?: number; rir?: number; pain?: boolean; seconds?: number }

export interface ExerciseLog {
  exerciseId: string;
  prescribed: Prescription;
  sets: SetLog[];
  status: 'full' | 'partial' | 'skipped' | 'replaced';
  technique?: 'good' | 'fair' | 'poor';
  painReported?: boolean;
  replacedWith?: string;
  /** Set on a substitute's log: counted for pain/technique, but not as a plan slot or adapted. */
  substituteFor?: string;
}

export interface SessionLog {
  templateKey: string;
  date: string;
  exercises: ExerciseLog[];
  readinessScore?: number;
}

export type AdjustmentType =
  | 'maintain' | 'increase_load' | 'increase_reps' | 'reduce_load' | 'reduce_volume' | 'change_exercise'
  | 'add_recovery' | 'repeat_phase' | 'advance_phase' | 'schedule_reassessment' | 'reschedule';

export interface Adjustment {
  type: AdjustmentType;
  templateKey?: string;
  exerciseId?: string;
  from?: string;
  to?: string;
  reason: string;
}

const describe = (p: Prescription) => `${p.sets}×${p.reps}${p.timed ? 's' : ''}${p.loadKg ? ` @ ${p.loadKg} kg` : ''}`;

/** Evaluate one exercise's confirmed performance and decide the next prescription. Never increases with pain, poor technique, or poor recovery. */
export function evaluateExercise(log: ExerciseLog, ctx: { readinessScore?: number }): { next: Prescription; adjustment: Adjustment } {
  const p = log.prescribed;
  const e = getExercise(log.exerciseId);
  const done = log.sets.filter((s) => s.reps > 0 || (s.seconds ?? 0) > 0);
  const pain = log.painReported || log.sets.some((s) => s.pain);
  const base = { templateKey: undefined, exerciseId: log.exerciseId, from: describe(p) };

  if (log.replacedWith && !pain) {
    return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `${e.name} was replaced this session, so the prescription stays the same.` } };
  }
  if (!(pain && log.replacedWith) && (log.status === 'skipped' || done.length === 0)) {
    return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `${e.name} was skipped, so the prescription stays the same.` } };
  }
  if (pain) {
    if (e.regression) {
      const r = getExercise(e.regression);
      const next = { ...p, exerciseId: r.id, loadKg: null, loadGuidance: 'Regression — choose a pain-free load.' };
      return { next, adjustment: { ...base, type: 'change_exercise', to: r.name, reason: `Pain was reported during ${e.name}. Switching to the easier ${r.name}; never progress through pain.` } };
    }
    const load = p.loadKg ? roundLoad(p.loadKg * 0.8, e) : null;
    const next = { ...p, loadKg: load, sets: Math.max(1, p.sets - 1) };
    return { next, adjustment: { ...base, type: 'reduce_load', to: describe(next), reason: `Pain was reported during ${e.name}. Load and volume reduced; if pain continues, see a professional.` } };
  }
  if (log.technique === 'poor') {
    const load = p.loadKg ? roundLoad(p.loadKg * 0.9, e) : null;
    const next = { ...p, loadKg: load };
    return { next, adjustment: { ...base, type: load ? 'reduce_load' : 'maintain', to: describe(next), reason: `Technique on ${e.name} was rated poor. ${load ? 'Load reduced 10%' : 'Keeping the same prescription'} to rebuild form.` } };
  }
  if (ctx.readinessScore !== undefined && ctx.readinessScore < 50) {
    return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `Recovery was low (${ctx.readinessScore}/100), so ${e.name} stays the same instead of progressing.` } };
  }

  const repsTarget = p.timed ? p.reps : p.reps;
  const metric = (s: SetLog) => (p.timed ? s.seconds ?? s.reps : s.reps);
  const hitAll = done.length >= p.sets && done.every((s) => metric(s) >= repsTarget);
  const missedMany = done.filter((s) => metric(s) < p.repRange[0]).length >= Math.ceil(p.sets / 2) || done.length < Math.ceil(p.sets / 2);
  const rpes = done.map((s) => s.rpe).filter((x): x is number => x !== undefined);
  const rirs = done.map((s) => s.rir).filter((x): x is number => x !== undefined);
  const avgRpe = rpes.length ? rpes.reduce((a, b) => a + b, 0) / rpes.length : undefined;
  const minRir = rirs.length ? Math.min(...rirs) : undefined;
  const easy = (avgRpe !== undefined && avgRpe <= 7) || (minRir !== undefined && minRir >= 3);
  const veryHard = (avgRpe !== undefined && avgRpe >= 9.5) || (minRir !== undefined && minRir === 0);

  if (missedMany || veryHard) {
    if (p.loadKg) {
      const next = { ...p, loadKg: roundLoad(p.loadKg * 0.9, e) };
      return { next, adjustment: { ...base, type: 'reduce_load', to: describe(next), reason: `You ${missedMany ? 'fell short of the target reps' : 'reported maximal effort'} on ${e.name}. Reducing load 10% so you can complete quality reps.` } };
    }
    const next = { ...p, sets: Math.max(1, p.sets - 1) };
    return { next, adjustment: { ...base, type: 'reduce_volume', to: describe(next), reason: `${e.name} was very challenging. Reducing one set while you build capacity.` } };
  }
  if (hitAll && avgRpe === undefined && minRir === undefined) {
    return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `No effort rating was logged for ${e.name}, so it stays the same instead of progressing.` } };
  }
  if (hitAll && easy) {
    const actualLoad = Math.max(...done.map((s) => s.loadKg ?? 0), p.loadKg ?? 0);
    if (p.timed) {
      const next = { ...p, reps: Math.min(p.repRange[1], p.reps + 10) };
      if (next.reps === p.reps) return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `${e.name}: at the top of the range — ready for a harder variation at the next phase review.` } };
      return { next, adjustment: { ...base, type: 'increase_reps', to: describe(next), reason: `You completed all holds on ${e.name} comfortably. Adding 10 seconds.` } };
    }
    if (p.reps < p.repRange[1] && (!actualLoad || e.equipment.includes('bodyweight'))) {
      const next = { ...p, reps: Math.min(p.repRange[1], p.reps + 2) };
      return { next, adjustment: { ...base, type: 'increase_reps', to: describe(next), reason: `You completed all sets of ${e.name} with reps to spare. Adding 2 reps per set.` } };
    }
    if (actualLoad) {
      const pct = e.pattern === 'squat' || e.pattern === 'hinge' ? 0.05 : 0.025;
      const nextLoad = roundLoad(actualLoad * (1 + pct), e);
      const next = { ...p, loadKg: nextLoad > actualLoad ? nextLoad : actualLoad + (e.equipment.includes('dumbbells') ? 1 : 2.5) };
      return { next, adjustment: { ...base, type: 'increase_load', to: describe(next), reason: `You completed all ${p.sets} sets of ${p.reps} on ${e.name} with good technique and reps in reserve. Conservative load increase.` } };
    }
    if (e.progression) {
      const pr = getExercise(e.progression);
      const next = { ...p, exerciseId: pr.id, reps: p.repRange[0] };
      return { next, adjustment: { ...base, type: 'change_exercise', to: pr.name, reason: `${e.name} is mastered at the top of the rep range. Progressing to ${pr.name}.` } };
    }
  }
  return { next: p, adjustment: { ...base, type: 'maintain', to: describe(p), reason: `${e.name}: performance matched the plan. Keep the same prescription and aim for one more good rep.` } };
}

export interface AdaptResult {
  program: Program;
  adjustments: Adjustment[];
  changed: boolean;
}

/** Produce a new program version from a confirmed session. The caller persists it as a new version (never overwrites). */
export function adaptAfterSession(program: Program, session: SessionLog): AdaptResult {
  const adjustments: Adjustment[] = [];
  const next: Program = structuredClone(program);
  const tpl = next.templates.find((t) => t.key === session.templateKey);
  if (!tpl) return { program, adjustments: [], changed: false };
  const slots = session.exercises.filter((e) => !e.substituteFor);
  for (const log of slots) {
    for (const section of tpl.sections) {
      const idx = section.items.findIndex((i) => i.exerciseId === log.prescribed.exerciseId);
      if (idx < 0) continue;
      const { next: np, adjustment } = evaluateExercise(log, { readinessScore: session.readinessScore });
      section.items[idx] = np;
      adjustments.push({ ...adjustment, templateKey: tpl.key });
    }
  }
  const total = slots.length;
  const completed = slots.filter((e) => e.status === 'full').length;
  if (total && completed / total < 0.5) {
    adjustments.push({ type: 'add_recovery', templateKey: tpl.key, reason: `Only ${completed} of ${total} exercises were fully completed. Next session will start with a readiness check before progressing.` });
  }
  const changed = adjustments.some((a) => a.type !== 'maintain');
  return { program: changed ? next : program, adjustments, changed };
}

/** Missed-workout handling: shift remaining workouts rather than doubling up. */
export function rescheduleMissed(program: Program, today: string, completedDates: Set<string>): { program: Program; adjustments: Adjustment[] } {
  const missed = program.schedule.filter((d) => d.type === 'workout' && d.date < today && !completedDates.has(d.date));
  if (!missed.length) return { program, adjustments: [] };
  const last = program.schedule.filter((d) => d.type === 'workout' && d.date < today).slice(-2);
  const twoInARow = last.length === 2 && last.every((d) => !completedDates.has(d.date));
  const next: Program = structuredClone(program);
  const adjustments: Adjustment[] = [];
  const lastMissed = missed[missed.length - 1];
  const futureSlots = next.schedule.filter((d) => d.date >= today && (d.type === 'workout' || d.type === 'active_recovery'));
  if (futureSlots.length && lastMissed.templateKey) {
    const queue: (string | undefined)[] = [lastMissed.templateKey, ...futureSlots.filter((d) => d.type === 'workout').map((d) => d.templateKey)];
    let q = 0;
    for (const d of next.schedule) {
      if (d.date < today || d.type !== 'workout') continue;
      d.templateKey = queue[q++] ?? d.templateKey;
    }
    adjustments.push({ type: 'reschedule', templateKey: lastMissed.templateKey, reason: `You missed ${lastMissed.date}. Your next workout is now that session; the rest of the week shifts by one. We never double up sessions.` });
  }
  if (twoInARow) adjustments.push({ type: 'reschedule', reason: 'Two planned workouts missed in a row — today is the priority. Even a shortened 20-minute session keeps momentum.' });
  return { program: next, adjustments };
}

export interface PhaseReview { recommendation: 'advance' | 'stay' | 'repeat'; nextPhase: OptPhase; reasons: string[] }

/** Progression readiness — never based on the calendar alone. */
export function reviewPhase(program: Program, sessions: SessionLog[], goals: Goals, opts: { isYouth: boolean; movementImproved?: boolean } ): PhaseReview {
  const reasons: string[] = [];
  const phaseSessions = sessions;
  const planned = program.schedule.filter((d: ScheduleDay) => d.type === 'workout' && d.date <= (sessions.at(-1)?.date ?? program.startDate)).length;
  const adherence = planned ? phaseSessions.length / planned : 0;
  const allEx = phaseSessions.flatMap((s) => s.exercises);
  const painCount = allEx.filter((e) => e.painReported || e.sets.some((s) => s.pain)).length;
  const poorTech = allEx.filter((e) => e.technique === 'poor').length;
  const slots = allEx.filter((e) => !e.substituteFor);
  const full = slots.filter((e) => e.status === 'full').length / Math.max(1, slots.length);
  const minSessions = 8;
  const cap: OptPhase = opts.isYouth ? 3 : goals.primary === 'mobility' || goals.primary === 'posture' ? 2 : goals.primary === 'sports_performance' ? 5 : goals.primary === 'strength' ? 4 : 3;

  if (phaseSessions.length < minSessions) reasons.push(`${phaseSessions.length} of at least ${minSessions} sessions completed in this phase.`);
  if (adherence < 0.75) reasons.push(`Adherence is ${Math.round(adherence * 100)}% (need 75%+).`);
  if (painCount) reasons.push(`Pain was reported in ${painCount} exercise(s).`);
  if (poorTech) reasons.push(`Technique rated poor on ${poorTech} exercise(s).`);
  if (full < 0.8) reasons.push(`${Math.round(full * 100)}% of exercises fully completed (need 80%+).`);
  if (opts.movementImproved === false) reasons.push('Movement reassessment has not shown improvement yet.');
  if (program.phase >= cap) {
    return { recommendation: 'stay', nextPhase: program.phase, reasons: [`${PHASE_NAMES[program.phase]} already matches your goal; we'll keep progressing within this phase.`] };
  }
  if (reasons.length) {
    return { recommendation: painCount || poorTech || adherence < 0.5 ? 'repeat' : 'stay', nextPhase: program.phase, reasons };
  }
  const nextPhase = (program.phase + 1) as OptPhase;
  return { recommendation: 'advance', nextPhase, reasons: [`Consistent, pain-free, good technique, and ${Math.round(adherence * 100)}% adherence. Ready for ${PHASE_NAMES[nextPhase]}.`] };
}
