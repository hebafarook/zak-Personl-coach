import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  adaptAfterSession, adaptTemplateForToday, ageFromDob, AssessmentValidationError, buildContext, buildReport, categoryIntro,
  CATEGORIES, epley1RM, evaluateReadiness, EXERCISES, generateProgram, getExercise, GYM_EQUIPMENT, isMinor, ITEM_BY_ID,
  mifflinStJeor, periodize, weekOf, recordAnswer, rescheduleMissed, reviewPhase, searchExercises, sessionState, youthGuard,
  type AssessmentItem, type AssessmentResult, type CheckIn, type Equipment, type Exercise, type ExerciseLog, type Goals,
  type Profile, type Program, type ProgramType, type SessionLog,
} from '@zak/engine';
import { checkPassword, hashPassword, requireAuth, requireRole, signToken, type AuthUser } from './auth';
import { coach, type CoachContext } from './coach';
import { gymCoach, type GymContext } from './gymCoach';
import { one, q, tx } from './db';
import { photoReader, type PlannedItem } from './vision';

const EQUIPMENT = ['bodyweight', 'dumbbells', 'barbell', 'bands', 'cable', 'machines', 'smith', 'kettlebell', 'stability_ball', 'foam_roller', 'bench', 'pullup_bar', 'box', 'treadmill', 'bike', 'elliptical', 'rower', 'cones', 'soccer_ball'] as const;
const MUSCLES = ['neck', 'chest', 'upper_back', 'lats', 'shoulders', 'biceps', 'triceps', 'forearms', 'core', 'obliques', 'lower_back', 'glutes', 'hip_flexors', 'adductors', 'abductors', 'quads', 'hamstrings', 'calves', 'tibialis', 'full_body', 'cardio'] as const;
const PROGRAMS = ['transformation_40', 'women_sculpt', 'men_muscle', 'fat_loss_preserve', 'general_fitness', 'corrective', 'strength_conditioning', 'sports_performance', 'youth_soccer', 'over_40', 'over_50', 'home', 'gym', 'mobility', 'beginner', 'custom'] as const;
const GOALS = ['fat_loss', 'muscle_gain', 'recomposition', 'strength', 'endurance', 'mobility', 'posture', 'sports_performance', 'general_health'] as const;
const PAIN = ['knee', 'low_back', 'shoulder', 'wrist', 'hip', 'ankle', 'neck'] as const;
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const ProfileSchema = z.object({
  name: z.string().min(1).max(80),
  dateOfBirth: isoDate,
  category: z.enum(['adult_woman', 'adult_man', 'youth_athlete']),
  sex: z.enum(['female', 'male']).optional(),
  heightCm: z.number().min(90).max(250),
  weightKg: z.number().min(20).max(350),
  units: z.enum(['metric', 'imperial']),
  experience: z.enum(['none', 'beginner', 'intermediate', 'advanced']),
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'very_active']),
  occupation: z.string().max(80).optional(),
  locale: z.enum(['en', 'ar']),
  trainingDays: z.number().int().min(2).max(6),
  sessionMinutes: z.number().int().min(15).max(120),
  access: z.enum(['gym', 'home', 'both']),
  equipment: z.array(z.enum(EQUIPMENT)),
  coachVoice: z.string().max(40).optional(),
  timeZone: z.string().max(60),
  guardianConsent: z.object({ guardianName: z.string().min(1), guardianEmail: z.string().email(), consentedAt: z.string() }).nullable().optional(),
});
const GoalsSchema = z.object({
  programType: z.enum(PROGRAMS),
  goals: z.object({
    primary: z.enum(GOALS), secondary: z.enum(GOALS).optional(), focusRegions: z.array(z.enum(MUSCLES)).max(6),
    timelineWeeks: z.number().int().min(1).max(104).optional(), enjoys: z.array(z.string()).optional(), barriers: z.array(z.string()).optional(),
  }),
});
const CheckInSchema = z.object({
  date: isoDate.optional(),
  sleepHours: z.number().min(0).max(16), energy: z.number().int().min(1).max(10), soreness: z.number().int().min(0).max(10),
  stress: z.number().int().min(1).max(10), feelsReady: z.boolean(),
  pain: z.object({ present: z.boolean(), areas: z.array(z.enum(PAIN)).optional(), severity: z.number().int().min(0).max(10).optional() }),
});
const SetSchema = z.object({
  exerciseId: z.string(), setNumber: z.number().int().min(1).max(20), reps: z.number().int().min(0).max(200),
  seconds: z.number().int().min(0).max(3600).optional(), loadKg: z.number().min(0).max(1000).nullable().optional(),
  rpe: z.number().min(1).max(10).optional(), rir: z.number().int().min(0).max(10).optional(), pain: z.boolean().optional(), notes: z.string().max(500).optional(),
});

class HttpError extends Error { constructor(public status: number, message: string, public details?: unknown) { super(message); } }
const wrap = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);
const uid = (req: Request) => req.user!.id;
const todayIso = (tz?: string) => new Date().toLocaleDateString('en-CA', { timeZone: tz || 'UTC' });

export function replacementGuidance(sub: { equipment: Equipment[] }, item: { timed?: boolean }): string {
  if (item.timed) return 'Replacement — same time, controlled form.';
  if (sub.equipment.every((e) => e === 'bodyweight')) return 'Replacement — bodyweight, stop with 2–3 reps in reserve.';
  return 'Replacement — choose a load that leaves 2–3 reps in reserve.';
}

export function effectiveEquipment(p: Profile): Equipment[] {
  const set = new Set<Equipment>(['bodyweight', ...p.equipment]);
  if (p.access !== 'home') GYM_EQUIPMENT.forEach((e) => set.add(e));
  return [...set];
}

function serializeItem(i: AssessmentItem) {
  const { appliesTo, interpret, ...rest } = i;
  return rest;
}

function exerciseView(e: Exercise, media?: { video_url: string | null; captions_url: string | null }) {
  return { ...e, videoUrl: media?.video_url ?? e.videoUrl, captionsUrl: media?.captions_url ?? e.captionsUrl };
}

async function loadProfile(userId: string) {
  const row = await one<{ data: Profile; goals: Goals | null; program_type: ProgramType | null }>('SELECT data, goals, program_type FROM profiles WHERE user_id=$1', [userId]);
  if (!row) throw new HttpError(409, 'profile_required');
  return row;
}

async function currentResults(sessionId: string): Promise<Record<string, AssessmentResult>> {
  const rows = await q<{ item_id: string; result: AssessmentResult }>(
    'SELECT DISTINCT ON (item_id) item_id, result FROM assessment_results WHERE session_id=$1 ORDER BY item_id, attempt DESC', [sessionId]);
  return Object.fromEntries(rows.map((r) => [r.item_id, r.result]));
}

