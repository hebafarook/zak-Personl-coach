import { describe, expect, it } from 'vitest';
import { GymCoach, intentOf, ruleReply, type GymContext, type Llm } from './gymCoach';

const ctx = (over: Partial<GymContext> = {}): GymContext => ({
  name: 'Sara', isYouth: false, exercisesLeft: 3,
  current: { id: 'res_goblet_squat', name: 'Goblet Squat', sets: 3, reps: 10, timed: false, loadKg: 20, restSec: 60, setsLogged: 1, technique: ['Brace.'], breathing: 'Exhale up.', safety: 'Stop if pain.', regression: { id: 'bw_squat', name: 'Bodyweight Squat' }, progression: { id: 'bb_squat', name: 'Back Squat' } },
  next: { name: 'Plank', sets: 2, reps: 30, timed: true, loadKg: null },
  substitute: (avoid) => (avoid.includes('knee') ? { id: 'glute_bridge', name: 'Glute Bridge' } : { id: 'leg_press', name: 'Leg Press' }),
  ...over,
});

describe('gym coach rules', () => {
  it('classifies common gym phrases', () => {
    expect(intentOf("what's next?")).toBe('next');
    expect(intentOf('this is hard')).toBe('easier');
    expect(intentOf('too easy')).toBe('harder');
    expect(intentOf('the machine is taken')).toBe('busy');
    expect(intentOf('my knee hurts')).toBe('pain');
    expect(intentOf('I feel dizzy')).toBe('safety');
    expect(intentOf('how do I do this?')).toBe('form');
  });

  it('makes a hard set easier with a lighter load, more rest and the regression', () => {
    const r = ruleReply('this is hard', ctx());
    expect(r.actions).toContainEqual({ type: 'adjust', label: 'Drop to 17.5 kg', loadKg: 17.5 });
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'adjust', restSec: 90 }));
    expect(r.actions).toContainEqual(expect.objectContaining({ type: 'swap', exerciseId: 'bw_squat' }));
  });

  it('cuts reps for bodyweight or timed work instead of load', () => {
    const r = ruleReply('too hard', ctx({ current: { ...ctx().current!, loadKg: null, timed: true, reps: 40 } }));
    expect(r.actions[0]).toMatchObject({ type: 'adjust', reps: 30 });
  });

  it('swaps away from the painful area and never pushes through pain', () => {
    const r = ruleReply('my knee hurts', ctx());
    expect(r.text).toMatch(/never train through pain/);
    expect(r.actions[0]).toMatchObject({ type: 'swap', exerciseId: 'glute_bridge' });
  });

  it('answers what is next from the set count and the next exercise', () => {
    expect(ruleReply('what next', ctx()).text).toMatch(/Set 2 of 3 of Goblet Squat: 10 reps @ 20 kg/);
    const done = ruleReply('what next', ctx({ current: { ...ctx().current!, setsLogged: 3 } }));
    expect(done.text).toMatch(/Next: Plank, 2 sets of 30s/);
    expect(done.actions[0].type).toBe('next');
  });

  it('does not offer harder progressions to youth athletes', () => {
    expect(ruleReply('too easy', ctx({ isYouth: true })).actions.some((a) => a.type === 'swap')).toBe(false);
  });

  it('stops for red flags', () => {
    const r = ruleReply('I have chest pain', ctx());
    expect(r.safety).toBe(true);
    expect(r.actions).toEqual([{ type: 'stop', label: 'End workout' }]);
  });
});

describe('gym coach with an LLM', () => {
  const fake = (out: string | Error): Llm & { calls: number } => ({ calls: 0, async complete() { this.calls++; if (out instanceof Error) throw out; return out; } });

  it('uses the model wording but only rule-approved actions', async () => {
    const llm = fake('{"text":"Drop it a little and breathe.","actions":[0,99]}');
    const r = await new GymCoach(llm).reply('this is hard', ctx());
    expect(r.provider).toBe('llm');
    expect(r.text).toBe('Drop it a little and breathe.');
    expect(r.actions).toEqual([ruleReply('this is hard', ctx()).actions[0]]);
  });

  it('never sends red flags to the model and falls back to rules on errors', async () => {
    const llm = fake('{"text":"keep going"}');
    expect((await new GymCoach(llm).reply('chest pain', ctx())).safety).toBe(true);
    expect(llm.calls).toBe(0);
    const r = await new GymCoach(fake(new Error('down'))).reply('this is hard', ctx());
    expect(r.provider).toBe('rules');
  });
});
