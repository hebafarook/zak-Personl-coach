import type { PainArea } from '@zak/engine';

/**
 * In-workout coach. Rules decide safety and which plan changes are allowed; an optional
 * LLM (OPENAI_API_KEY or ANTHROPIC_API_KEY) only rewords the reply and picks from those actions.
 */
export interface GymExercise {
  id: string; name: string; sets: number; reps: number; timed: boolean; loadKg: number | null; restSec: number;
  setsLogged: number; lastRpe?: number; technique: string[]; breathing: string; safety: string;
  regression?: { id: string; name: string }; progression?: { id: string; name: string };
}
export interface GymContext {
  name: string;
  isYouth: boolean;
  current?: GymExercise;
  next?: { name: string; sets: number; reps: number; timed: boolean; loadKg: number | null };
  exercisesLeft: number;
  substitute: (avoid: PainArea[]) => { id: string; name: string } | null;
  history?: { role: string; text: string }[];
}

export type CoachAction =
  | { type: 'swap'; label: string; exerciseId: string }
  | { type: 'adjust'; label: string; loadKg?: number; reps?: number; restSec?: number }
  | { type: 'skip'; label: string }
  | { type: 'next'; label: string }
  | { type: 'stop'; label: string }
  | { type: 'video'; label: string };

export type Intent = 'safety' | 'pain' | 'easier' | 'harder' | 'busy' | 'next' | 'form' | 'rest' | 'skip' | 'left' | 'general';
export interface GymReply { intent: Intent; text: string; actions: CoachAction[]; safety?: boolean; provider: string }