async function activeProgram(userId: string) {
  return one<{ id: string; version: number; program: Program; reason: string; created_at: string }>('SELECT id, version, program, reason, created_at FROM program_versions WHERE user_id=$1 AND is_active', [userId]);
}

async function assessmentView(sessionId: string, userId: string) {
  const s = await one('SELECT * FROM assessment_sessions WHERE id=$1 AND user_id=$2', [sessionId, userId]);
  if (!s) throw new HttpError(404, 'not_found');
  const { data: profile, goals } = await loadProfile(userId);
  const results = await currentResults(sessionId);
  const ctx = buildContext(profile, s.program_type, results, goals ?? undefined, s.clearance_confirmed);
  const st = sessionState(ctx, results);
  const prevCat = st.next ? Object.values(results).length === 0 || !Object.keys(results).some((k) => ITEM_BY_ID[k]?.category === st.next!.category) : false;
  return {
    id: s.id, status: s.status, programType: s.program_type, clearanceConfirmed: s.clearance_confirmed,
    total: st.total, completed: st.completed, done: st.done, safety: st.safety, categories: st.categories,
    next: st.next ? serializeItem(st.next) : null,
    categoryIntro: st.next && prevCat ? categoryIntro(st.next.category) : null,
    previous: st.next && results[st.next.id] ? results[st.next.id] : null,
    results,
  };
}

function nutritionTarget(p: Profile, goals: Goals | null) {
  const age = ageFromDob(p.dateOfBirth);
  if (!p.sex) return null;
  if (isMinor(p)) return { calories: null, proteinG: null, note: 'Young athletes get fuelling guidance, not calorie targets. A parent or dietitian should guide specific plans.' };
  const bmr = mifflinStJeor({ weightKg: p.weightKg, heightCm: p.heightCm, age, sex: p.sex });
  if (!bmr) return null;
  const factor = { sedentary: 1.2, light: 1.375, moderate: 1.55, very_active: 1.725 }[p.activityLevel];
  const delta = goals?.primary === 'fat_loss' ? -400 : goals?.primary === 'muscle_gain' ? 250 : 0;
  const calories = Math.round((bmr.value * factor + delta) / 10) * 10;
  const proteinG = Math.round(p.weightKg * (goals?.primary === 'muscle_gain' || goals?.primary === 'fat_loss' ? 1.8 : 1.4));
  return { calories, proteinG, waterL: Math.round(p.weightKg * 0.033 * 10) / 10, note: 'Estimated from Mifflin-St Jeor and your activity level; adjusted from your weekly trend.' };
}

async function todayPayload(userId: string, date: string) {
  const { data: profile, goals } = await loadProfile(userId);
  const pv = await activeProgram(userId);
  if (!pv) return { date, program: null };
  const program = pv.program;
  const day = program.schedule.find((d) => d.date === date) ?? null;
  const checkin = await one<{ data: CheckIn; result: ReturnType<typeof evaluateReadiness> }>('SELECT data, result FROM checkins WHERE user_id=$1 AND date=$2', [userId, date]);
  const workout = await one('SELECT id, status, plan, changes, template_key FROM workouts WHERE user_id=$1 AND date=$2', [userId, date]);
  const confirmed = await q<{ date: string }>("SELECT to_char(date,'YYYY-MM-DD') AS date FROM workouts WHERE user_id=$1 AND status='confirmed'", [userId]);
  const plannedSoFar = program.schedule.filter((d) => d.type === 'workout' && d.date <= date).length;
  const nextMilestone = program.schedule.find((d) => d.milestone && d.date >= date) ?? null;
  let template = day?.templateKey ? program.templates.find((t) => t.key === day.templateKey) ?? null : null;
  let changes: string[] = [];
  const week = weekOf(program, date);
  if (workout) { template = workout.plan; changes = workout.changes; }
  else if (template && (checkin || (week && week.volumePct < 100))) {
    const adapted = adaptTemplateForToday(template, {
      multiplier: checkin?.result.intensityMultiplier ?? 1, avoidAreas: checkin?.result.avoidAreas ?? [], equipment: effectiveEquipment(profile), phase: program.phase,
      recoveryOnly: !!checkin && ['mobility', 'active_recovery'].includes(checkin.result.decision), week: week ?? undefined,
    });
    template = adapted.template; changes = adapted.changes;
  }
  const blocked = checkin && ['rest', 'professional_evaluation'].includes(checkin.result.decision);
  const logs = workout ? await q<{ exercise_id: string; status: string }>('SELECT exercise_id, status FROM exercise_logs WHERE workout_id=$1', [workout.id]) : [];
  const named = template ? { ...template, sections: template.sections.map((s: any) => ({ ...s, items: s.items.map((i: any) => ({ ...i, name: EXERCISES.some((e) => e.id === i.exerciseId) ? getExercise(i.exerciseId).name : i.exerciseId })) })) } : null;
  return {
    date, dayNumber: day?.day ?? null, dayType: day?.type ?? null, lengthDays: program.lengthDays,
    phase: program.phase, phaseName: program.phaseName, programType: program.programType, version: pv.version,
    week, milestone: day?.milestone ?? null, photoDay: !!day?.photoDay, nextMilestone,
    readiness: checkin?.result ?? null, needsCheckIn: !checkin,
    template: blocked ? null : named, changes, blockedReason: blocked ? checkin!.result.reasons.join(' ') : null,
    workout: workout ? { id: workout.id, status: workout.status, exercises: Object.fromEntries(logs.map((l) => [l.exercise_id, l.status])) } : null,
    completion: { confirmed: confirmed.length, planned: plannedSoFar, pct: plannedSoFar ? Math.round((confirmed.length / plannedSoFar) * 100) : 0 },
    nutrition: nutritionTarget(profile, goals),
    recovery: checkin?.result.decision === 'normal' ? 'Cool down fully and aim for 7–9 hours of sleep.' : checkin ? checkin.result.reasons.join(' ') : 'Complete your check-in so ZAK can tune today\'s session.',
  };
}

