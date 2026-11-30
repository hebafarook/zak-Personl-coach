import { describe, expect, it } from 'vitest';
import {
  adaptTemplateForToday, periodize,
  adaptAfterSession, applicableItems, buildContext, buildReport, evaluateExercise, evaluateReadiness, generateProgram,
  getExercise, ITEM_BY_ID, navyBodyFat, recordAnswer, rescheduleMissed, reviewPhase, rockportVo2, sessionState, EXERCISES,
  type AssessmentResult, type Goals, type Profile,
} from './index';

const adult: Profile = {
  name: 'Sara', dateOfBirth: '1990-05-01', category: 'adult_woman', sex: 'female', heightCm: 165, weightKg: 68, units: 'metric',
  experience: 'beginner', activityLevel: 'light', locale: 'en', trainingDays: 4, sessionMinutes: 45, access: 'gym', equipment: [], timeZone: 'UTC',
};
const youth: Profile = { ...adult, name: 'Omar', dateOfBirth: '2013-01-01', category: 'youth_athlete', sex: 'male', guardianConsent: { guardianName: 'A', guardianEmail: 'a@b.c', consentedAt: '2026-01-01' } };
const goals: Goals = { primary: 'fat_loss', focusRegions: ['glutes', 'core'] };

function answerAll(profile: Profile, program: Parameters<typeof buildContext>[1], overrides: Record<string, Record<string, unknown>> = {}) {
  const results: Record<string, AssessmentResult> = {};
  for (let guard = 0; guard < 200; guard++) {
    const ctx = buildContext(profile, program, results, goals);
    const st = sessionState(ctx, results);
    if (!st.next) return { results, ctx };
    const item = st.next;
    const values = overrides[item.id] ?? defaultValues(item.id);
    results[item.id] = recordAnswer(ctx, item, values ? 'answered' : 'skipped', values ?? {});
  }
  throw new Error('did not finish');
}

function defaultValues(id: string): Record<string, unknown> | null {
  const item = ITEM_BY_ID[id];
  if (id.startsWith('A_par_')) return { value: false };
  const v: Record<string, unknown> = {};
  for (const f of item.fields) {
    if (f.optional || f.type === 'photo') continue;
    const keys = f.sided ? [`${f.key}_left`, `${f.key}_right`] : [f.key];
    for (const k of keys) {
      if (f.type === 'number') v[k] = f.min !== undefined && f.max !== undefined ? Math.round((f.min + f.max) / 2) : 10;
      else if (f.type === 'boolean') v[k] = true;
      else if (f.type === 'choice') v[k] = f.options![0].value;
      else if (f.type === 'multi') v[k] = [f.options![f.options!.length - 1].value];
      else if (f.type === 'body_map') v[k] = ['glutes'];
      else v[k] = 'x';
    }
  }
  if (id === 'I_protocol_choice') v.value = 'talk_test';
  return v;
}

describe('exercise library', () => {
  it('has complete prescription metadata for every exercise', () => {
    for (const e of EXERCISES) {
      expect(e.technique.length, e.id).toBeGreaterThan(0);
      expect(e.breathing, e.id).toBeTruthy();
      expect(e.mistakes.length, e.id).toBeGreaterThan(0);
      expect(e.safety, e.id).toBeTruthy();
      expect(e.videoUrl).toBeNull(); // no placeholder/unlicensed links
    }
  });
});

describe('calculations', () => {
  it('only estimates when protocol conditions are satisfied', () => {
    expect(rockportVo2({ weightKg: 70, age: 30, sex: 'male', timeMinutes: 14, finishHr: 130, distanceMiles: 0.8 })).toBeNull();
    expect(rockportVo2({ weightKg: 70, age: 30, sex: 'male', timeMinutes: 14, finishHr: 130, distanceMiles: 1 })?.source).toBe('estimated');
    expect(navyBodyFat({ sex: 'female', heightCm: 165, neckCm: 32, waistCm: 75 })).toBeNull();
  });
});

