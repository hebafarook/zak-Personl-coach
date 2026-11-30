/**
 * Coach provider interface. Phase 1 ships a deterministic mock that routes to the
 * specialist agent and answers from the user's real data. An OpenAI-backed provider
 * can implement the same interface once OPENAI_API_KEY is configured.
 */
export type Agent = 'head' | 'assessment' | 'training' | 'sports' | 'nutrition' | 'recovery' | 'progress';

export interface CoachContext {
  name: string;
  isYouth: boolean;
  today?: { title: string; focus: string; minutes: number; firstExercise?: string; dayNumber?: number; milestone?: string };
  readiness?: { score: number; decision: string; reasons: string[] };
  phaseName?: string;
  adherencePct?: number;
  lastAdjustment?: string;
  calories?: number | null;
  proteinG?: number | null;
}

export interface CoachReply { agent: Agent; text: string; safety?: boolean }

export interface CoachProvider { reply(message: string, ctx: CoachContext): Promise<CoachReply> }

const RED_FLAGS = /(chest pain|can'?t breathe|faint|passed out|dizz|numb|sharp pain|heart racing|pop(ped)?\b)/i;

export function route(msg: string): Agent {
  const m = msg.toLowerCase();
  if (/(eat|food|meal|protein|calorie|hungry|water|hydrat|snack)/.test(m)) return 'nutrition';
  if (/(sore|sleep|tired|recover|rest day|stress|pain|hurt)/.test(m)) return 'recovery';
  if (/(progress|results|how am i doing|streak|weight change|report)/.test(m)) return 'progress';
  if (/(posture|assess|test|mobility|tight)/.test(m)) return 'assessment';
  if (/(soccer|sprint|agility|game|match|speed)/.test(m)) return 'sports';
  if (/(workout|exercise|set|rep|weight|today|program|train|swap|replace|machine)/.test(m)) return 'training';
  return 'head';
}

export class MockCoach implements CoachProvider {
  async reply(message: string, c: CoachContext): Promise<CoachReply> {
    if (RED_FLAGS.test(message)) {
      return { agent: 'head', safety: true, text: `${c.name}, stop the exercise now. Sit or lie down somewhere safe. If you have chest pain, trouble breathing, fainting, or numbness, call emergency services immediately. I've paused today's workout — please don't continue until a medical professional says it's safe.` };
    }
    const agent = route(message);
    const t = c.today;
    switch (agent) {
      case 'nutrition':
        if (c.isYouth) return { agent, text: 'For young athletes, the goal is fuelling growth and performance: regular meals with protein, carbohydrates, fruit and vegetables, plus water before, during and after training. I don\'t give calorie restriction plans to young athletes — a parent or registered dietitian should guide any specific plan.' };
        return { agent, text: c.calories ? `Today's estimated target is about ${c.calories} kcal with ${c.proteinG} g protein. These are estimates — we'll adjust based on your weekly trend. Try to include protein at every meal and drink water before your workout.` : 'Complete your profile measurements and I can estimate your daily calorie and protein targets.' };
      case 'recovery':
        if (c.readiness) return { agent, text: `Your readiness today is ${c.readiness.score}/100 (${c.readiness.decision.replace(/_/g, ' ')}). ${c.readiness.reasons.join(' ')} If any pain is sharp or getting worse, stop and get it checked by a professional.` };
        return { agent, text: 'Let\'s do a quick recovery check-in first — sleep, energy, soreness, pain and stress — so I can adjust today\'s session safely.' };
      case 'progress':
        return { agent, text: c.adherencePct !== undefined ? `You've completed ${c.adherencePct}% of your planned workouts so far. ${c.lastAdjustment ? `Latest program change: ${c.lastAdjustment}` : 'Keep confirming your sets so I can track your strength trend.'}` : 'Once you finish a few workouts, I\'ll show your adherence, volume and strength trends here.' };
      case 'assessment':
        return { agent, text: 'Movement observations from the assessment are possible patterns, not diagnoses. Your corrective warm-up targets them each session, and we\'ll retest at your next milestone to see what\'s improved.' };
      case 'sports':
        return { agent, text: c.isYouth ? 'Speed and agility work is coached for technique first — quality reps with full rest. Make sure an adult is supervising sprint and jump drills.' : 'Sport performance work focuses on quality, explosive reps with full recovery between efforts.' };
      case 'training':
        if (!t) return { agent, text: 'Today is a recovery day. Light walking and the mobility routine will help you feel ready for your next session.' };
        return { agent, text: `Today${t.dayNumber ? ` (Day ${t.dayNumber})` : ''} is ${t.title}: ${t.focus}, about ${t.minutes} minutes${c.phaseName ? ` in ${c.phaseName}` : ''}. ${t.firstExercise ? `We start with ${t.firstExercise}.` : ''} If a machine is taken, tap "Replace" on any exercise and I'll give you an alternative that uses the same muscles.${t.milestone ? ` Today is also your ${t.milestone}.` : ''}` };
      default:
        return { agent: 'head', text: `Hi ${c.name}, I'm ZAK. I can explain today's workout, swap an exercise, check your recovery, review your progress, or answer nutrition questions. What do you need?` };
    }
  }
}

export const coach: CoachProvider = new MockCoach();