export function createApp() {
  const app = express();
  app.use(cors());
  const smallJson = express.json({ limit: '1mb' });
  app.use((req, res, next) => (req.path.endsWith('/photo') ? next() : smallJson(req, res, next)));

  app.get('/health', (_req, res) => res.json({ ok: true }));

  // ---------- Auth ----------
  const Creds = z.object({ email: z.string().email().transform((s) => s.toLowerCase()), password: z.string().min(8).refine((p) => Buffer.byteLength(p, 'utf8') <= 72, 'password_too_long') });
  app.post('/auth/register', wrap(async (req, res) => {
    const { email, password } = Creds.parse(req.body);
    const exists = await one('SELECT 1 FROM users WHERE email=$1', [email]);
    if (exists) throw new HttpError(409, 'email_taken');
    const u = await one<AuthUser>('INSERT INTO users(email, password_hash) VALUES ($1,$2) RETURNING id, email, role', [email, await hashPassword(password)]);
    res.status(201).json({ token: signToken(u!), user: u });
  }));
  app.post('/auth/login', wrap(async (req, res) => {
    const { email, password } = Creds.parse(req.body);
    const u = await one('SELECT id, email, role, password_hash FROM users WHERE email=$1', [email]);
    if (!u?.password_hash || !(await checkPassword(password, u.password_hash))) throw new HttpError(401, 'invalid_credentials');
    const user: AuthUser = { id: u.id, email: u.email, role: u.role };
    res.json({ token: signToken(user), user });
  }));
  // Apple / Google sign-in require provider credentials; the routes exist so clients can wire them later.
  app.post('/auth/:provider(apple|google)', (_req, res) => res.status(501).json({ error: 'provider_not_configured' }));

  // ---------- Exercise library (public) ----------
  app.get('/exercises', wrap(async (req, res) => {
    const media = await q('SELECT * FROM exercise_media');
    const byId = Object.fromEntries(media.map((m) => [m.exercise_id, m]));
    const list = searchExercises({
      q: req.query.q as string | undefined, category: req.query.category as any, muscle: req.query.muscle as any,
      equipment: req.query.equipment as any, difficulty: req.query.difficulty ? Number(req.query.difficulty) : undefined,
    });
    res.json(list.map((e) => exerciseView(e, byId[e.id])));
  }));
  app.get('/exercises/:id', wrap(async (req, res) => {
    const e = EXERCISES.find((x) => x.id === req.params.id);
    if (!e) throw new HttpError(404, 'not_found');
    res.json(exerciseView(e, await one('SELECT * FROM exercise_media WHERE exercise_id=$1', [e.id])));
  }));

  app.use(requireAuth);

  app.get('/me', wrap(async (req, res) => {
    const p = await one('SELECT data, goals, program_type FROM profiles WHERE user_id=$1', [uid(req)]);
    const pv = await activeProgram(uid(req));
    const a = await one("SELECT id, status FROM assessment_sessions WHERE user_id=$1 ORDER BY started_at DESC LIMIT 1", [uid(req)]);
    res.json({ user: req.user, profile: p?.data ?? null, goals: p?.goals ?? null, programType: p?.program_type ?? null, isMinor: p ? isMinor(p.data) : null, assessment: a ?? null, hasProgram: !!pv });
  }));

  // ---------- Profile & goals ----------
  app.put('/profile', wrap(async (req, res) => {
    const profile = ProfileSchema.parse(req.body) as Profile;
    const minor = isMinor(profile);
    if (minor && profile.category !== 'youth_athlete') throw new HttpError(422, 'minor_must_use_youth_pathway');
    if (!minor && profile.category === 'youth_athlete' && ageFromDob(profile.dateOfBirth) >= 18) profile.category = profile.sex === 'male' ? 'adult_man' : 'adult_woman';
    await tx(async (c) => {
      const before = await c.query('SELECT data FROM profiles WHERE user_id=$1', [uid(req)]);
      await c.query(`INSERT INTO profiles(user_id, data) VALUES ($1,$2) ON CONFLICT (user_id) DO UPDATE SET data=EXCLUDED.data, updated_at=now()`, [uid(req), profile]);
      if (profile.guardianConsent && !before.rows[0]?.data?.guardianConsent) {
        await c.query('INSERT INTO consents(user_id, kind, granted, details) VALUES ($1,$2,true,$3)', [uid(req), 'guardian', profile.guardianConsent]);
      }
      await c.query('INSERT INTO audit_log(user_id, entity, entity_id, action, before, after) VALUES ($1,$2,$6,$3,$4,$5)', [uid(req), 'profile', before.rowCount ? 'update' : 'create', before.rows[0]?.data ?? null, profile, uid(req)]);
    });
    res.json({ profile, isMinor: minor, guard: youthGuard(profile) });
  }));
  app.put('/goals', wrap(async (req, res) => {
    const { goals, programType } = GoalsSchema.parse(req.body);
    const { data: profile } = await loadProfile(uid(req));
    const minor = isMinor(profile);
    if (minor && ['fat_loss_preserve', 'transformation_40', 'women_sculpt', 'men_muscle', 'over_40', 'over_50'].includes(programType)) {
      throw new HttpError(422, 'program_not_available_for_youth');
    }
    const g: Goals = minor && goals.primary === 'fat_loss' ? { ...goals, primary: 'general_health' } : goals;
    await q('UPDATE profiles SET goals=$2, program_type=$3, updated_at=now() WHERE user_id=$1', [uid(req), g, programType]);
    res.json({ goals: g, programType, note: g !== goals ? 'Youth goals focus on health and performance, not weight loss.' : undefined });
  }));

  // ---------- Assessment ----------
  app.post('/assessments', wrap(async (req, res) => {
    const { data: profile, program_type } = await loadProfile(uid(req));
    if (!program_type) throw new HttpError(409, 'goals_required');
    const guard = youthGuard(profile);
    if (!guard.allowed) throw new HttpError(403, 'guardian_consent_required', guard.reason);
    let s = await one("SELECT id FROM assessment_sessions WHERE user_id=$1 AND status='in_progress'", [uid(req)]);
    if (!s) s = await one('INSERT INTO assessment_sessions(user_id, program_type) VALUES ($1,$2) RETURNING id', [uid(req), program_type]);
    res.json(await assessmentView(s.id, uid(req)));
  }));
  app.get('/assessments/:id', wrap(async (req, res) => res.json(await assessmentView(req.params.id, uid(req)))));
  app.post('/assessments/:id/answers', wrap(async (req, res) => {
    const body = z.object({
      itemId: z.string(), status: z.enum(['answered', 'skipped', 'unable']), values: z.record(z.unknown()).default({}),
      source: z.enum(['self_reported', 'measured', 'observed']).optional(), mediaUrls: z.array(z.string().url()).max(5).optional(),
    }).parse(req.body);
    const s = await one("SELECT * FROM assessment_sessions WHERE id=$1 AND user_id=$2", [req.params.id, uid(req)]);
    if (!s) throw new HttpError(404, 'not_found');
    if (s.status !== 'in_progress') throw new HttpError(409, 'assessment_closed');
    const item = ITEM_BY_ID[body.itemId];
    if (!item) throw new HttpError(422, 'unknown_item');
    const { data: profile, goals } = await loadProfile(uid(req));
    const results = await currentResults(s.id);
    const ctx = buildContext(profile, s.program_type, results, goals ?? undefined, s.clearance_confirmed);
    const result = recordAnswer(ctx, item, body.status, body.values, results[item.id], { source: body.source, mediaUrls: body.mediaUrls });
    await q('INSERT INTO assessment_results(session_id, item_id, attempt, result) VALUES ($1,$2,$3,$4)', [s.id, item.id, result.attempt, result]);
    res.json({ result, state: await assessmentView(s.id, uid(req)) });
  }));
  app.post('/assessments/:id/clearance', wrap(async (req, res) => {
    const { confirmed } = z.object({ confirmed: z.boolean() }).parse(req.body);
    await q('UPDATE assessment_sessions SET clearance_confirmed=$3 WHERE id=$1 AND user_id=$2', [req.params.id, uid(req), confirmed]);
    await q('INSERT INTO consents(user_id, kind, granted) VALUES ($1,$2,$3)', [uid(req), 'medical_clearance', confirmed]);
    res.json(await assessmentView(req.params.id, uid(req)));
  }));
  app.post('/assessments/:id/complete', wrap(async (req, res) => {
    const startDate = isoDate.optional().parse(req.body?.startDate);
    const s = await one('SELECT * FROM assessment_sessions WHERE id=$1 AND user_id=$2', [req.params.id, uid(req)]);
    if (!s) throw new HttpError(404, 'not_found');
    const { data: profile, goals } = await loadProfile(uid(req));
    if (!goals) throw new HttpError(409, 'goals_required');
    const results = await currentResults(s.id);
    const ctx = buildContext(profile, s.program_type, results, goals, s.clearance_confirmed);
    const report = buildReport(ctx, results);
    const program = generateProgram({ profile: { ...profile, equipment: effectiveEquipment(profile) }, goals, programType: s.program_type, report, startDate: startDate ?? todayIso(profile.timeZone) });
    const out = await tx(async (c) => {
      await c.query("UPDATE assessment_sessions SET status='completed', completed_at=now() WHERE id=$1", [s.id]);
      const r = await c.query('INSERT INTO assessment_reports(user_id, session_id, report) VALUES ($1,$2,$3) RETURNING id', [uid(req), s.id, report]);
      const prev = await c.query('SELECT max(version) AS v FROM program_versions WHERE user_id=$1', [uid(req)]);
      const version = (prev.rows[0].v ?? 0) + 1;
      await c.query('UPDATE program_versions SET is_active=false WHERE user_id=$1 AND is_active', [uid(req)]);
      await c.query('INSERT INTO program_versions(user_id, version, program, reason) VALUES ($1,$2,$3,$4)', [uid(req), version, program, version === 1 ? 'Initial program from assessment' : 'New program from reassessment']);
      return { reportId: r.rows[0].id, version };
    });
    res.json({ ...out, report, program });
  }));
  app.get('/reports/latest', wrap(async (req, res) => {
    const r = await one('SELECT id, report, created_at FROM assessment_reports WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [uid(req)]);
    if (!r) throw new HttpError(404, 'not_found');
    res.json(r);
  }));
  app.get('/assessment/catalog', (_req, res) => res.json({ categories: CATEGORIES }));

  // ---------- Program ----------
  app.get('/program', wrap(async (req, res) => {
    const pv = await activeProgram(uid(req));
    if (!pv) throw new HttpError(404, 'no_program');
    const { data: profile, goals } = await loadProfile(uid(req));
    const r = await one<{ report: { generatedAt: string; startingPhase: number; fitnessLevel: unknown; phaseReasons: string[]; improvementAreas: string[]; derived: unknown[] } }>(
      'SELECT report FROM assessment_reports WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [uid(req)]);
    const baseline = r ? { date: r.report.generatedAt, startingPhase: r.report.startingPhase, fitnessLevel: r.report.fitnessLevel, reasons: r.report.phaseReasons, improvementAreas: r.report.improvementAreas, derived: r.report.derived } : null;
    res.json({ ...pv, periodization: periodize(pv.program, { goal: goals?.primary ?? 'general_health', youth: isMinor(profile) }), baseline });
  }));
  app.get('/program/versions', wrap(async (req, res) => {
    res.json(await q('SELECT version, reason, is_active, created_at FROM program_versions WHERE user_id=$1 ORDER BY version DESC', [uid(req)]));
  }));
  app.get('/program/adjustments', wrap(async (req, res) => {
    res.json(await q('SELECT from_version, to_version, workout_id, adjustment, created_at FROM program_adjustments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 100', [uid(req)]));
  }));
  app.post('/program/review', wrap(async (req, res) => {
    const { data: profile, goals } = await loadProfile(uid(req));
    const pv = await activeProgram(uid(req));
    if (!pv || !goals) throw new HttpError(404, 'no_program');
    const sessions = await sessionLogs(uid(req), pv.program.startDate);
    res.json(reviewPhase(pv.program, sessions, goals, { isYouth: isMinor(profile) }));
  }));
  app.post('/program/reschedule', wrap(async (req, res) => {
    const pv = await activeProgram(uid(req));
    if (!pv) throw new HttpError(404, 'no_program');
    const { data: profile } = await loadProfile(uid(req));
    const done = await q<{ date: string }>("SELECT to_char(date,'YYYY-MM-DD') AS date FROM workouts WHERE user_id=$1 AND status='confirmed'", [uid(req)]);
    const r = rescheduleMissed(pv.program, todayIso(profile.timeZone), new Set(done.map((d) => d.date)));
    if (!r.adjustments.length) return res.json({ changed: false, adjustments: [] });
    const version = await saveVersion(uid(req), pv.version, r.program, 'Rescheduled missed workout', r.adjustments, null);
    res.json({ changed: true, version, adjustments: r.adjustments });
  }));

  // ---------- Readiness ----------
  app.post('/checkins', wrap(async (req, res) => {
    const body = CheckInSchema.parse(req.body);
    const { data: profile } = await loadProfile(uid(req));
    const date = body.date ?? todayIso(profile.timeZone);
    const { date: _d, ...data } = body;
    const result = evaluateReadiness(data);
    await q(`INSERT INTO checkins(user_id, date, data, result) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, date) DO UPDATE SET data=EXCLUDED.data, result=EXCLUDED.result`, [uid(req), date, data, result]);
    res.json({ date, result });
  }));

  // ---------- Today & workouts ----------
  app.get('/today', wrap(async (req, res) => {
    const { data: profile } = await loadProfile(uid(req));
    const date = isoDate.optional().parse(req.query.date) ?? todayIso(profile.timeZone);
    res.json(await todayPayload(uid(req), date));
  }));

  app.post('/workouts', wrap(async (req, res) => {
    const { data: profile } = await loadProfile(uid(req));
    const date = isoDate.optional().parse(req.body?.date) ?? todayIso(profile.timeZone);
    const existing = await one('SELECT * FROM workouts WHERE user_id=$1 AND date=$2', [uid(req), date]);
    const t = await todayPayload(uid(req), date);
    if (existing && (existing.status === 'confirmed' || !t.blockedReason)) return res.json(existing);
    if (!t.template) throw new HttpError(409, t.blockedReason ? 'not_cleared_today' : 'no_workout_today', t.blockedReason);
    const pv = await activeProgram(uid(req));
    const w = await one(`INSERT INTO workouts(user_id, date, program_version, template_key, plan, changes) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT (user_id, date) DO UPDATE SET date=EXCLUDED.date RETURNING *`, [uid(req), date, pv!.version, t.template.key, t.template, JSON.stringify(t.changes)]);
    res.status(201).json(w);
  }));

  async function ownWorkout(req: Request) {
    const w = await one('SELECT * FROM workouts WHERE id=$1 AND user_id=$2', [req.params.id, uid(req)]);
    if (!w) throw new HttpError(404, 'not_found');
    return w;
  }

  app.get('/workouts/:id', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    if (w.status !== 'confirmed') {
      const ci = await one<{ result: ReturnType<typeof evaluateReadiness> }>('SELECT result FROM checkins WHERE user_id=$1 AND date=$2', [uid(req), w.date]);
      if (ci && ['rest', 'professional_evaluation'].includes(ci.result.decision)) throw new HttpError(409, 'not_cleared_today', ci.result.reasons.join(' '));
    }
    const sets = await q('SELECT * FROM set_logs WHERE workout_id=$1 ORDER BY exercise_id, set_number', [w.id]);
    const exercises = await q('SELECT * FROM exercise_logs WHERE workout_id=$1', [w.id]);
    const ids: string[] = w.plan.sections.flatMap((s: any) => s.items.map((i: any) => i.exerciseId));
    const previous = await q(`SELECT DISTINCT ON (s.exercise_id) s.exercise_id, s.reps, s.load_kg, w.date FROM set_logs s JOIN workouts w ON w.id=s.workout_id
      WHERE w.user_id=$1 AND w.status='confirmed' AND w.id<>$2 AND s.exercise_id = ANY($3) ORDER BY s.exercise_id, w.date DESC, s.load_kg DESC NULLS LAST`, [uid(req), w.id, ids]);
    res.json({ ...w, sets, exercises, previous: Object.fromEntries(previous.map((p) => [p.exercise_id, p])) });
  }));

  // Upsert a set. After confirmation, edits are corrections and are audited.
  const MAX_PHOTOS_PER_WORKOUT = 5;
  // The stored type comes from the bytes: pickers may re-encode (e.g. iOS returns JPEG for a selected PNG).
  const sniffImage = (b: Buffer): string | null => {
    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
    if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    if (b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
    if (b.toString('ascii', 4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|mif1|msf1)$/.test(b.toString('ascii', 8, 12))) return 'image/heic';
    return null;
  };
  const PhotoSchema = z.object({ imageBase64: z.string().min(16).max(11_000_000), mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/heic']) });
  app.post('/workouts/:id/photo', express.json({ limit: '12mb' }), wrap(async (req, res) => {
    const w = await ownWorkout(req);
    const b = PhotoSchema.parse(req.body);
    const image = Buffer.from(b.imageBase64.replace(/^data:[^,]+,/, ''), 'base64');
    if (!image.length || image.length > 8 * 1024 * 1024) throw new HttpError(413, 'photo_too_large');
    const mimeType = sniffImage(image);
    if (!mimeType) throw new HttpError(415, 'unsupported_image');
    const count = await one<{ n: number }>('SELECT count(*)::int AS n FROM workout_photos WHERE workout_id=$1', [w.id]);
    if (count!.n >= MAX_PHOTOS_PER_WORKOUT) throw new HttpError(429, 'photo_limit');
    const plan: PlannedItem[] = w.plan.sections.flatMap((s: any) => s.items.map((i: any) => ({ exerciseId: i.exerciseId, sets: i.sets, reps: i.reps, timed: i.timed, loadKg: i.loadKg })));
    const reading = await photoReader.read(image, mimeType, plan);
    const row = await one<{ id: string; created_at: string }>('INSERT INTO workout_photos(user_id, workout_id, mime_type, image, provider, extracted) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, created_at',
      [uid(req), w.id, mimeType, image, reading.provider, reading]);
    res.status(201).json({ photoId: row!.id, createdAt: row!.created_at, ...reading });
  }));
  // Saves a reviewed photo reading in one transaction. Sets already logged by hand are kept; rows with no reps/seconds are not performed.
  const PhotoLogSchema = z.object({ entries: z.array(z.object({
    exerciseId: z.string(), done: z.boolean(), rpe: z.number().min(1).max(10).optional(), pain: z.boolean().optional(),
    sets: z.array(z.object({ reps: z.number().int().min(0).max(500).optional(), seconds: z.number().int().min(0).max(36000).optional(), loadKg: z.number().min(0).max(1000).nullable().optional() })).max(20),
  })).max(60) });
  app.put('/workouts/:id/photo-log', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    if (w.status === 'confirmed') throw new HttpError(409, 'already_confirmed');
    const { entries } = PhotoLogSchema.parse(req.body);
    const items: any[] = w.plan.sections.flatMap((s: any) => s.items);
    const planned = (id: string) => items.find((i) => i.exerciseId === id);
    if (entries.some((e) => !planned(e.exerciseId))) throw new HttpError(422, 'unknown_exercise');
    await tx(async (c) => {
      for (const e of entries) {
        const p = planned(e.exerciseId);
        // Row i is set i+1. Hand-logged sets win; earlier photo-logged sets are replaced by this review.
        const manual = new Set((await c.query("SELECT set_number FROM set_logs WHERE workout_id=$1 AND exercise_id=$2 AND notes IS DISTINCT FROM 'photo log'", [w.id, e.exerciseId])).rows.map((r) => r.set_number as number));
        const prev = (await c.query('SELECT technique, pain_reported FROM exercise_logs WHERE workout_id=$1 AND exercise_id=$2', [w.id, e.exerciseId])).rows[0];
        await c.query("DELETE FROM set_logs WHERE workout_id=$1 AND exercise_id=$2 AND notes='photo log'", [w.id, e.exerciseId]);
        if (e.done) {
          for (const [i, s] of e.sets.entries()) {
            if (manual.has(i + 1) || !((s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0)) continue;
            await c.query('INSERT INTO set_logs(workout_id, exercise_id, set_number, reps, seconds, load_kg, rpe, pain, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
              [w.id, e.exerciseId, i + 1, p.timed ? 0 : s.reps ?? 0, p.timed ? s.seconds ?? s.reps ?? 0 : s.seconds ?? null, s.loadKg ?? null, e.rpe ?? null, e.pain ?? false, 'photo log']);
          }
        }
        const logged = (await c.query('SELECT count(*)::int AS n FROM set_logs WHERE workout_id=$1 AND exercise_id=$2', [w.id, e.exerciseId])).rows[0].n as number;
        const status = logged === 0 ? 'skipped' : logged >= p.sets ? 'full' : 'partial';
        await c.query(`INSERT INTO exercise_logs(workout_id, exercise_id, status, technique, pain_reported) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (workout_id, exercise_id) DO UPDATE SET status=EXCLUDED.status, technique=EXCLUDED.technique, pain_reported=EXCLUDED.pain_reported`,
          [w.id, e.exerciseId, status, prev?.technique ?? null, !!prev?.pain_reported || !!e.pain]);
      }
    });
    res.json({ ok: true });
  }));
  app.get('/workouts/:id/photos', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    res.json(await q('SELECT id, mime_type, provider, extracted, created_at FROM workout_photos WHERE workout_id=$1 ORDER BY created_at DESC', [w.id]));
  }));
  app.put('/workouts/:id/sets', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    const s = SetSchema.parse(req.body);
    const out = await tx(async (c) => {
      const before = await c.query('SELECT * FROM set_logs WHERE workout_id=$1 AND exercise_id=$2 AND set_number=$3', [w.id, s.exerciseId, s.setNumber]);
      const r = await c.query(`INSERT INTO set_logs(workout_id, exercise_id, set_number, reps, seconds, load_kg, rpe, rir, pain, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
        ON CONFLICT (workout_id, exercise_id, set_number) DO UPDATE SET reps=EXCLUDED.reps, seconds=EXCLUDED.seconds, load_kg=EXCLUDED.load_kg, rpe=EXCLUDED.rpe, rir=EXCLUDED.rir, pain=EXCLUDED.pain, notes=EXCLUDED.notes, updated_at=now() RETURNING *`,
        [w.id, s.exerciseId, s.setNumber, s.reps, s.seconds ?? null, s.loadKg ?? null, s.rpe ?? null, s.rir ?? null, s.pain ?? false, s.notes ?? null]);
      if (w.status === 'confirmed' || before.rowCount) {
        await c.query('INSERT INTO audit_log(user_id, entity, entity_id, action, before, after) VALUES ($1,$2,$3,$4,$5,$6)',
          [uid(req), 'set_log', r.rows[0].id, w.status === 'confirmed' ? 'correction' : 'update', before.rows[0] ?? null, r.rows[0]]);
      }
      return r.rows[0];
    });
    res.json(out);
  }));
  app.put('/workouts/:id/exercises/:exerciseId', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    const b = z.object({ status: z.enum(['full', 'partial', 'skipped', 'replaced']), technique: z.enum(['good', 'fair', 'poor']).optional(), painReported: z.boolean().optional(), replacedWith: z.string().optional(), notes: z.string().max(500).optional() }).parse(req.body);
    if (b.replacedWith && !EXERCISES.some((e) => e.id === b.replacedWith)) throw new HttpError(422, 'unknown_exercise');
    const r = await one(`INSERT INTO exercise_logs(workout_id, exercise_id, status, technique, pain_reported, replaced_with, notes) VALUES ($1,$2,$3,$4,$5,$6,$7)
      ON CONFLICT (workout_id, exercise_id) DO UPDATE SET status=EXCLUDED.status, technique=EXCLUDED.technique, pain_reported=EXCLUDED.pain_reported, replaced_with=EXCLUDED.replaced_with, notes=EXCLUDED.notes RETURNING *`,
      [w.id, req.params.exerciseId, b.status, b.technique ?? null, b.painReported ?? false, b.replacedWith ?? null, b.notes ?? null]);
    if (b.status === 'replaced' && b.replacedWith && w.status !== 'confirmed') {
      const sub = getExercise(b.replacedWith);
      const plan = { ...w.plan, sections: w.plan.sections.map((s: any) => ({ ...s, items: s.items.map((i: any) => (i.exerciseId === req.params.exerciseId ? { ...i, exerciseId: sub.id, loadKg: null, loadGuidance: replacementGuidance(sub, i), replaces: i } : i)) })) };
      await q('UPDATE workouts SET plan=$2 WHERE id=$1', [w.id, plan]);
    }
    res.json(r);
  }));
  app.get('/workouts/:id/substitute/:exerciseId', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    const { data: profile } = await loadProfile(uid(req));
    const { findSubstitute } = await import('@zak/engine');
    const avoid = z.array(z.enum(PAIN)).parse(req.query.avoid ? String(req.query.avoid).split(',') : []);
    const used: string[] = w.plan.sections.flatMap((s: any) => s.items.map((i: any) => i.exerciseId));
    const sub = findSubstitute(req.params.exerciseId, { equipment: effectiveEquipment(profile), avoid, exclude: used });
    if (!sub) throw new HttpError(404, 'no_substitute');
    res.json(sub);
  }));

  // In-workout coach: knows the current exercise and logged sets; suggested actions are applied by the client.
  app.post('/workouts/:id/coach', wrap(async (req, res) => {
    const w = await ownWorkout(req);
    const b = z.object({ text: z.string().trim().min(1).max(1000), exerciseId: z.string().max(100).optional() }).parse(req.body);
    const { data: profile } = await loadProfile(uid(req));
    const { findSubstitute } = await import('@zak/engine');
    const items: any[] = w.plan.sections.flatMap((s: any) => s.items);
    const sets = (await q('SELECT exercise_id, rpe FROM set_logs WHERE workout_id=$1 ORDER BY set_number', [w.id]));
    const done = new Set((await q("SELECT exercise_id FROM exercise_logs WHERE workout_id=$1 AND status <> 'replaced'", [w.id])).map((r: any) => r.exercise_id));
    const at = b.exerciseId ? items.findIndex((i) => i.exerciseId === b.exerciseId) : items.findIndex((i) => !done.has(i.exerciseId));
    const cur = at >= 0 ? items[at] : undefined;
    const nextItem = at >= 0 ? items.slice(at + 1).find((i) => !done.has(i.exerciseId)) : undefined;
    const used = items.map((i) => i.exerciseId);
    // Swap targets must not already be in the workout, or two slots would share one exercise's logs.
    const named = (id?: string) => (id && EXERCISES.some((e) => e.id === id) && !used.includes(id) ? { id, name: getExercise(id).name } : undefined);
    const channel = `workout:${w.id}`;
    const history = (await q('SELECT role, text FROM coach_messages WHERE user_id=$1 AND context=$2 ORDER BY id DESC LIMIT 6', [uid(req), channel])).reverse();
    const ctx: GymContext = {
      name: profile.name.split(' ')[0], isYouth: isMinor(profile), history,
      exercisesLeft: at >= 0 ? items.slice(at).filter((i) => !done.has(i.exerciseId) || i === cur).length : 0,
      current: cur ? (() => {
        const ex = getExercise(cur.exerciseId);
        const mine = sets.filter((s: any) => s.exercise_id === cur.exerciseId);
        return { id: ex.id, name: ex.name, sets: cur.sets, reps: cur.reps, timed: !!cur.timed, loadKg: cur.loadKg ?? null, restSec: cur.restSec, setsLogged: mine.length, lastRpe: mine.at(-1)?.rpe ?? undefined, technique: ex.technique, breathing: ex.breathing, safety: ex.safety, regression: named(ex.regression), progression: named(ex.progression) };
      })() : undefined,
      next: nextItem ? { name: getExercise(nextItem.exerciseId).name, sets: nextItem.sets, reps: nextItem.reps, timed: !!nextItem.timed, loadKg: nextItem.loadKg ?? null } : undefined,
      substitute: (avoid) => {
        if (!cur) return null;
        const s = findSubstitute(cur.exerciseId, { equipment: effectiveEquipment(profile), avoid, exclude: used });
        return s ? { id: s.id, name: s.name } : null;
      },
    };
    const reply = await gymCoach.reply(b.text, ctx);
    await q('INSERT INTO coach_messages(user_id, role, text, context) VALUES ($1,$2,$3,$6), ($1,$4,$5,$6)', [uid(req), 'user', b.text, 'coach', reply.text, channel]);
    res.json(reply);
  }));

  // Explicit user confirmation. Idempotent: the same key (or a repeat call) returns the original result.
  app.post('/workouts/:id/confirm', wrap(async (req, res) => {
    const { idempotencyKey } = z.object({ idempotencyKey: z.string().min(8).max(100) }).parse(req.body);
    const result = await tx(async (c) => {
      const w = (await c.query('SELECT * FROM workouts WHERE id=$1 AND user_id=$2 FOR UPDATE', [req.params.id, uid(req)])).rows[0];
      if (!w) throw new HttpError(404, 'not_found');
      if (w.status === 'confirmed') return { ...w.confirm_result, duplicate: true };
      const sets = (await c.query('SELECT * FROM set_logs WHERE workout_id=$1 ORDER BY set_number', [w.id])).rows;
      if (!sets.length) throw new HttpError(422, 'no_sets_logged');
      const exLogs = Object.fromEntries((await c.query('SELECT * FROM exercise_logs WHERE workout_id=$1', [w.id])).rows.map((r) => [r.exercise_id, r]));
      const checkin = (await c.query('SELECT result FROM checkins WHERE user_id=$1 AND date=$2', [uid(req), w.date])).rows[0];
      const items = w.plan.sections.flatMap((s: any) => s.items);
      const exercises = exerciseLogsFor(items, sets, exLogs);
      const pvRow = (await c.query('SELECT * FROM program_versions WHERE user_id=$1 AND is_active FOR UPDATE', [uid(req)])).rows[0];
      const session: SessionLog = { templateKey: w.template_key, date: w.date, exercises, readinessScore: checkin?.result.score };
      const adapted = adaptAfterSession(pvRow.program, session);
      let version = pvRow.version;
      if (adapted.changed) {
        version = pvRow.version + 1;
        await c.query('UPDATE program_versions SET is_active=false WHERE id=$1', [pvRow.id]);
        await c.query('INSERT INTO program_versions(user_id, version, program, reason) VALUES ($1,$2,$3,$4)', [uid(req), version, adapted.program, `Adapted after workout on ${new Date(w.date).toISOString().slice(0, 10)}`]);
      }
      for (const a of adapted.adjustments) {
        await c.query('INSERT INTO program_adjustments(user_id, from_version, to_version, workout_id, adjustment) VALUES ($1,$2,$3,$4,$5)', [uid(req), pvRow.version, version, w.id, a]);
      }
      const volume = sets.reduce((sum, s) => sum + s.reps * Number(s.load_kg ?? 0), 0);
      const confirmResult = { workoutId: w.id, programVersion: version, adjustments: adapted.adjustments, volumeKg: Math.round(volume), setsLogged: sets.length, exercisesFull: exercises.filter((e) => !e.substituteFor && e.status === 'full').length, exercisesTotal: exercises.filter((e) => !e.substituteFor).length };
      await c.query("UPDATE workouts SET status='confirmed', confirmed_at=now(), confirm_key=$2, confirm_result=$3 WHERE id=$1", [w.id, idempotencyKey, confirmResult]);
      await c.query('INSERT INTO audit_log(user_id, entity, entity_id, action, after) VALUES ($1,$2,$3,$4,$5)', [uid(req), 'workout', w.id, 'confirm', confirmResult]);
      return confirmResult;
    });
    res.json(result);
  }));

  // ---------- Progress ----------
  app.get('/progress', wrap(async (req, res) => {
    const pv = await activeProgram(uid(req));
    const workouts = await q(`SELECT w.id, to_char(w.date,'YYYY-MM-DD') AS date, w.template_key, (w.confirm_result->>'volumeKg')::int AS volume, (w.confirm_result->>'setsLogged')::int AS sets
      FROM workouts w WHERE w.user_id=$1 AND w.status='confirmed' ORDER BY w.date`, [uid(req)]);
    const strength = await q(`SELECT s.exercise_id, to_char(w.date,'YYYY-MM-DD') AS date, max(s.load_kg)::float AS load, max(s.reps) AS reps
      FROM set_logs s JOIN workouts w ON w.id=s.workout_id WHERE w.user_id=$1 AND w.status='confirmed' AND s.load_kg > 0 GROUP BY s.exercise_id, w.date ORDER BY w.date`, [uid(req)]);
    const strengthByEx: Record<string, { name: string; points: { date: string; e1rm: number | null; load: number; reps: number }[] }> = {};
    for (const r of strength) {
      const ex = EXERCISES.find((e) => e.id === r.exercise_id);
      (strengthByEx[r.exercise_id] ??= { name: ex?.name ?? r.exercise_id, points: [] }).points.push({ date: r.date, load: r.load, reps: r.reps, e1rm: epley1RM(r.load, r.reps) });
    }
    const checkins = await q(`SELECT to_char(date,'YYYY-MM-DD') AS date, (result->>'score')::int AS score, data->>'sleepHours' AS sleep FROM checkins WHERE user_id=$1 ORDER BY date DESC LIMIT 30`, [uid(req)]);
    const today = new Date().toISOString().slice(0, 10);
    const planned = pv ? pv.program.schedule.filter((d) => d.type === 'workout' && d.date <= today).length : 0;
    const report = await one('SELECT report FROM assessment_reports WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [uid(req)]);
    const adjustments = await q('SELECT adjustment, to_version, created_at FROM program_adjustments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 10', [uid(req)]);
    res.json({
      adherence: { confirmed: workouts.length, planned, pct: planned ? Math.min(100, Math.round((workouts.length / planned) * 100)) : null },
      workouts, strength: Object.values(strengthByEx), checkins: checkins.reverse(),
      milestones: pv ? pv.program.schedule.filter((d) => d.milestone).map((d) => ({ day: d.day, date: d.date, label: d.milestone, photoDay: !!d.photoDay, reached: d.date <= today })) : [],
      baseline: report ? { derived: report.report.derived, domains: report.report.domains, bodyMap: report.report.bodyMap } : null,
      recentAdjustments: adjustments,
      phase: pv ? { phase: pv.program.phase, name: pv.program.phaseName, version: pv.version } : null,
    });
  }));

  // ---------- Coach (mock AI) ----------
  app.post('/coach/message', wrap(async (req, res) => {
    const { text } = z.object({ text: z.string().min(1).max(1000) }).parse(req.body);
    const { data: profile } = await loadProfile(uid(req));
    const t = await todayPayload(uid(req), todayIso(profile.timeZone)).catch(() => null);
    const last = await one('SELECT adjustment FROM program_adjustments WHERE user_id=$1 ORDER BY created_at DESC LIMIT 1', [uid(req)]);
    const firstEx = t && 'template' in t && t.template ? t.template.sections.find((s: any) => s.items.length)?.items[0]?.exerciseId : undefined;
    const ctx: CoachContext = {
      name: profile.name.split(' ')[0], isYouth: isMinor(profile),
      today: t && 'template' in t && t.template ? { title: t.template.title, focus: t.template.focus, minutes: t.template.estimatedMinutes, firstExercise: firstEx ? getExercise(firstEx).name : undefined, dayNumber: t.dayNumber ?? undefined, milestone: t.milestone ?? undefined } : undefined,
      readiness: t && 'readiness' in t && t.readiness ? t.readiness : undefined,
      phaseName: t && 'phaseName' in t ? t.phaseName : undefined,
      adherencePct: t && 'completion' in t ? t.completion?.pct : undefined,
      lastAdjustment: last?.adjustment.reason, calories: t && 'nutrition' in t ? t.nutrition?.calories : null, proteinG: t && 'nutrition' in t ? t.nutrition?.proteinG : null,
    };
    const reply = await coach.reply(text, ctx);
    await q('INSERT INTO coach_messages(user_id, role, text) VALUES ($1,$2,$3), ($1,$4,$5)', [uid(req), 'user', text, 'coach', reply.text]);
    res.json(reply);
  }));
  app.get('/coach/messages', wrap(async (req, res) => {
    res.json(await q("SELECT role, text, created_at FROM coach_messages WHERE user_id=$1 AND context='chat' ORDER BY id DESC LIMIT 50", [uid(req)]).then((r) => r.reverse()));
  }));

  // ---------- Admin: licensed exercise media ----------
  app.put('/admin/exercises/:id/media', requireRole('admin'), wrap(async (req, res) => {
    const b = z.object({ videoUrl: z.string().url().nullable(), captionsUrl: z.string().url().nullable(), license: z.string().min(3) }).parse(req.body);
    if (!EXERCISES.some((e) => e.id === req.params.id)) throw new HttpError(404, 'not_found');
    const r = await one(`INSERT INTO exercise_media(exercise_id, video_url, captions_url, license, uploaded_by) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (exercise_id) DO UPDATE SET video_url=EXCLUDED.video_url, captions_url=EXCLUDED.captions_url, license=EXCLUDED.license, uploaded_by=EXCLUDED.uploaded_by, updated_at=now() RETURNING *`,
      [req.params.id, b.videoUrl, b.captionsUrl, b.license, uid(req)]);
    res.json(r);
  }));

  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) return res.status(422).json({ error: 'validation_error', details: err.issues });
    if (err instanceof AssessmentValidationError) return res.status(422).json({ error: 'invalid_answer', details: err.message });
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, details: err.details });
    console.error(err);
    res.status(500).json({ error: 'internal_error' });
  });
  return app;
}