export const RED_FLAGS = /(chest pain|can'?t breathe|short of breath|faint|passed out|dizz|numb|sharp pain|heart racing|pop(ped)?\b)/i;
const AREAS: [RegExp, PainArea][] = [[/knee/, 'knee'], [/(lower back|low back|back)/, 'low_back'], [/shoulder/, 'shoulder'], [/wrist/, 'wrist'], [/hip/, 'hip'], [/ankle/, 'ankle'], [/neck/, 'neck']];

export function intentOf(msg: string): Intent {
  const m = msg.toLowerCase();
  if (RED_FLAGS.test(m)) return 'safety';
  if (/(hurt|pain|ache|injur|tweak|pinch)/.test(m)) return 'pain';
  if (/(taken|busy|occupied|in use|don'?t have|no (machine|bench|dumbbell|barbell|cable|equipment)|not available|crowded)/.test(m)) return 'busy';
  if (/(too easy|easy|light|more weight|harder|bored)/.test(m) && !/(not easy|isn'?t easy)/.test(m)) return 'harder';
  if (/(hard|heavy|difficult|can'?t (do|finish|lift)|struggl|tough|exhausted|tired|failing|too much|easier)/.test(m)) return 'easier';
  if (/(how (do|to)|form|technique|video|show me|demo|cue)/.test(m)) return 'form';
  if (/(rest|break|wait)/.test(m)) return 'rest';
  if (/(skip)/.test(m)) return 'skip';
  if (/(how (much|many|long)).*(left|remain)|almost done|finish/.test(m)) return 'left';
  if (/(next|what now|what should i do|what do i do|now what|then what)/.test(m)) return 'next';
  return 'general';
}

const r25 = (kg: number) => Math.max(0, Math.round(kg / 2.5) * 2.5);
const secs = (n: number) => (n >= 120 && n % 60 === 0 ? `${n / 60} min` : `${n}s`);
const dose = (x: { reps: number; timed: boolean; loadKg: number | null }) => `${x.timed ? secs(x.reps) : `${x.reps} reps`}${x.loadKg ? ` @ ${x.loadKg} kg` : ''}`;

export function ruleReply(message: string, c: GymContext): GymReply {
  const intent = intentOf(message);
  const e = c.current;
  const out = (text: string, actions: CoachAction[] = [], safety?: boolean): GymReply => ({ intent, text, actions, safety, provider: 'rules' });
  if (intent === 'safety') {
    return out(`${c.name}, stop now. Sit or lie down somewhere safe. If you have chest pain, trouble breathing, fainting or numbness, call emergency services. Don't continue this workout until a medical professional says it's safe.`, [{ type: 'stop', label: 'End workout' }], true);
  }
  if (!e) return out(`You've finished every exercise, ${c.name}. Review your sets and confirm the workout so I can adjust your next session.`, [{ type: 'stop', label: 'Review & confirm' }]);
  const setNo = Math.min(e.setsLogged + 1, e.sets);
  const setsDone = e.setsLogged >= e.sets;
  switch (intent) {
    case 'pain': {
      const m = message.toLowerCase();
      const avoid = AREAS.filter(([re]) => re.test(m)).map(([, a]) => a);
      const sub = c.substitute(avoid);
      const actions: CoachAction[] = [];
      if (sub) actions.push({ type: 'swap', label: `Switch to ${sub.name}`, exerciseId: sub.id });
      actions.push({ type: 'skip', label: 'Skip this exercise' });
      return out(`Stop ${e.name} — we never train through pain. ${sub ? `${sub.name} works the same area with less stress${avoid.length ? ` on your ${avoid.join(' and ').replace(/_/g, ' ')}` : ''}. Try it pain-free; if it still hurts, skip it.` : 'Skip it for today.'} If the pain is sharp or stays after you stop, end the workout and get it checked. Mark "pain" on the set so your plan adjusts.`, actions);
    }
    case 'easier': {
      const actions: CoachAction[] = [];
      let tip: string;
      if (!e.timed && e.loadKg && e.loadKg > 0) {
        const kg = r25(e.loadKg * 0.85);
        actions.push({ type: 'adjust', label: `Drop to ${kg} kg`, loadKg: kg });
        tip = `Drop the weight to about ${kg} kg and keep ${e.reps} clean reps.`;
      } else {
        const reps = e.timed ? Math.max(10, Math.round((e.reps * 0.75) / 5) * 5) : Math.max(4, Math.round(e.reps * 0.75));
        actions.push({ type: 'adjust', label: `Do ${e.timed ? secs(reps) : `${reps} reps`}`, reps });
        tip = e.timed ? `Cut this to ${secs(reps)} at a pace you can hold.` : `Cut this set to ${reps} reps with perfect form.`;
      }
      const moreRest = e.sets - e.setsLogged > 1;
      if (moreRest) actions.push({ type: 'adjust', label: `Rest ${e.restSec + 30}s`, restSec: e.restSec + 30 });
      if (e.regression) actions.push({ type: 'swap', label: `Easier: ${e.regression.name}`, exerciseId: e.regression.id });
      const extra = [moreRest ? 'take an extra 30 seconds of rest between sets' : '', e.regression ? `switch to ${e.regression.name}` : ''].filter(Boolean).join(', or ');
      return out(`That's useful feedback, ${c.name}. ${tip}${extra ? ` You can also ${extra}.` : ''} Aim for effort around 7/10${e.timed ? '' : ' — 2–3 reps left in the tank'}. Log what you actually do and I'll set your next session from it.`, actions);
    }
    case 'harder': {
      const actions: CoachAction[] = [];
      let tip: string;
      if (!e.timed && e.loadKg && e.loadKg > 0) {
        const kg = r25(e.loadKg * 1.05 + 1.25);
        actions.push({ type: 'adjust', label: `Go to ${kg} kg`, loadKg: kg });
        tip = `If your form stays clean, go up to ${kg} kg.`;
      } else {
        const reps = e.reps + (e.timed ? 10 : 2);
        actions.push({ type: 'adjust', label: `Do ${e.timed ? secs(reps) : `${reps} reps`}`, reps });
        tip = `Add ${e.timed ? '10 seconds' : '2 reps'} this set.`;
      }
      if (e.progression && !c.isYouth) actions.push({ type: 'swap', label: `Harder: ${e.progression.name}`, exerciseId: e.progression.id });
      return out(`Nice. ${tip}${e.timed ? '' : ' Slow the lowering phase to 3 seconds too.'} Log your effort honestly — if it's still under 6/10 I'll progress you next session.`, actions);
    }
    case 'busy': {
      const sub = c.substitute([]);
      return sub
        ? out(`No problem. Do ${sub.name} instead — same movement pattern, and it fits your equipment. ${e.timed ? 'Same time and effort.' : 'Same sets and reps; pick a load that leaves 2–3 reps in reserve.'}`, [{ type: 'swap', label: `Switch to ${sub.name}`, exerciseId: sub.id }, { type: 'skip', label: 'Skip for now' }])
        : out(`I couldn't find a close swap with your equipment. Skip ${e.name} for now and come back to it if it frees up.`, [{ type: 'skip', label: 'Skip for now' }]);
    }
    case 'form':
      return out(`${e.name}: ${e.technique.join(' ')} Breathing: ${e.breathing} ${e.safety}`, [{ type: 'video', label: 'Watch how' }]);
    case 'rest':
      return out(`Rest ${e.restSec} seconds between sets of ${e.name}. If you're still breathing hard after that, take another 30 seconds.`, [{ type: 'adjust', label: `Rest ${e.restSec + 30}s`, restSec: e.restSec + 30 }]);
    case 'skip':
      return out(`Okay — skipping ${e.name}. I'll keep its prescription the same next time.${c.next ? ` Next up: ${c.next.name}.` : ''}`, [{ type: 'skip', label: 'Skip this exercise' }]);
    case 'left':
      return out(`${c.exercisesLeft} exercise${c.exercisesLeft === 1 ? '' : 's'} left including ${e.name}. You're on set ${setNo} of ${e.sets}. Keep going.`);
    case 'next':
      if (setsDone) {
        return c.next
          ? out(`${e.name} is done. Next: ${c.next.name}, ${c.next.sets} sets of ${dose(c.next)}.`, [{ type: 'next', label: `Start ${c.next.name}` }])
          : out(`That was the last exercise. Review and confirm your workout.`, [{ type: 'stop', label: 'Review & confirm' }]);
      }
      return out(`Set ${setNo} of ${e.sets} of ${e.name}: ${dose(e)}.${setNo < e.sets && e.restSec ? ` Then rest ${e.restSec}s.` : ''}${c.next ? ` After that comes ${c.next.name}.` : ' That is your last exercise.'}`);
    default:
      return out(`You're on ${e.name}, set ${setNo} of ${e.sets} (${dose(e)}). Tell me if it's too hard, too easy, if something hurts, if the equipment is taken, or ask how to do it.`);
  }
}

export interface Llm { complete(system: string, messages: { role: 'user' | 'assistant'; content: string }[]): Promise<string> }

export class OpenAiLlm implements Llm {
  constructor(private key: string, private model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini', private f: typeof fetch = fetch) {}
  async complete(system: string, messages: { role: 'user' | 'assistant'; content: string }[]) {
    const r = await this.f('https://api.openai.com/v1/chat/completions', {
      method: 'POST', headers: { authorization: `Bearer ${this.key}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, response_format: { type: 'json_object' }, temperature: 0.4, messages: [{ role: 'system', content: system }, ...messages] }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`openai_${r.status}`);
    return ((await r.json()) as any).choices[0].message.content as string;
  }
}

export class AnthropicLlm implements Llm {
  constructor(private key: string, private model = process.env.ANTHROPIC_MODEL ?? 'claude-3-5-haiku-latest', private f: typeof fetch = fetch) {}
  async complete(system: string, messages: { role: 'user' | 'assistant'; content: string }[]) {
    const r = await this.f('https://api.anthropic.com/v1/messages', {
      method: 'POST', headers: { 'x-api-key': this.key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({ model: this.model, max_tokens: 400, system, messages }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw new Error(`anthropic_${r.status}`);
    return ((await r.json()) as any).content.find((b: any) => b.type === 'text').text as string;
  }
}

export function llmFromEnv(): Llm | null {
  if (process.env.OPENAI_API_KEY) return new OpenAiLlm(process.env.OPENAI_API_KEY);
  if (process.env.ANTHROPIC_API_KEY) return new AnthropicLlm(process.env.ANTHROPIC_API_KEY);
  return null;
}

export class GymCoach {
  constructor(private llm: Llm | null = llmFromEnv()) {}
  async reply(message: string, c: GymContext): Promise<GymReply> {
    const base = ruleReply(message, c);
    if (!this.llm || base.intent === 'safety') return base;
    const allowed = base.actions.map((a, i) => ({ i, ...a }));
    const system = [
      'You are ZAK, a certified personal trainer talking to a client mid-workout in the gym. Reply in 1-3 short, warm, specific sentences in the language the client writes in.',
      'Never diagnose. Never tell anyone to train through pain. Keep load changes within the suggested actions.',
      c.isYouth ? 'The client is under 18: focus on technique and fun, never weight loss or max lifts.' : '',
      `Workout state: ${JSON.stringify({ current: c.current, next: c.next, exercisesLeft: c.exercisesLeft })}`,
      `Rule-based coach draft: ${JSON.stringify(base.text)}`,
      `Allowed actions (pick zero or more by index i): ${JSON.stringify(allowed)}`,
      'Respond only with JSON: {"text": string, "actions": number[]}',
    ].filter(Boolean).join('\n');
    try {
      const history = (c.history ?? []).slice(-6).map((h) => ({ role: h.role === 'user' ? 'user' as const : 'assistant' as const, content: h.text }));
      const raw = await this.llm.complete(system, [...history, { role: 'user', content: message }]);
      const j = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
      if (typeof j.text !== 'string' || !j.text.trim()) return base;
      const picks: number[] = Array.isArray(j.actions) ? j.actions.filter((n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < base.actions.length) : [];
      return { ...base, text: j.text.trim().slice(0, 800), actions: picks.length ? [...new Set(picks)].map((n) => base.actions[n]) : base.actions, provider: 'llm' };
    } catch {
      return base;
    }
  }
}

export const gymCoach = new GymCoach();
