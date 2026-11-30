import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { pool, q } from './db';
import { migrate } from './migrate';

const app = createApp();
const email = `t${Date.now()}@zak.test`;
let token = '';
const auth = () => ({ Authorization: `Bearer ${token}` });
const start = new Date().toISOString().slice(0, 10);

beforeAll(async () => { await migrate(); });
afterAll(async () => { await q('DELETE FROM users WHERE email LIKE $1', ['%@zak.test']); await pool.end(); });

async function answerAll(id: string) {
  let state = (await request(app).get(`/assessments/${id}`).set(auth())).body;
  let guard = 0;
  while (state.next && guard++ < 150) {
    const item = state.next;
    const values: Record<string, unknown> = {};
    let status = 'answered';
    if (item.id.startsWith('A_par_')) values.value = false;
    else if (item.kind === 'test' && item.exertion !== 'none') status = 'skipped';
    else for (const f of item.fields) {
      if (f.optional || f.type === 'photo') continue;
      const keys = f.sided ? [`${f.key}_left`, `${f.key}_right`] : [f.key];
      for (const k of keys) values[k] = f.type === 'number' ? (f.min !== undefined && f.max !== undefined ? Math.round((f.min + f.max) / 2) : 10) : f.type === 'boolean' ? true : f.type === 'choice' ? f.options[0].value : f.type === 'multi' ? [f.options[f.options.length - 1].value] : f.type === 'body_map' ? ['glutes'] : 'x';
    }
    const r = await request(app).post(`/assessments/${id}/answers`).set(auth()).send({ itemId: item.id, status, values });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    state = r.body.state;
  }
  return state;
}