// A replaced item keeps the original prescription in `replaces`. The slot is logged against the original exercise (its own
// sets and pain, the substitute's completion status); each substitute gets its own log marked `substituteFor`.
function exerciseLogsFor(items: any[], sets: any[], exLogs: Record<string, any>): ExerciseLog[] {
  const setsOf = (id: string) => sets.filter((s) => s.exercise_id === id)
    .map((s) => ({ reps: s.reps, seconds: s.seconds ?? undefined, loadKg: s.load_kg === null ? null : Number(s.load_kg), rpe: s.rpe === null ? undefined : Number(s.rpe), rir: s.rir ?? undefined, pain: s.pain }));
  const logFor = (p: any): ExerciseLog => {
    const ss = setsOf(p.exerciseId);
    const el = exLogs[p.exerciseId];
    const status = el?.status && el.status !== 'replaced' ? el.status : ss.length === 0 ? 'skipped' : ss.length >= p.sets ? 'full' : 'partial';
    return { exerciseId: p.exerciseId, prescribed: p, status, technique: el?.technique ?? undefined, painReported: el?.pain_reported ?? false, sets: ss };
  };
  return items.flatMap((p: any) => {
    if (!p.replaces) return [logFor(p)];
    const chain = [p];
    while (chain.at(-1).replaces) chain.push(chain.at(-1).replaces);
    const root = chain.at(-1);
    const slot: ExerciseLog = { ...logFor(root), status: logFor(p).status, replacedWith: p.exerciseId };
    return [slot, ...chain.slice(0, -1).map((c: any) => ({ ...logFor(c), substituteFor: root.exerciseId }))];
  });
}