describe('assessment engine', () => {
  it('resumes from the first unanswered item', () => {
    const results: Record<string, AssessmentResult> = {};
    const ctx = buildContext(adult, 'transformation_40', results, goals);
    const first = sessionState(ctx, results).next!;
    results[first.id] = recordAnswer(ctx, first, 'answered', { value: false });
    const st = sessionState(buildContext(adult, 'transformation_40', results, goals), results);
    expect(st.next!.id).not.toBe(first.id);
    expect(st.completed).toBe(1);
  });

  it('blocks exertion tests until medical clearance is confirmed', () => {
    const results: Record<string, AssessmentResult> = {};
    const ctx0 = buildContext(adult, 'general_fitness', results, goals);
    results.A_par_chest_pain = recordAnswer(ctx0, ITEM_BY_ID.A_par_chest_pain, 'answered', { value: true });
    const ctx = buildContext(adult, 'general_fitness', results, goals);
    expect(ctx.safety.status).toBe('clearance_required');
    const ids = applicableItems(ctx, results).map((i) => i.id);
    expect(ids).not.toContain('H_pushup');
    expect(ids).not.toContain('I_rockport');
    expect(ids).not.toContain('I_talk_test');
    const p = generateProgram({ profile: adult, goals, programType: 'general_fitness', report: buildReport(ctx, results), startDate: '2026-12-01' });
    expect(p.templates.every((t) => !t.sections.some((s) => s.key === 'resistance' || s.key === 'plyometric'))).toBe(true);
    expect(p.templates.some((t) => t.key.startsWith('conditioning'))).toBe(false);
    const cleared = buildContext(adult, 'general_fitness', results, goals, true);
    expect(applicableItems(cleared, results).map((i) => i.id)).toContain('H_pushup');
  });

  it('gives youth a sports pathway without body-fat estimation and requires supervision for impact tests', () => {
    const results: Record<string, AssessmentResult> = {};
    const ctx = buildContext(youth, 'youth_soccer', results, goals);
    const unsupervised = applicableItems(ctx, results).map((i) => i.id);
    expect(unsupervised).not.toContain('J_sprints');
    expect(unsupervised).not.toContain('E_landing');
    results.J_supervision = recordAnswer(ctx, ITEM_BY_ID.J_supervision, 'answered', { value: true });
    const ids = applicableItems(buildContext(youth, 'youth_soccer', results, goals), results).map((i) => i.id);
    expect(ids).toContain('J_sprints');
    expect(ids).toContain('J_soccer_skills');
    expect(ids).not.toContain('C_body_fat_measured');
    results.J_supervision = recordAnswer(ctx, ITEM_BY_ID.J_supervision, 'answered', { value: false });
    expect(applicableItems(buildContext(youth, 'youth_soccer', results, goals), results).map((i) => i.id)).not.toContain('J_sprints');
  });

  it('rejects invalid answers', () => {
    const ctx = buildContext(adult, 'general_fitness', {}, goals);
    expect(() => recordAnswer(ctx, ITEM_BY_ID.A_resting_hr, 'answered', { bpm: 400 })).toThrow();
  });
});

describe('report', () => {
  it('does not produce an overall level when key domains are missing', () => {
    const ctx = buildContext(adult, 'general_fitness', {}, goals);
    const r = buildReport(ctx, {});
    expect(r.fitnessLevel.level).toBeNull();
    expect(r.missing).toContain('movement');
  });

  it('turns compensations into corrective insights and a Phase 1 start', () => {
    const { results, ctx } = answerAll(adult, 'transformation_40', {
      E_overhead_squat: { front: ['knees_in', 'feet_turn_out'], side: ['low_back_arch'] },
      A_pain: { value: ['knee'] },
    });
    const r = buildReport(ctx, results);
    expect(r.compensationInsights.map((c) => c.compensation)).toEqual(expect.arrayContaining(['knees_in', 'low_back_arch']));
    expect(r.startingPhase).toBe(1);
    expect(r.limitations.painAreas).toContain('knee');
    expect(r.bodyMap.find((b) => b.region === 'knee')?.severity).toBe('attention');
  });
});