describe('ZAK API end-to-end', () => {
  it('rejects unauthenticated requests', async () => {
    expect((await request(app).get('/me')).status).toBe(401);
  });

  it('registers, builds a profile, and blocks youth without guardian consent', async () => {
    const r = await request(app).post('/auth/register').send({ email, password: 'password123' });
    expect(r.status).toBe(201);
    token = r.body.token;
    const youth = { name: 'Kid', dateOfBirth: '2014-01-01', category: 'youth_athlete', sex: 'male', heightCm: 150, weightKg: 40, units: 'metric', experience: 'beginner', activityLevel: 'very_active', locale: 'en', trainingDays: 3, sessionMinutes: 45, access: 'home', equipment: [], timeZone: 'UTC' };
    expect((await request(app).put('/profile').set(auth()).send({ ...youth, category: 'adult_man' })).body.error).toBe('minor_must_use_youth_pathway');
    expect((await request(app).put('/profile').set(auth()).send(youth)).status).toBe(200);
    expect((await request(app).put('/goals').set(auth()).send({ programType: 'transformation_40', goals: { primary: 'fat_loss', focusRegions: [] } })).body.error).toBe('program_not_available_for_youth');
    const g = await request(app).put('/goals').set(auth()).send({ programType: 'youth_soccer', goals: { primary: 'fat_loss', focusRegions: [] } });
    expect(g.body.goals.primary).toBe('general_health');
    expect((await request(app).post('/assessments').set(auth())).status).toBe(403);
  });

  it('runs an adult assessment with resume, retest history, report and program v1', async () => {
    const adult = { name: 'Sara Ali', dateOfBirth: '1990-05-01', category: 'adult_woman', sex: 'female', heightCm: 165, weightKg: 68, units: 'metric', experience: 'beginner', activityLevel: 'light', locale: 'ar', trainingDays: 4, sessionMinutes: 45, access: 'gym', equipment: [], timeZone: 'UTC' };
    expect((await request(app).put('/profile').set(auth()).send(adult)).status).toBe(200);
    expect((await request(app).put('/goals').set(auth()).send({ programType: 'transformation_40', goals: { primary: 'fat_loss', focusRegions: ['glutes'] } })).status).toBe(200);
    const s = await request(app).post('/assessments').set(auth());
    expect(s.status).toBe(200);
    const id = s.body.id;
    const first = s.body.next.id;
    await request(app).post(`/assessments/${id}/answers`).set(auth()).send({ itemId: first, status: 'answered', values: { value: false } });
    const resumed = await request(app).post('/assessments').set(auth());
    expect(resumed.body.id).toBe(id);
    expect(resumed.body.completed).toBe(1);
    const retest = await request(app).post(`/assessments/${id}/answers`).set(auth()).send({ itemId: first, status: 'answered', values: { value: false } });
    expect(retest.body.result.attempt).toBe(2);
    const bad = await request(app).post(`/assessments/${id}/answers`).set(auth()).send({ itemId: 'A_resting_hr', status: 'answered', values: { bpm: 500 } });
    expect(bad.status).toBe(422);
    const done = await answerAll(id);
    expect(done.done).toBe(true);
    const c = await request(app).post(`/assessments/${id}/complete`).set(auth()).send({ startDate: start });
    expect(c.status).toBe(200);
    expect(c.body.version).toBe(1);
    expect(c.body.program.lengthDays).toBe(40);
    expect((await request(app).get('/reports/latest').set(auth())).status).toBe(200);
  });

  it('serves Today, adapts to readiness, logs sets, confirms idempotently and versions the program', async () => {
    const prog = (await request(app).get('/program').set(auth())).body.program;
    const day = prog.schedule.find((d: any) => d.type === 'workout');
    const t0 = await request(app).get(`/today?date=${day.date}`).set(auth());
    expect(t0.body.needsCheckIn).toBe(true);
    expect(t0.body.nutrition.calories).toBeGreaterThan(1000);
    await request(app).post('/checkins').set(auth()).send({ date: day.date, sleepHours: 8, energy: 8, soreness: 2, stress: 3, feelsReady: true, pain: { present: false } });
    const t = await request(app).get(`/today?date=${day.date}`).set(auth());
    expect(t.body.readiness.decision).toBe('normal');
    const w = await request(app).post('/workouts').set(auth()).send({ date: day.date });
    expect(w.status).toBe(201);
    const again = await request(app).post('/workouts').set(auth()).send({ date: day.date });
    expect(again.body.id).toBe(w.body.id);
    const res = w.body.plan.sections.find((s: any) => s.key === 'resistance').items[0];
    expect((await request(app).post(`/workouts/${w.body.id}/confirm`).set(auth()).send({ idempotencyKey: 'key-123456' })).body.error).toBe('no_sets_logged');
    for (let i = 1; i <= res.sets; i++) {
      const r = await request(app).put(`/workouts/${w.body.id}/sets`).set(auth()).send({ exerciseId: res.exerciseId, setNumber: i, reps: res.reps, loadKg: res.loadKg ?? 20, rpe: 6 });
      expect(r.status).toBe(200);
    }
    await request(app).put(`/workouts/${w.body.id}/exercises/${res.exerciseId}`).set(auth()).send({ status: 'full', technique: 'good' });
    const c1 = await request(app).post(`/workouts/${w.body.id}/confirm`).set(auth()).send({ idempotencyKey: 'key-123456' });
    expect(c1.status).toBe(200);
    const c2 = await request(app).post(`/workouts/${w.body.id}/confirm`).set(auth()).send({ idempotencyKey: 'key-123456' });
    expect(c2.body.duplicate).toBe(true);
    expect(c2.body.programVersion).toBe(c1.body.programVersion);
    const adj = c1.body.adjustments.find((a: any) => a.exerciseId === res.exerciseId);
    expect(adj.reason).toBeTruthy();
    const versions = (await request(app).get('/program/versions').set(auth())).body;
    expect(versions.filter((v: any) => v.is_active).length).toBe(1);
    // correction after confirmation is audited
    await request(app).put(`/workouts/${w.body.id}/sets`).set(auth()).send({ exerciseId: res.exerciseId, setNumber: 1, reps: res.reps - 1, loadKg: res.loadKg ?? 20 });
    const audits = await q("SELECT * FROM audit_log WHERE entity='set_log' AND action='correction'");
    expect(audits.length).toBeGreaterThan(0);
    const p = await request(app).get('/progress').set(auth());
    expect(p.body.adherence.confirmed).toBe(1);
    expect(p.body.milestones.length).toBe(5);
  });

  it('returns periodization with the assessment baseline and logs a workout from a photo', async () => {
    const pr = (await request(app).get('/program').set(auth())).body;
    expect(pr.baseline.startingPhase).toBe(pr.program.phase);
    expect(pr.periodization.macro[0].status).toBe('current');
    expect(pr.periodization.micro.length).toBeGreaterThan(0);
    const day = pr.program.schedule.filter((d: any) => d.type === 'workout').slice(-1)[0];
    await request(app).post('/checkins').set(auth()).send({ date: day.date, sleepHours: 8, energy: 8, soreness: 2, stress: 2, feelsReady: true, pain: { present: false } });
    const w = await request(app).post('/workouts').set(auth()).send({ date: day.date });
    expect(w.status).toBe(201);
    const bad = await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: 'abc', mimeType: 'image/gif' });
    expect(bad.status).toBe(422);
    const img = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(2048, 7)]).toString('base64');
    const r = await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: img, mimeType: 'image/jpeg' });
    expect(r.status, JSON.stringify(r.body)).toBe(201);
    expect(r.body.entries.length).toBe(w.body.plan.sections.flatMap((s: any) => s.items).length);
    expect(r.body.confidence).toBe('low');
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]).toString('base64');
    expect((await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: Buffer.alloc(64, 7).toString('base64'), mimeType: 'image/jpeg' })).status).toBe(415);
    const list0 = await request(app).get(`/workouts/${w.body.id}/photos`).set(auth());
    expect(list0.body).toHaveLength(1);
    expect((await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: png, mimeType: 'image/jpeg' })).status).toBe(201);
    const list = await request(app).get(`/workouts/${w.body.id}/photos`).set(auth());
    expect(list.body[0].mime_type).toBe('image/png');
    expect(list.body[0].image).toBeUndefined();
    const [a, b] = w.body.plan.sections.find((s: any) => s.key === 'resistance').items;
    await request(app).put(`/workouts/${w.body.id}/sets`).set(auth()).send({ exerciseId: a.exerciseId, setNumber: 1, reps: 3, loadKg: 40, rpe: 9 });
    await request(app).put(`/workouts/${w.body.id}/exercises/${a.exerciseId}`).set(auth()).send({ status: 'partial', technique: 'poor' });
    expect((await request(app).put(`/workouts/${w.body.id}/photo-log`).set(auth()).send({ entries: [{ exerciseId: 'nope', done: true, sets: [] }] })).status).toBe(422);
    const pl = await request(app).put(`/workouts/${w.body.id}/photo-log`).set(auth()).send({ entries: [
      { exerciseId: a.exerciseId, done: true, rpe: 8, sets: [{ reps: 10, loadKg: 20 }, { reps: 10, loadKg: 20 }, { reps: 0 }] },
      { exerciseId: b.exerciseId, done: false, sets: [{ reps: 10 }] },
    ] });
    expect(pl.status).toBe(200);
    const wd = (await request(app).get(`/workouts/${w.body.id}`).set(auth())).body;
    const aSets = wd.sets.filter((s: any) => s.exercise_id === a.exerciseId);
    expect(aSets.map((s: any) => s.reps)).toEqual([3, 10]);
    const aLog = wd.exercises.find((x: any) => x.exercise_id === a.exerciseId);
    expect(aLog.technique).toBe('poor');
    expect(aLog.status).toBe(a.sets <= 2 ? 'full' : 'partial');
    expect(wd.exercises.find((x: any) => x.exercise_id === b.exerciseId).status).toBe('skipped');
    await request(app).put(`/workouts/${w.body.id}/photo-log`).set(auth()).send({ entries: [
      { exerciseId: a.exerciseId, done: true, rpe: 8, sets: [{ reps: 0 }, { reps: 12, loadKg: 22 }, { reps: 0 }, { reps: 9 }] },
    ] });
    const wd2 = (await request(app).get(`/workouts/${w.body.id}`).set(auth())).body;
    expect(wd2.sets.filter((s: any) => s.exercise_id === a.exerciseId).map((s: any) => [s.set_number, s.reps])).toEqual([[1, 3], [2, 12], [4, 9]]);
    for (let i = 0; i < 3; i++) expect((await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: img, mimeType: 'image/jpeg' })).status).toBe(201);
    expect((await request(app).post(`/workouts/${w.body.id}/photo`).set(auth()).send({ imageBase64: img, mimeType: 'image/jpeg' })).status).toBe(429);
  });

  it('in-workout coach answers from the current exercise and suggests safe changes', async () => {
    const prog = (await request(app).get('/program').set(auth())).body.program;
    const day = prog.schedule.filter((d: any) => d.type === 'workout')[3];
    const w = (await request(app).post('/workouts').set(auth()).send({ date: day.date })).body;
    const first = w.plan.sections.flatMap((s: any) => s.items)[0];
    const next = await request(app).post(`/workouts/${w.id}/coach`).set(auth()).send({ text: "what's next?", exerciseId: first.exerciseId });
    expect(next.status).toBe(200);
    expect(next.body.intent).toBe('next');
    expect(next.body.text).toMatch(/Set 1 of/);
    const hard = await request(app).post(`/workouts/${w.id}/coach`).set(auth()).send({ text: 'this is hard', exerciseId: first.exerciseId });
    expect(hard.body.actions.some((a: any) => a.type === 'adjust')).toBe(true);
    const flag = await request(app).post(`/workouts/${w.id}/coach`).set(auth()).send({ text: 'I feel dizzy' });
    expect(flag.body.safety).toBe(true);
    expect((await request(app).post('/workouts/00000000-0000-0000-0000-000000000000/coach').set(auth()).send({ text: 'hi' })).status).toBe(404);
    const plan = structuredClone(w.plan);
    const tpl = plan.sections.find((s: any) => s.items.length).items[0];
    plan.sections[0].items = [{ ...tpl, exerciseId: 'act_glute_bridge' }, { ...tpl, exerciseId: 'act_single_leg_bridge' }, ...plan.sections[0].items];
    await q('UPDATE workouts SET plan=$1 WHERE id=$2', [plan, w.id]);
    const easy = await request(app).post(`/workouts/${w.id}/coach`).set(auth()).send({ text: 'this is too easy', exerciseId: 'act_glute_bridge' });
    expect(easy.status).toBe(200);
    expect((easy.body.actions ?? []).some((a: any) => a.exerciseId === 'act_single_leg_bridge')).toBe(false);
    const contexts = await q<{ context: string }>("SELECT DISTINCT context FROM coach_messages WHERE text='this is hard'");
    expect(contexts.map((r) => r.context)).toEqual([`workout:${w.id}`]);
    const chat = (await request(app).get('/coach/messages').set(auth())).body;
    expect(chat.some((m: any) => m.text === 'this is hard')).toBe(false);
  });

  it('persists replacements and blocks resuming a workout after a severe-pain check-in', async () => {
    const prog = (await request(app).get('/program').set(auth())).body.program;
    const day = prog.schedule.filter((d: any) => d.type === 'workout')[2];
    await request(app).post('/checkins').set(auth()).send({ date: day.date, sleepHours: 8, energy: 8, soreness: 2, stress: 3, feelsReady: true, pain: { present: false } });
    const w = await request(app).post('/workouts').set(auth()).send({ date: day.date });
    const res = w.body.plan.sections.find((s: any) => s.key === 'resistance').items[0];
    const sub = await request(app).get(`/workouts/${w.body.id}/substitute/${res.exerciseId}`).set(auth());
    expect(sub.status).toBe(200);
    await request(app).put(`/workouts/${w.body.id}/exercises/${res.exerciseId}`).set(auth()).send({ status: 'replaced', replacedWith: sub.body.id });
    const ids = (await request(app).get(`/workouts/${w.body.id}`).set(auth())).body.plan.sections.flatMap((s: any) => s.items.map((i: any) => i.exerciseId));
    expect(ids).toContain(sub.body.id);
    expect(ids).not.toContain(res.exerciseId);
    expect((await request(app).put(`/workouts/${w.body.id}/exercises/${res.exerciseId}`).set(auth()).send({ status: 'replaced', replacedWith: 'nope' })).status).toBe(422);
    const day2 = prog.schedule.filter((d: any) => d.type === 'workout').slice(3).find((d: any) => d.templateKey === day.templateKey);
    await request(app).post('/checkins').set(auth()).send({ date: day2.date, sleepHours: 8, energy: 8, soreness: 2, stress: 3, feelsReady: true, pain: { present: false } });
    const w2 = await request(app).post('/workouts').set(auth()).send({ date: day2.date });
    const orig = w2.body.plan.sections.find((s: any) => s.key === 'resistance').items[0];
    await request(app).put(`/workouts/${w2.body.id}/sets`).set(auth()).send({ exerciseId: orig.exerciseId, setNumber: 1, reps: orig.reps, loadKg: orig.loadKg ?? 20, pain: true });
    const alt = (await request(app).get(`/workouts/${w2.body.id}/substitute/${orig.exerciseId}`).set(auth())).body;
    await request(app).put(`/workouts/${w2.body.id}/exercises/${orig.exerciseId}`).set(auth()).send({ status: 'replaced', replacedWith: alt.id, painReported: true });
    await request(app).put(`/workouts/${w2.body.id}/sets`).set(auth()).send({ exerciseId: alt.id, setNumber: 1, reps: orig.reps, loadKg: 10 });
    const c = await request(app).post(`/workouts/${w2.body.id}/confirm`).set(auth()).send({ idempotencyKey: 'key-replace-pain' });
    expect(c.body.adjustments.find((a: any) => a.exerciseId === orig.exerciseId)?.type).toMatch(/change_exercise|reduce_load/);
    expect(c.body.adjustments.some((a: any) => a.exerciseId === alt.id)).toBe(false);
    expect(c.body.exercisesTotal).toBe(w2.body.plan.sections.flatMap((s: any) => s.items).length);
    const day3 = prog.schedule.filter((d: any) => d.type === 'workout').slice(3).find((d: any) => d.templateKey === day.templateKey && d.date !== day2.date);
    await request(app).post('/checkins').set(auth()).send({ date: day3.date, sleepHours: 8, energy: 8, soreness: 2, stress: 3, feelsReady: true, pain: { present: false } });
    const w3 = await request(app).post('/workouts').set(auth()).send({ date: day3.date });
    const o3 = w3.body.plan.sections.find((s: any) => s.key === 'resistance').items[0];
    const b3 = (await request(app).get(`/workouts/${w3.body.id}/substitute/${o3.exerciseId}`).set(auth())).body;
    await request(app).put(`/workouts/${w3.body.id}/exercises/${o3.exerciseId}`).set(auth()).send({ status: 'replaced', replacedWith: b3.id });
    await request(app).put(`/workouts/${w3.body.id}/sets`).set(auth()).send({ exerciseId: b3.id, setNumber: 1, reps: 5, loadKg: 10, pain: true });
    const c3sub = (await request(app).get(`/workouts/${w3.body.id}/substitute/${b3.id}`).set(auth())).body;
    await request(app).put(`/workouts/${w3.body.id}/exercises/${b3.id}`).set(auth()).send({ status: 'replaced', replacedWith: c3sub.id, painReported: true });
    for (let i = 1; i <= o3.sets; i++) await request(app).put(`/workouts/${w3.body.id}/sets`).set(auth()).send({ exerciseId: c3sub.id, setNumber: i, reps: o3.reps, loadKg: 10 });
    const c3 = await request(app).post(`/workouts/${w3.body.id}/confirm`).set(auth()).send({ idempotencyKey: 'key-replace-chain' });
    expect(c3.body.adjustments.find((a: any) => a.exerciseId === o3.exerciseId)?.type).toBe('maintain');
    expect(c3.body.exercisesTotal).toBe(w3.body.plan.sections.flatMap((s: any) => s.items).length);
    await request(app).post('/checkins').set(auth()).send({ date: day.date, sleepHours: 7, energy: 6, soreness: 3, stress: 3, feelsReady: true, pain: { present: true, areas: ['knee'], severity: 8 } });
    expect((await request(app).post('/workouts').set(auth()).send({ date: day.date })).status).toBe(409);
    expect((await request(app).get(`/workouts/${w.body.id}`).set(auth())).status).toBe(409);
  });

  it('routes severe pain to professional evaluation and blocks the workout', async () => {
    const prog = (await request(app).get('/program').set(auth())).body.program;
    const day = prog.schedule.filter((d: any) => d.type === 'workout')[1];
    await request(app).post('/checkins').set(auth()).send({ date: day.date, sleepHours: 7, energy: 6, soreness: 3, stress: 3, feelsReady: true, pain: { present: true, areas: ['knee'], severity: 8 } });
    const t = await request(app).get(`/today?date=${day.date}`).set(auth());
    expect(t.body.template).toBeNull();
    expect((await request(app).post('/workouts').set(auth()).send({ date: day.date })).status).toBe(409);
  });

  it('coach mock answers from data and escalates red flags', async () => {
    const r = await request(app).post('/coach/message').set(auth()).send({ text: 'I have chest pain' });
    expect(r.body.safety).toBe(true);
    const n = await request(app).post('/coach/message').set(auth()).send({ text: 'how much protein should I eat?' });
    expect(n.body.agent).toBe('nutrition');
  });

  it('exercise library is searchable and admin-only media upload', async () => {
    const r = await request(app).get('/exercises?q=squat');
    expect(r.body.length).toBeGreaterThan(0);
    expect((await request(app).put('/admin/exercises/res_goblet_squat/media').set(auth()).send({ videoUrl: null, captionsUrl: null, license: 'own' })).status).toBe(403);
  });
});