async function sessionLogs(userId: string, since: string): Promise<SessionLog[]> {
  const ws = await q(`SELECT id, to_char(date,'YYYY-MM-DD') AS date, template_key, plan FROM workouts WHERE user_id=$1 AND status='confirmed' AND date >= $2 ORDER BY date`, [userId, since]);
  const out: SessionLog[] = [];
  for (const w of ws) {
    const sets = await q('SELECT * FROM set_logs WHERE workout_id=$1', [w.id]);
    const ex = Object.fromEntries((await q('SELECT * FROM exercise_logs WHERE workout_id=$1', [w.id])).map((r) => [r.exercise_id, r]));
    out.push({
      templateKey: w.template_key, date: w.date,
      exercises: exerciseLogsFor(w.plan.sections.flatMap((s: any) => s.items), sets, ex),
    });
  }
  return out;
}

async function saveVersion(userId: string, fromVersion: number, program: Program, reason: string, adjustments: object[], workoutId: string | null) {
  return tx(async (c) => {
    const version = fromVersion + 1;
    await c.query('UPDATE program_versions SET is_active=false WHERE user_id=$1 AND is_active', [userId]);
    await c.query('INSERT INTO program_versions(user_id, version, program, reason) VALUES ($1,$2,$3,$4)', [userId, version, program, reason]);
    for (const a of adjustments) await c.query('INSERT INTO program_adjustments(user_id, from_version, to_version, workout_id, adjustment) VALUES ($1,$2,$3,$4,$5)', [userId, fromVersion, version, workoutId, a]);
    return version;
  });
}