describe('programming', () => {
  it('generates a 40-day program with milestones and photo days, avoiding painful areas', () => {
    const { results, ctx } = answerAll(adult, 'transformation_40', { A_pain: { value: ['knee'] }, E_overhead_squat: { front: ['knees_in'], side: ['none'] } });
    const report = buildReport(ctx, results);
    const p = generateProgram({ profile: adult, goals, programType: 'transformation_40', report, startDate: '2026-12-01' });
    expect(p.lengthDays).toBe(40);
    expect(p.schedule.filter((d) => d.milestone).map((d) => d.day)).toEqual([1, 14, 21, 35, 40]);
    expect(p.schedule.filter((d) => d.photoDay).map((d) => d.day)).toEqual([1, 21, 40]);
    const all = p.templates.flatMap((t) => t.sections.flatMap((s) => s.items.map((i) => getExercise(i.exerciseId))));
    expect(all.some((e) => e.stresses.includes('knee'))).toBe(false);
    expect(p.templates[0].sections.map((s) => s.key)).toEqual(expect.arrayContaining(['warmup', 'foam_roll', 'activation', 'core', 'cooldown']));
    expect(p.phase).toBe(1);
    const warm = p.templates[0].sections.find((s) => s.key === 'warmup')!.items[0];
    expect(warm.timed && warm.reps).toBe(300);
  });

  it('periodizes a program into macro blocks from the assessment phase and weekly microcycles', () => {
    const { results, ctx } = answerAll(adult, 'transformation_40');
    const p = generateProgram({ profile: adult, goals, programType: 'transformation_40', report: buildReport(ctx, results), startDate: '2026-12-01' });
    const per = periodize(p, { goal: 'muscle_gain', youth: false });
    expect(per.macro[0]).toMatchObject({ phase: p.phase, status: 'current', startDate: '2026-12-01', weeks: 6 });
    expect(per.macro.map((m) => m.phase).slice(0, 3)).toEqual([1, 2, 3]);
    expect(per.totalWeeks).toBeGreaterThanOrEqual(16);
    expect(per.micro).toHaveLength(6);
    expect(per.micro.flatMap((w) => w.days)).toHaveLength(40);
    expect(per.micro.map((w) => w.kind)).toEqual(['intro', 'build', 'overload', 'build', 'overload', 'deload']);
    expect(per.macro[1].startDate).toBe('2027-01-10');
    expect(periodize(p, { goal: 'sports_performance', youth: true }).targetPhase).toBe(3);
    const pending = periodize({ ...p, clearanceRequired: true }, { goal: 'muscle_gain', youth: false });
    expect(pending.micro.every((w) => w.kind === 'clearance' && w.volumePct <= 100)).toBe(true);
  });

  it('counts substitute pain in phase review without adapting it or counting it as a slot', () => {
    const { results, ctx } = answerAll(adult, 'general_fitness');
    const p = generateProgram({ profile: adult, goals, programType: 'general_fitness', report: buildReport(ctx, results), startDate: '2026-12-01' });
    const t = p.templates[0];
    const item = t.sections.flatMap((s) => s.items).find((i) => !i.timed)!;
    const base = { exerciseId: item.exerciseId, prescribed: item, sets: [{ reps: item.reps }], status: 'full' as const };
    const s = { templateKey: t.key, date: p.startDate, exercises: [{ ...base, replacedWith: 'x' }, { ...base, exerciseId: 'x', substituteFor: item.exerciseId, painReported: true }] };
    expect(reviewPhase(p, [s], goals, { isYouth: false }).reasons.join(' ')).toMatch(/Pain was reported in 1 /);
    const a = adaptAfterSession(p, s);
    expect(a.adjustments.filter((x) => x.exerciseId).map((x) => x.exerciseId)).toEqual([item.exerciseId]);
    expect(a.adjustments.some((x) => x.type === 'add_recovery')).toBe(false);
  });

  it('adapts today without duplicates and strips resistance on recovery days', () => {
    const { results, ctx } = answerAll(adult, 'general_fitness');
    const p = generateProgram({ profile: adult, goals, programType: 'general_fitness', report: buildReport(ctx, results), startDate: '2026-12-01' });
    const eq = [...adult.equipment, 'bodyweight'] as typeof adult.equipment;
    for (const t of p.templates) {
      const a = adaptTemplateForToday(t, { multiplier: 1, avoidAreas: ['ankle', 'knee', 'lower_back', 'shoulder'], equipment: eq, phase: p.phase });
      const ids = a.template.sections.flatMap((s) => s.items.map((i) => i.exerciseId));
      expect(new Set(ids).size).toBe(ids.length);
      const r = adaptTemplateForToday(t, { multiplier: 0.5, avoidAreas: [], equipment: eq, phase: p.phase, recoveryOnly: true });
      expect(r.template.sections.map((s) => s.key)).not.toEqual(expect.arrayContaining(['resistance']));
      expect(r.template.sections.every((s) => !['resistance', 'plyometric', 'speed_agility', 'cardio', 'core'].includes(s.key))).toBe(true);
    }
  });

  it('respects home equipment', () => {
    const home: Profile = { ...adult, access: 'home', equipment: ['bands'] };
    const { results, ctx } = answerAll(home, 'home');
    const p = generateProgram({ profile: home, goals, programType: 'home', report: buildReport(ctx, results), startDate: '2026-12-01' });
    for (const t of p.templates) for (const s of t.sections) for (const i of s.items) {
      expect(getExercise(i.exerciseId).equipment.every((q) => q === 'bodyweight' || q === 'bands'), i.exerciseId).toBe(true);
    }
  });

  it('never gives youth phase 4+ or fat-loss cardio', () => {
    const { results, ctx } = answerAll(youth, 'youth_soccer');
    const report = buildReport(ctx, results);
    const p = generateProgram({ profile: youth, goals, programType: 'youth_soccer', report, startDate: '2026-12-01', phaseOverride: 5 });
    expect(p.phase).toBeLessThanOrEqual(3);
    expect(p.rationale.join(' ')).toMatch(/not weight loss/);
  });
});

describe('readiness', () => {
  it('routes severe pain to professional evaluation', () => {
    expect(evaluateReadiness({ sleepHours: 8, energy: 8, soreness: 1, stress: 2, feelsReady: true, pain: { present: true, areas: ['knee'], severity: 8 } }).decision).toBe('professional_evaluation');
    expect(evaluateReadiness({ sleepHours: 8, energy: 8, soreness: 1, stress: 2, feelsReady: true, pain: { present: false } }).decision).toBe('normal');
    expect(evaluateReadiness({ sleepHours: 4, energy: 2, soreness: 8, stress: 9, feelsReady: false, pain: { present: false } }).intensityMultiplier).toBeLessThan(0.5);
  });
});

describe('adaptive engine', () => {
  const prescribed = { exerciseId: 'res_leg_press', sets: 3, reps: 12, repRange: [8, 12] as [number, number], timed: false, tempo: '2/0/2', restSec: 60, intensity: '', loadKg: 80, loadGuidance: '' };
  const sets = (reps: number, rpe: number, pain = false) => Array.from({ length: 3 }, () => ({ reps, loadKg: 80, rpe, pain }));

  it('increases load conservatively when all sets are completed easily', () => {
    const r = evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 7), status: 'full', technique: 'good' }, {});
    expect(r.adjustment.type).toBe('increase_load');
    expect(r.next.loadKg).toBeGreaterThan(80);
    expect(r.next.loadKg!).toBeLessThanOrEqual(85);
  });
  it('never increases with pain, poor technique, or low recovery', () => {
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 6, true), status: 'full' }, {}).next.loadKg).toBeLessThan(80);
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 6), status: 'full', technique: 'poor' }, {}).next.loadKg).toBeLessThanOrEqual(80);
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 6), status: 'full' }, { readinessScore: 30 }).adjustment.type).toBe('maintain');
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 6), status: 'full', replacedWith: 'res_goblet_squat' }, {}).adjustment.type).toBe('maintain');
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(12, 6).map(({ rpe: _r, ...s }) => s), status: 'full' }, {}).adjustment.type).toBe('maintain');
    expect(evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: [], status: 'full', replacedWith: 'res_goblet_squat', painReported: true }, {}).adjustment.type).not.toBe('maintain');
  });
  it('reduces load after missed reps and every adjustment has a reason', () => {
    const r = evaluateExercise({ exerciseId: 'res_leg_press', prescribed, sets: sets(5, 10), status: 'partial' }, {});
    expect(r.adjustment.type).toBe('reduce_load');
    expect(r.adjustment.reason.length).toBeGreaterThan(10);
  });
  it('produces a new program version and reschedules missed sessions without doubling', () => {
    const { results, ctx } = answerAll(adult, 'gym');
    const p = generateProgram({ profile: adult, goals, programType: 'gym', report: buildReport(ctx, results), startDate: '2026-12-01' });
    const first = p.schedule.find((d) => d.type === 'workout')!;
    const tpl = p.templates.find((t) => t.key === first.templateKey)!;
    const item = tpl.sections.find((s) => s.key === 'resistance')!.items[0];
    const res = adaptAfterSession(p, { templateKey: tpl.key, date: first.date, exercises: [{ exerciseId: item.exerciseId, prescribed: item, sets: Array.from({ length: item.sets }, () => ({ reps: item.reps, loadKg: item.loadKg ?? 10, rpe: 6 })), status: 'full', technique: 'good' }] });
    expect(res.adjustments.length).toBe(1);
    expect(p.templates).not.toBe(res.program.templates);
    const later = p.schedule.filter((d) => d.type === 'workout')[2].date;
    const rs = rescheduleMissed(p, later, new Set());
    const workoutsPerDay = rs.program.schedule.filter((d) => d.date === later && d.type === 'workout').length;
    expect(workoutsPerDay).toBeLessThanOrEqual(1);
    expect(rs.adjustments.some((a) => a.type === 'reschedule')).toBe(true);
    const review = reviewPhase(p, [], goals, { isYouth: false });
    expect(review.recommendation).not.toBe('advance');
  });
});
