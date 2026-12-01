import { READINESS_QUESTIONS, evaluateSafety, type SafetyGate } from './safety';
import { ageFromDob, type Equipment, type Goals, type Profile, type ProgramType } from './types';

export type CategoryKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';

export const CATEGORIES: Record<CategoryKey, string> = {
  A: 'Health and exercise readiness',
  B: 'Goals and lifestyle',
  C: 'Body composition and measurements',
  D: 'Static posture',
  E: 'Dynamic movement',
  F: 'Mobility and flexibility',
  G: 'Balance and stability',
  H: 'Muscular endurance and strength',
  I: 'Cardiorespiratory fitness',
  J: 'Youth and sports performance',
};

export type FieldType = 'number' | 'boolean' | 'choice' | 'multi' | 'text' | 'body_map' | 'photo';

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  unit?: string;
  options?: { value: string; label: string }[];
  sided?: boolean; // record left and right separately
  optional?: boolean;
  min?: number;
  max?: number;
}

export interface Context {
  profile: Profile;
  program: ProgramType;
  goals?: Goals;
  safety: SafetyGate;
  age: number;
}

export type Exertion = 'none' | 'low' | 'moderate' | 'high' | 'impact';

export interface AssessmentItem {
  id: string;
  category: CategoryKey;
  subcategory: string;
  kind: 'question' | 'test';
  prompt: string;
  fields: Field[];
  exertion: Exertion;
  appliesTo?: (c: Context) => boolean;
  // Test-only metadata
  why?: string;
  equipment?: Equipment[];
  instructions?: string[];
  safety?: string[];
  camera?: string;
  allowMedia?: boolean;
  protocol?: string;
  videoUrl?: string | null;
  interpret?: (values: Record<string, unknown>, c: Context) => Interpretation | null;
}

export interface Interpretation {
  summary: string;
  level?: 'needs_work' | 'fair' | 'good' | 'excellent';
  flags?: string[];
  source: 'observed' | 'estimated' | 'self_reported' | 'calculated';
}

export type ItemStatus = 'answered' | 'skipped' | 'unable';

export interface AssessmentResult {
  itemId: string;
  status: ItemStatus;
  values: Record<string, unknown>;
  recordedAt: string;
  protocol?: string;
  units?: Record<string, string>;
  source: 'self_reported' | 'measured' | 'observed' | 'ai_estimate';
  confidence: 'low' | 'medium' | 'high';
  mediaUrls?: string[];
  attempt: number;
  interpretation?: Interpretation | null;
}

const yes = (label: string, key = 'value'): Field => ({ key, label, type: 'boolean' });
const num = (key: string, label: string, unit?: string, extra: Partial<Field> = {}): Field => ({ key, label, type: 'number', unit, ...extra });
const choice = (key: string, label: string, opts: [string, string][], extra: Partial<Field> = {}): Field =>
  ({ key, label, type: 'choice', options: opts.map(([value, l]) => ({ value, label: l })), ...extra });
const multi = (key: string, label: string, opts: [string, string][], extra: Partial<Field> = {}): Field =>
  ({ key, label, type: 'multi', options: opts.map(([value, l]) => ({ value, label: l })), ...extra });

const isYouth = (c: Context) => c.age < 18;
const isAdult = (c: Context) => c.age >= 18;
// Cones and balls are cheap field items — always offered; the user can mark a test 'unable' if missing.
const has = (c: Context, e: Equipment) => e === 'cones' || e === 'soccer_ball' || c.profile.equipment.includes(e) || c.profile.access !== 'home';
const beginnerish = (c: Context) => c.profile.experience === 'none' || c.profile.experience === 'beginner' || c.program === 'beginner';
const older = (c: Context) => c.age >= 50 || c.program === 'over_50';
const sportsy = (c: Context) => ['sports_performance', 'youth_soccer', 'strength_conditioning'].includes(c.program) || isYouth(c);

const SQUAT_COMPS: [string, string][] = [
  ['feet_turn_out', 'Feet turn outward'], ['foot_pronation', 'Feet flatten / arches collapse'],
  ['knees_in', 'Knees move inward'], ['knees_out', 'Knees move outward'], ['forward_lean', 'Excessive forward lean'],
  ['arms_fall', 'Arms fall forward'], ['low_back_arch', 'Lower back arches'], ['heel_lift', 'Heels lift'],
  ['asym_shift', 'Weight shifts to one side'], ['none', 'None observed'],
];

/** Possible contributing factors per compensation (NASM-informed). Presented as hypotheses, never as diagnoses. */
export const COMPENSATION_GUIDE: Record<string, { possiblyTight: string[]; possiblyWeak: string[]; followUp: string[]; region: string }> = {
  feet_turn_out: { possiblyTight: ['calves', 'outer hamstring'], possiblyWeak: ['tibialis', 'inner hamstring'], followUp: ['F_ankle_dorsiflexion'], region: 'feet' },
  foot_pronation: { possiblyTight: ['calves', 'peroneals'], possiblyWeak: ['tibialis', 'glute medius'], followUp: ['F_ankle_dorsiflexion', 'G_single_leg_balance'], region: 'feet' },
  knees_in: { possiblyTight: ['adductors', 'TFL'], possiblyWeak: ['glute medius', 'glute maximus'], followUp: ['E_single_leg_squat', 'F_hip_internal_rotation'], region: 'knees' },
  knees_out: { possiblyTight: ['piriformis', 'outer hamstring'], possiblyWeak: ['adductors', 'inner hamstring'], followUp: ['F_hip_external_rotation'], region: 'knees' },
  forward_lean: { possiblyTight: ['calves', 'hip flexors'], possiblyWeak: ['tibialis', 'glute maximus', 'core'], followUp: ['F_ankle_dorsiflexion', 'F_hip_flexor'], region: 'hips' },
  arms_fall: { possiblyTight: ['lats', 'chest'], possiblyWeak: ['mid/lower trapezius', 'rhomboids'], followUp: ['F_shoulder_flexion'], region: 'shoulders' },
  low_back_arch: { possiblyTight: ['hip flexors', 'lats', 'lower back'], possiblyWeak: ['glute maximus', 'deep core'], followUp: ['F_hip_flexor', 'G_dead_bug'], region: 'lumbar' },
  heel_lift: { possiblyTight: ['calves'], possiblyWeak: ['tibialis'], followUp: ['F_ankle_dorsiflexion'], region: 'ankles' },
  asym_shift: { possiblyTight: ['adductors (shift side)', 'TFL (opposite side)'], possiblyWeak: ['glute medius'], followUp: ['E_single_leg_squat', 'G_single_leg_balance'], region: 'hips' },
};

export const ITEMS: AssessmentItem[] = [
  // ---------------- A. Health and readiness ----------------
  ...READINESS_QUESTIONS.map<AssessmentItem>((q) => ({
    id: `A_par_${q.id}`, category: 'A', subcategory: 'Readiness screening', kind: 'question', prompt: q.text, fields: [yes('Yes / No')], exertion: 'none',
    appliesTo: q.appliesTo ? (c: Context) => q.appliesTo!(c.profile) : undefined,
  })),
  { id: 'A_medications', category: 'A', subcategory: 'Medical history', kind: 'question', prompt: 'List any medications you take regularly (or leave blank).', fields: [{ key: 'value', label: 'Medications', type: 'text', optional: true }], exertion: 'none' },
  { id: 'A_injuries', category: 'A', subcategory: 'Injuries', kind: 'question', prompt: 'Do you have any previous injuries we should know about?', fields: [{ key: 'value', label: 'Injuries', type: 'text', optional: true }], exertion: 'none' },
  { id: 'A_pain', category: 'A', subcategory: 'Current pain', kind: 'question', prompt: 'Where, if anywhere, do you currently feel pain?', exertion: 'none',
    fields: [multi('value', 'Pain areas', [['none', 'No pain'], ['neck', 'Neck'], ['shoulder', 'Shoulder'], ['low_back', 'Lower back'], ['hip', 'Hip'], ['knee', 'Knee'], ['ankle', 'Ankle / foot'], ['wrist', 'Wrist']])] },
  { id: 'A_resting_hr', category: 'A', subcategory: 'Vitals', kind: 'test', prompt: "Let's measure your resting heart rate.", exertion: 'none', protocol: '60-second radial pulse after 5 minutes seated rest',
    why: 'Resting heart rate is a simple baseline for cardiovascular fitness and recovery.', equipment: ['bodyweight'],
    instructions: ['Sit quietly for 5 minutes.', 'Place two fingers on the thumb side of your wrist.', 'Count beats for 60 seconds, or use a heart-rate monitor.'],
    safety: ['Do this before caffeine or exercise.'], camera: 'Not needed.', allowMedia: false,
    fields: [num('bpm', 'Resting heart rate', 'bpm', { min: 30, max: 140 })],
    interpret: (v) => {
      const bpm = Number(v.bpm); if (!bpm) return null;
      return { source: 'observed', summary: `Resting heart rate ${bpm} bpm.`, level: bpm < 60 ? 'excellent' : bpm < 70 ? 'good' : bpm <= 80 ? 'fair' : 'needs_work', flags: bpm > 100 ? ['Elevated resting heart rate — consider medical review.'] : [] };
    } },
  { id: 'A_blood_pressure', category: 'A', subcategory: 'Vitals', kind: 'question', prompt: 'If you know your recent blood pressure, enter it. Otherwise skip.', exertion: 'none',
    fields: [num('systolic', 'Systolic', 'mmHg', { optional: true }), num('diastolic', 'Diastolic', 'mmHg', { optional: true })] },
  { id: 'A_sleep', category: 'A', subcategory: 'Lifestyle', kind: 'question', prompt: 'How would you rate your sleep quality over the last two weeks?', exertion: 'none',
    fields: [choice('value', 'Sleep quality', [['poor', 'Poor'], ['fair', 'Fair'], ['good', 'Good'], ['excellent', 'Excellent']]), num('hours', 'Average hours per night', 'h', { optional: true })] },
  { id: 'A_stress', category: 'A', subcategory: 'Lifestyle', kind: 'question', prompt: 'How stressed have you felt recently, from 1 (calm) to 10 (extremely stressed)?', exertion: 'none', fields: [num('value', 'Stress', '/10', { min: 1, max: 10 })] },
  { id: 'A_energy', category: 'A', subcategory: 'Lifestyle', kind: 'question', prompt: 'How are your daily energy levels, from 1 (exhausted) to 10 (excellent)?', exertion: 'none', fields: [num('value', 'Energy', '/10', { min: 1, max: 10 })] },

  // ---------------- B. Goals and lifestyle ----------------
  { id: 'B_primary_goal', category: 'B', subcategory: 'Goals', kind: 'question', prompt: 'What is your primary goal?', exertion: 'none',
    fields: [choice('value', 'Primary goal', [['fat_loss', 'Lose fat'], ['muscle_gain', 'Build muscle'], ['recomposition', 'Body recomposition'], ['strength', 'Get stronger'], ['endurance', 'Improve endurance'], ['mobility', 'Move better'], ['posture', 'Improve posture'], ['sports_performance', 'Sports performance'], ['general_health', 'General health']])] },
  { id: 'B_secondary_goal', category: 'B', subcategory: 'Goals', kind: 'question', prompt: 'And your secondary goal?', exertion: 'none',
    fields: [choice('value', 'Secondary goal', [['fat_loss', 'Lose fat'], ['muscle_gain', 'Build muscle'], ['strength', 'Get stronger'], ['endurance', 'Improve endurance'], ['mobility', 'Move better'], ['posture', 'Improve posture'], ['general_health', 'General health']], { optional: true })] },
  { id: 'B_focus_regions', category: 'B', subcategory: 'Goals', kind: 'question', prompt: 'Tap the body areas you most want to develop.', exertion: 'none', fields: [{ key: 'value', label: 'Focus areas', type: 'body_map' }] },
  { id: 'B_timeline', category: 'B', subcategory: 'Goals', kind: 'question', prompt: 'What is your target timeline in weeks?', exertion: 'none', fields: [num('value', 'Timeline', 'weeks', { min: 2, max: 104, optional: true })] },
  { id: 'B_enjoy', category: 'B', subcategory: 'Lifestyle', kind: 'question', prompt: 'What activities do you enjoy?', exertion: 'none', fields: [{ key: 'value', label: 'Activities', type: 'text', optional: true }] },
  { id: 'B_barriers', category: 'B', subcategory: 'Lifestyle', kind: 'question', prompt: 'What has stopped you from reaching your goals before?', exertion: 'none',
    fields: [multi('value', 'Barriers', [['time', 'Time'], ['motivation', 'Motivation'], ['knowledge', 'Not knowing what to do'], ['injury', 'Injury or pain'], ['consistency', 'Consistency'], ['nutrition', 'Nutrition'], ['other', 'Other']])] },

  // ---------------- C. Body composition ----------------
  { id: 'C_weight', category: 'C', subcategory: 'Body weight', kind: 'test', prompt: "Let's record your weight.", exertion: 'none', protocol: 'Morning, after bathroom, before food, light clothing',
    why: 'Weight is one of several trends we track; it is never the only measure of progress.', equipment: ['bodyweight'], instructions: ['Weigh yourself first thing in the morning.', 'Use the same scale each time.'], safety: [], camera: 'Not needed.', allowMedia: false,
    fields: [num('kg', 'Weight', 'kg', { min: 20, max: 300 })], appliesTo: (c) => isAdult(c) || c.program !== 'youth_soccer' },
  { id: 'C_circumferences', category: 'C', subcategory: 'Circumference measurements', kind: 'test', prompt: 'Now some tape-measure circumferences.', exertion: 'none', protocol: 'Flexible tape, snug not compressing, relaxed muscles',
    why: 'Circumferences show changes in body shape that the scale misses and are used to estimate body fat.', equipment: ['bodyweight'],
    instructions: ['Stand relaxed.', 'Keep the tape level and snug without compressing the skin.', 'Waist: at the navel. Hips: widest part of the buttocks. Neck: below the larynx.', 'Measure twice and enter the average.'],
    safety: [], camera: 'Not needed.', allowMedia: false, appliesTo: isAdult,
    fields: [
      num('neck', 'Neck', 'cm', { optional: true }), num('shoulders', 'Shoulders', 'cm', { optional: true }), num('chest', 'Chest', 'cm', { optional: true }),
      num('upper_arm', 'Upper arm', 'cm', { optional: true, sided: true }), num('forearm', 'Forearm', 'cm', { optional: true, sided: true }),
      num('waist', 'Waist', 'cm', { optional: true }), num('abdomen', 'Abdomen', 'cm', { optional: true }), num('hips', 'Hips', 'cm', { optional: true }),
      num('thigh', 'Upper thigh', 'cm', { optional: true, sided: true }), num('above_knee', 'Above knee', 'cm', { optional: true, sided: true }), num('calf', 'Calf', 'cm', { optional: true, sided: true }),
    ] },
  { id: 'C_body_fat_measured', category: 'C', subcategory: 'Body fat', kind: 'question', prompt: 'Do you have a measured body-fat percentage from DEXA, BIA, or calipers? Enter it, or skip and we will estimate from measurements.', exertion: 'none', appliesTo: isAdult,
    fields: [num('pct', 'Body fat', '%', { optional: true, min: 3, max: 70 }), choice('method', 'Method', [['dexa', 'DEXA'], ['bia', 'Bioimpedance scale'], ['calipers', 'Skinfold calipers'], ['other', 'Other']], { optional: true })] },
  { id: 'C_progress_photos', category: 'C', subcategory: 'Progress photos', kind: 'test', prompt: 'Optional baseline progress photos.', exertion: 'none', protocol: 'Standardized: same light, distance 2.5 m, camera at hip height',
    why: 'Photos let you see changes over time. They are private and never used to estimate body fat.', equipment: ['bodyweight'],
    instructions: ['Use the same location and lighting each time.', 'Wear fitted clothing.', 'Take front, side, and back photos.'], safety: [], camera: 'Phone at hip height, 2.5 m away, full body in frame.', allowMedia: true,
    fields: [{ key: 'front', label: 'Front', type: 'photo', optional: true }, { key: 'side', label: 'Side', type: 'photo', optional: true }, { key: 'back', label: 'Back', type: 'photo', optional: true }] },

  // ---------------- D. Static posture ----------------
  { id: 'D_posture', category: 'D', subcategory: 'Static posture', kind: 'test', prompt: "Let's look at your standing posture.", exertion: 'none', protocol: 'Four-view static posture (self or partner observation)',
    why: 'Posture gives clues about which areas may need mobility or strengthening. These are visual observations, not clinical findings.', equipment: ['bodyweight'],
    instructions: ['Stand relaxed, barefoot, feet hip-width.', 'Have a partner take front, back, left and right photos, or use a mirror.', 'Tick anything you or your partner notice.'],
    safety: [], camera: 'Phone at chest height, 3 m away, whole body visible, plain background.', allowMedia: true,
    fields: [
      multi('observations', 'What do you notice?', [['forward_head', 'Head forward of shoulders'], ['rounded_shoulders', 'Rounded shoulders'], ['anterior_tilt', 'Excessive arch in lower back'], ['knee_valgus', 'Knees angle inward'], ['foot_pronation', 'Flat / rolling-in feet'], ['shoulder_asym', 'One shoulder higher'], ['hip_asym', 'One hip higher'], ['none', 'Nothing notable']]),
      { key: 'front', label: 'Front photo', type: 'photo', optional: true }, { key: 'back', label: 'Back photo', type: 'photo', optional: true },
      { key: 'left', label: 'Left photo', type: 'photo', optional: true }, { key: 'right', label: 'Right photo', type: 'photo', optional: true },
    ],
    interpret: (v) => {
      const obs = ((v.observations as string[]) ?? []).filter((o) => o !== 'none');
      return { source: 'observed', summary: obs.length ? `Visual observations: ${obs.join(', ').replace(/_/g, ' ')}. These are possible patterns, not diagnoses.` : 'No notable postural observations.', flags: obs };
    } },

  // ---------------- E. Dynamic movement ----------------
  { id: 'E_overhead_squat', category: 'E', subcategory: 'Overhead squat assessment', kind: 'test', prompt: 'The overhead squat assessment.', exertion: 'low', protocol: 'NASM-style OHSA, 5 reps, front and side views',
    why: 'The overhead squat shows how your ankles, knees, hips, and shoulders work together, revealing possible compensations.', equipment: ['bodyweight'],
    instructions: ['Stand barefoot, feet shoulder-width, toes forward.', 'Raise arms overhead, elbows straight.', 'Squat as if sitting in a chair, then stand. Do 5 slow reps.', 'Watch from the front, then from the side.'],
    safety: ['Stop if you feel pain.', 'Squat only to a comfortable depth.'], camera: 'Front view at knee height 3 m away, then side view.', allowMedia: true,
    fields: [multi('front', 'Front view', SQUAT_COMPS), multi('side', 'Side view', SQUAT_COMPS)],
    interpret: (v) => {
      const comps = [...new Set([...((v.front as string[]) ?? []), ...((v.side as string[]) ?? [])])].filter((x) => x !== 'none');
      if (!comps.length) return { source: 'observed', summary: 'No compensations observed in the overhead squat.', level: 'good', flags: [] };
      return { source: 'observed', summary: `Possible compensations: ${comps.join(', ').replace(/_/g, ' ')}.`, level: comps.length > 2 ? 'needs_work' : 'fair', flags: comps };
    } },
  { id: 'E_single_leg_squat', category: 'E', subcategory: 'Single-leg squat', kind: 'test', prompt: 'Single-leg squat assessment.', exertion: 'low', protocol: '5 reps per leg to comfortable depth',
    why: 'Shows hip and knee control on one leg — important for walking, stairs, running, and sport.', equipment: ['bodyweight'],
    instructions: ['Stand on one leg, hands on hips.', 'Squat to a comfortable depth and return. 5 reps each side.'], safety: ['Hold a support if balance is a concern.'], camera: 'Front view at knee height.', allowMedia: true,
    appliesTo: (c) => !older(c) || c.profile.experience !== 'none',
    fields: [multi('left', 'Left leg', [['knee_in', 'Knee moves inward'], ['hip_drop', 'Hip drops'], ['trunk_rotation', 'Trunk rotates'], ['lost_balance', 'Lost balance'], ['none', 'Controlled']]), multi('right', 'Right leg', [['knee_in', 'Knee moves inward'], ['hip_drop', 'Hip drops'], ['trunk_rotation', 'Trunk rotates'], ['lost_balance', 'Lost balance'], ['none', 'Controlled']])] },
  { id: 'E_sit_to_stand', category: 'E', subcategory: 'Functional movement', kind: 'test', prompt: 'Sit-to-stand movement check.', exertion: 'low', protocol: '5 reps from standard chair, arms crossed',
    why: 'A key everyday movement that reflects leg strength and control.', equipment: ['bodyweight'], instructions: ['Sit on a chair, arms crossed.', 'Stand up fully and sit down 5 times.'], safety: ['Use a sturdy chair against a wall.'], camera: 'Side view.', allowMedia: true,
    appliesTo: (c) => older(c) || beginnerish(c),
    fields: [num('seconds', 'Time for 5 reps', 's', { optional: true }), multi('notes', 'Observations', [['used_hands', 'Needed hands'], ['knees_in', 'Knees moved inward'], ['forward_lean', 'Large forward lean'], ['none', 'Smooth']])] },
  { id: 'E_push_pull', category: 'E', subcategory: 'Push and pull', kind: 'test', prompt: 'Pushing and pulling movement check.', exertion: 'low', protocol: '10 controlled reps each (band or cable, light)',
    why: 'Checks how your shoulders and upper back move under light load.', equipment: ['bands'], instructions: ['Using a light band or cable, do 10 slow presses, then 10 slow rows.', 'Note anything that changes.'], safety: ['Very light resistance only.'], camera: 'Side view.', allowMedia: true,
    fields: [multi('push', 'Push', [['low_back_arch', 'Lower back arched'], ['shoulder_elevation', 'Shoulders shrugged'], ['head_forward', 'Head jutted forward'], ['none', 'Controlled']]), multi('pull', 'Pull', [['low_back_arch', 'Lower back arched'], ['shoulder_elevation', 'Shoulders shrugged'], ['head_forward', 'Head jutted forward'], ['none', 'Controlled']])] },
  { id: 'E_hip_hinge', category: 'E', subcategory: 'Hip hinge', kind: 'test', prompt: 'Hip hinge check.', exertion: 'low', protocol: 'Dowel along spine, 5 reps',
    why: 'Hinging protects your back when lifting and is the basis of deadlifts and many glute exercises.', equipment: ['bodyweight'], instructions: ['Hold a broomstick along your spine touching head, upper back, and tailbone.', 'Push hips back keeping all three contact points.', '5 reps.'], safety: ['Stop if your back hurts.'], camera: 'Side view at hip height.', allowMedia: true,
    fields: [choice('quality', 'Result', [['good', 'Kept all contact points'], ['lost_contact', 'Lost a contact point'], ['squatted', 'Bent knees a lot instead of hinging']])] },
  { id: 'E_landing', category: 'E', subcategory: 'Single-leg landing', kind: 'test', prompt: 'Single-leg landing check.', exertion: 'impact', protocol: 'Hop from low step, stick landing 2 s',
    why: 'Landing mechanics are linked to knee injury risk in sport.', equipment: ['box'], instructions: ['Stand on a low step on one leg.', 'Drop off and land on the same leg, holding 2 seconds.', '3 reps each side.'], safety: ['Only if pain-free and an adult is supervising for youth.'], camera: 'Front view at knee height.', allowMedia: true,
    appliesTo: (c) => sportsy(c) && c.safety.allowHighImpact,
    fields: [multi('left', 'Left', [['knee_in', 'Knee caved in'], ['stiff', 'Stiff landing'], ['lost_balance', 'Lost balance'], ['none', 'Controlled']]), multi('right', 'Right', [['knee_in', 'Knee caved in'], ['stiff', 'Stiff landing'], ['lost_balance', 'Lost balance'], ['none', 'Controlled']])] },

  // ---------------- F. Mobility ----------------
  { id: 'F_ankle_dorsiflexion', category: 'F', subcategory: 'Ankle', kind: 'test', prompt: 'Ankle knee-to-wall test.', exertion: 'none', protocol: 'Weight-bearing lunge test (cm from wall)',
    why: 'Ankle mobility affects squatting, lunging, and landing.', equipment: ['bodyweight'], instructions: ['Face a wall, toe a set distance from it.', 'Drive the knee to touch the wall with heel down.', 'Move the foot back until you just can. Measure toe-to-wall distance.'], safety: [], camera: 'Side view at floor level.', allowMedia: true,
    fields: [num('cm', 'Toe-to-wall distance', 'cm', { sided: true, min: 0, max: 25 })],
    interpret: (v) => {
      const l = Number(v.cm_left), r = Number(v.cm_right); if (!l && !r) return null;
      const low = Math.min(l || 99, r || 99);
      return { source: 'observed', summary: `Knee-to-wall: left ${l || '—'} cm, right ${r || '—'} cm.`, level: low < 8 ? 'needs_work' : low < 10 ? 'fair' : 'good', flags: low < 8 ? ['limited_ankle_mobility'] : [] };
    } },
  { id: 'F_hip_flexor', category: 'F', subcategory: 'Hip', kind: 'test', prompt: 'Hip flexor length (modified Thomas test).', exertion: 'none', protocol: 'Modified Thomas test',
    why: 'Tight hip flexors can contribute to lower-back arching and limit glute function.', equipment: ['bench'], instructions: ['Sit at the end of a sturdy table or bed.', 'Lie back hugging one knee to chest.', 'Let the other leg hang. Note whether the thigh rests flat.'], safety: ['Use a sturdy surface.'], camera: 'Side view.', allowMedia: true,
    fields: [choice('left', 'Left thigh', [['flat', 'Rests flat'], ['raised', 'Thigh lifts off'], ['knee_straight', 'Knee straightens']]), choice('right', 'Right thigh', [['flat', 'Rests flat'], ['raised', 'Thigh lifts off'], ['knee_straight', 'Knee straightens']])] },
  { id: 'F_hamstring', category: 'F', subcategory: 'Hip', kind: 'test', prompt: 'Hamstring flexibility (active straight-leg raise).', exertion: 'none', protocol: 'Active straight-leg raise',
    why: 'Hamstring flexibility affects hinging, running, and lower-back comfort.', equipment: ['bodyweight'], instructions: ['Lie on your back, legs straight.', 'Raise one straight leg as high as you can without bending the knee.', 'Note where the ankle reaches.'], safety: [], camera: 'Side view.', allowMedia: true,
    fields: [choice('left', 'Left', [['below_knee', 'Below opposite knee'], ['mid_thigh', 'Mid-thigh'], ['above_thigh', 'Above mid-thigh (~70°+)']]), choice('right', 'Right', [['below_knee', 'Below opposite knee'], ['mid_thigh', 'Mid-thigh'], ['above_thigh', 'Above mid-thigh (~70°+)']])] },
  { id: 'F_hip_internal_rotation', category: 'F', subcategory: 'Hip', kind: 'test', prompt: 'Seated hip internal rotation.', exertion: 'none', protocol: 'Seated, estimate degrees', why: 'Hip rotation affects squat depth and knee alignment.', equipment: ['bodyweight'], instructions: ['Sit at the edge of a chair, knees at 90°.', 'Swing the foot outward (rotating the hip inward) without lifting the thigh.', 'Estimate the angle.'], safety: [], camera: 'Front view.', allowMedia: true,
    appliesTo: (c) => !beginnerish(c) || c.program === 'corrective', fields: [num('deg', 'Internal rotation', '°', { sided: true, min: 0, max: 60 })] },
  { id: 'F_hip_external_rotation', category: 'F', subcategory: 'Hip', kind: 'test', prompt: 'Seated hip external rotation.', exertion: 'none', protocol: 'Seated, estimate degrees', why: 'External rotation supports hip stability and athletic movement.', equipment: ['bodyweight'], instructions: ['Sit at the edge of a chair, knees at 90°.', 'Swing the foot inward without lifting the thigh.', 'Estimate the angle.'], safety: [], camera: 'Front view.', allowMedia: true,
    appliesTo: (c) => !beginnerish(c) || c.program === 'corrective', fields: [num('deg', 'External rotation', '°', { sided: true, min: 0, max: 70 })] },
  { id: 'F_thoracic_rotation', category: 'F', subcategory: 'Spine', kind: 'test', prompt: 'Seated thoracic rotation.', exertion: 'none', protocol: 'Seated, stick across shoulders', why: 'Upper-back rotation supports posture, overhead movement, and sports.', equipment: ['bodyweight'], instructions: ['Sit with a stick across your shoulders, knees together.', 'Rotate as far as possible each way, hips still.', 'Estimate the angle.'], safety: [], camera: 'Overhead or front.', allowMedia: true,
    fields: [num('deg', 'Rotation', '°', { sided: true, min: 0, max: 90 })] },
  { id: 'F_shoulder_flexion', category: 'F', subcategory: 'Shoulder', kind: 'test', prompt: 'Overhead reach (shoulder flexion) against a wall.', exertion: 'none', protocol: 'Back-to-wall shoulder flexion', why: 'Overhead mobility is needed for safe pressing and pulling.', equipment: ['bodyweight'], instructions: ['Stand with back, head, and hips on a wall, lower back flat.', 'Raise straight arms overhead toward the wall.', 'Note whether your thumbs touch the wall without arching.'], safety: [], camera: 'Side view.', allowMedia: true,
    fields: [choice('left', 'Left', [['touch', 'Touches wall'], ['short', 'Falls short'], ['arch', 'Only with back arching']]), choice('right', 'Right', [['touch', 'Touches wall'], ['short', 'Falls short'], ['arch', 'Only with back arching']])] },
  { id: 'F_shoulder_reach', category: 'F', subcategory: 'Shoulder', kind: 'test', prompt: 'Back-scratch shoulder reach.', exertion: 'none', protocol: 'Apley back-scratch, distance between fingers', why: 'Combines shoulder rotation in both directions and reveals side-to-side differences.', equipment: ['bodyweight'], instructions: ['Reach one hand over the shoulder and the other up the back.', 'Measure the gap between middle fingers (negative if overlapping).', 'Repeat on the other side.'], safety: [], camera: 'Back view.', allowMedia: true,
    fields: [num('cm', 'Gap between fingers', 'cm', { sided: true, min: -30, max: 50 })] },

  // ---------------- G. Balance and stability ----------------
  { id: 'G_single_leg_balance', category: 'G', subcategory: 'Static balance', kind: 'test', prompt: 'Single-leg balance, eyes open.', exertion: 'none', protocol: 'Eyes open, max 60 s', why: 'Balance underpins injury prevention, athletic movement, and healthy ageing.', equipment: ['bodyweight'], instructions: ['Stand on one leg, hands on hips.', 'Time how long you can hold without the foot touching down (max 60 s).'], safety: ['Stand next to a wall or chair.'], camera: 'Not needed.', allowMedia: false,
    fields: [num('seconds', 'Time held', 's', { sided: true, min: 0, max: 60 })],
    interpret: (v) => {
      const l = Number(v.seconds_left), r = Number(v.seconds_right); if (!l && !r) return null;
      const low = Math.min(l || 0, r || 0);
      return { source: 'observed', summary: `Single-leg balance: left ${l || 0} s, right ${r || 0} s.`, level: low >= 45 ? 'excellent' : low >= 30 ? 'good' : low >= 15 ? 'fair' : 'needs_work' };
    } },
  { id: 'G_tandem_stance', category: 'G', subcategory: 'Static balance', kind: 'test', prompt: 'Tandem stance.', exertion: 'none', protocol: 'Heel-to-toe, max 30 s', why: 'A safe balance screen, especially for older adults.', equipment: ['bodyweight'], instructions: ['Stand heel-to-toe.', 'Hold up to 30 seconds.'], safety: ['Stand next to a wall.'], camera: 'Not needed.', allowMedia: false, appliesTo: older,
    fields: [num('seconds', 'Time held', 's', { min: 0, max: 30 })] },
  { id: 'G_dead_bug', category: 'G', subcategory: 'Core stability', kind: 'test', prompt: 'Dead bug control.', exertion: 'low', protocol: '10 slow alternating reps', why: 'Shows whether you can keep your trunk stable while your limbs move.', equipment: ['bodyweight'], instructions: ['Lie on your back, arms up, hips and knees at 90°.', 'Slowly extend opposite arm and leg, 10 alternating reps.', 'Note whether your lower back lifts.'], safety: [], camera: 'Side view at floor level.', allowMedia: true,
    fields: [choice('quality', 'Result', [['controlled', 'Back stayed flat'], ['some_lift', 'Back lifted on some reps'], ['unable', 'Could not control']])] },
  { id: 'G_bird_dog', category: 'G', subcategory: 'Core stability', kind: 'test', prompt: 'Bird dog control.', exertion: 'low', protocol: '5 reps per side, 3 s hold', why: 'Tests trunk and hip stability against rotation.', equipment: ['bodyweight'], instructions: ['On hands and knees, extend opposite arm and leg.', 'Hold 3 seconds. 5 reps per side.'], safety: [], camera: 'Side view.', allowMedia: true,
    appliesTo: (c) => c.program === 'corrective' || beginnerish(c) || older(c),
    fields: [choice('quality', 'Result', [['controlled', 'Steady, no rotation'], ['wobble', 'Hips rotated or wobbled'], ['unable', 'Could not perform']])] },

  // ---------------- H. Strength and endurance ----------------
  { id: 'H_pushup', category: 'H', subcategory: 'Upper-body endurance', kind: 'test', prompt: 'Push-up test.', exertion: 'moderate', protocol: 'Max reps with good form (standard or from knees), no time limit',
    why: 'Measures upper-body muscular endurance and sets your starting push volume.', equipment: ['bodyweight'], instructions: ['Choose standard or knee push-ups.', 'Lower until your chest is a fist-width from the floor.', 'Count reps until form breaks.'], safety: ['Stop if you feel shoulder or wrist pain.'], camera: 'Side view at floor level.', allowMedia: true,
    fields: [choice('variant', 'Variant', [['standard', 'Standard'], ['knees', 'From knees'], ['incline', 'Hands on bench']]), num('reps', 'Repetitions', 'reps', { min: 0, max: 150 }), num('rpe', 'Effort (RPE)', '/10', { optional: true, min: 1, max: 10 })],
    interpret: (v) => {
      const reps = Number(v.reps); if (Number.isNaN(reps)) return null;
      const lvl = v.variant === 'standard' ? (reps >= 30 ? 'excellent' : reps >= 15 ? 'good' : reps >= 8 ? 'fair' : 'needs_work') : (reps >= 25 ? 'good' : reps >= 10 ? 'fair' : 'needs_work');
      return { source: 'observed', summary: `${reps} ${v.variant ?? ''} push-ups.`, level: lvl };
    } },
  { id: 'H_plank', category: 'H', subcategory: 'Core endurance', kind: 'test', prompt: 'Front plank hold.', exertion: 'moderate', protocol: 'Forearm plank, max 120 s, stop at form break', why: 'Core endurance supports posture and protects the back.', equipment: ['bodyweight'], instructions: ['Forearms under shoulders, body straight.', 'Hold until hips sag or rise. Max 2 minutes.'], safety: ['Stop if your back hurts.'], camera: 'Side view at floor level.', allowMedia: true,
    fields: [num('seconds', 'Time held', 's', { min: 0, max: 600 })],
    interpret: (v) => { const s = Number(v.seconds); if (!s && s !== 0) return null; return { source: 'observed', summary: `Plank ${s} s.`, level: s >= 90 ? 'excellent' : s >= 60 ? 'good' : s >= 30 ? 'fair' : 'needs_work' }; } },
  { id: 'H_side_plank', category: 'H', subcategory: 'Core endurance', kind: 'test', prompt: 'Side plank hold.', exertion: 'moderate', protocol: 'Max 90 s per side', why: 'Lateral core endurance and side-to-side balance.', equipment: ['bodyweight'], instructions: ['Elbow under shoulder, hips lifted.', 'Hold until hips drop. Max 90 s per side.'], safety: [], camera: 'Front view.', allowMedia: true,
    appliesTo: (c) => !older(c), fields: [num('seconds', 'Time held', 's', { sided: true, min: 0, max: 300 })] },
  { id: 'H_chair_stand', category: 'H', subcategory: 'Lower-body strength', kind: 'test', prompt: '30-second chair stand.', exertion: 'moderate', protocol: '30-second chair stand (Rikli & Jones)', why: 'A validated measure of lower-body strength for older adults.', equipment: ['bodyweight'], instructions: ['Sit in a chair, arms crossed.', 'Stand fully and sit as many times as possible in 30 seconds.'], safety: ['Chair against a wall.'], camera: 'Side view.', allowMedia: true,
    appliesTo: (c) => older(c) || c.program === 'over_40', fields: [num('reps', 'Repetitions', 'reps', { min: 0, max: 50 })] },
  { id: 'H_squat_endurance', category: 'H', subcategory: 'Lower-body endurance', kind: 'test', prompt: 'Bodyweight squat endurance (60 s).', exertion: 'moderate', protocol: 'Max controlled squats in 60 s', why: 'Lower-body muscular endurance baseline.', equipment: ['bodyweight'], instructions: ['Squat to a chair height and stand, as many as possible in 60 s with good form.'], safety: ['Stop if knees hurt.'], camera: 'Side view.', allowMedia: true,
    appliesTo: (c) => !older(c), fields: [num('reps', 'Repetitions', 'reps', { min: 0, max: 100 }), num('rpe', 'Effort (RPE)', '/10', { optional: true })] },
  { id: 'H_submax_strength', category: 'H', subcategory: 'Strength benchmarks', kind: 'test', prompt: 'Submaximal strength benchmarks (gym).', exertion: 'high', protocol: 'Load for 8–10 reps leaving 2 in reserve; 1RM estimated (Epley)',
    why: 'Sets your starting weights without a risky maximal lift.', equipment: ['machines'], instructions: ['Warm up with light sets.', 'For each machine, choose a weight you can lift 8–10 times leaving about 2 reps in reserve.', 'Record weight and reps.'], safety: ['Never test to failure.', 'Not required for beginners.'], camera: 'Optional photo of weight stack.', allowMedia: true,
    appliesTo: (c) => isAdult(c) && !beginnerish(c) && c.profile.access !== 'home' && c.safety.allowExertionTests,
    fields: [num('chest_press_kg', 'Chest press weight', 'kg', { optional: true }), num('chest_press_reps', 'Chest press reps', 'reps', { optional: true }),
      num('lat_pulldown_kg', 'Lat pulldown weight', 'kg', { optional: true }), num('lat_pulldown_reps', 'Lat pulldown reps', 'reps', { optional: true }),
      num('leg_press_kg', 'Leg press weight', 'kg', { optional: true }), num('leg_press_reps', 'Leg press reps', 'reps', { optional: true })] },
  { id: 'H_grip', category: 'H', subcategory: 'Grip strength', kind: 'test', prompt: 'Grip strength (dynamometer).', exertion: 'moderate', protocol: 'Hand dynamometer, best of 3', why: 'Grip strength relates to overall strength and healthy ageing.', equipment: ['bodyweight'], instructions: ['Squeeze the dynamometer as hard as possible for 3 seconds.', 'Best of 3 per hand.'], safety: [], camera: 'Photo of display optional.', allowMedia: true,
    fields: [{ key: 'has_device', label: 'I have a hand dynamometer', type: 'boolean' }, num('kg', 'Grip', 'kg', { sided: true, optional: true })] },

  // ---------------- I. Cardiorespiratory ----------------
  { id: 'I_protocol_choice', category: 'I', subcategory: 'Protocol', kind: 'question', prompt: 'Which cardio test can you do today?', exertion: 'none', appliesTo: (c) => c.safety.allowExertionTests,
    fields: [choice('value', 'Protocol', [['rockport', 'Rockport 1-mile walk'], ['six_min_walk', '6-minute walk'], ['step_test', '3-minute step test'], ['talk_test', 'Talk test only'], ['none', 'Skip for now']])] },
  { id: 'I_rockport', category: 'I', subcategory: 'Walk test', kind: 'test', prompt: 'Rockport 1-mile walk test.', exertion: 'moderate', protocol: 'Rockport 1-mile walk (Kline 1987)',
    why: 'Estimates aerobic fitness (VO₂max) to set your cardio training zones.', equipment: ['bodyweight'], instructions: ['Warm up 5 minutes.', 'Walk exactly 1 mile (1.6 km) as briskly as possible on flat ground — no running.', 'Record your time and heart rate immediately at the finish.'], safety: ['Stop if you have chest pain, dizziness, or severe breathlessness.'], camera: 'Not needed.', allowMedia: false,
    appliesTo: (c) => isAdult(c) && c.safety.allowExertionTests,
    fields: [num('distance_miles', 'Distance', 'miles', { min: 0.5, max: 2 }), num('time_min', 'Time', 'min', { min: 8, max: 40 }), num('finish_hr', 'Finish heart rate', 'bpm', { min: 60, max: 220 }), num('rpe', 'Effort (RPE)', '/10', { optional: true }), { key: 'symptoms', label: 'Any symptoms?', type: 'text', optional: true }] },
  { id: 'I_six_min_walk', category: 'I', subcategory: 'Walk test', kind: 'test', prompt: '6-minute walk test.', exertion: 'low', protocol: '6MWT (ATS 2002) — distance in 6 minutes', why: 'A safe functional endurance measure.', equipment: ['bodyweight'], instructions: ['Walk a measured flat course as far as possible in 6 minutes.', 'You may slow down or rest.', 'Record distance and heart rate.'], safety: ['Stop with chest pain or dizziness.'], camera: 'Not needed.', allowMedia: false,
    appliesTo: (c) => c.safety.allowExertionTests, fields: [num('meters', 'Distance', 'm', { min: 50, max: 1200 }), num('hr', 'Finish heart rate', 'bpm', { optional: true }), num('hr_1min', 'Heart rate 1 min after', 'bpm', { optional: true })] },
  { id: 'I_step_test', category: 'I', subcategory: 'Step test', kind: 'test', prompt: '3-minute step test.', exertion: 'moderate', protocol: 'YMCA 3-minute step test, 30 cm step, 96 bpm metronome', why: 'Heart-rate recovery after stepping reflects aerobic fitness.', equipment: ['box'], instructions: ['Step up-up-down-down on a 30 cm step at 24 steps per minute for 3 minutes.', 'Sit immediately and count your pulse for 60 seconds.'], safety: ['Stop if dizzy.'], camera: 'Not needed.', allowMedia: false,
    appliesTo: (c) => isAdult(c) && c.safety.allowExertionTests, fields: [num('recovery_hr', '1-minute recovery heart rate', 'bpm', { min: 50, max: 200 })] },
  { id: 'I_talk_test', category: 'I', subcategory: 'Intensity', kind: 'test', prompt: 'Talk test.', exertion: 'low', protocol: 'Talk test', why: 'A simple way to set your comfortable cardio intensity.', equipment: ['bodyweight'], instructions: ['Walk or cycle briskly for 5 minutes.', 'Try to say a full sentence.'], safety: [], camera: 'Not needed.', allowMedia: false,
    fields: [choice('value', 'Result', [['easy', 'Could sing'], ['comfortable', 'Could talk but not sing'], ['hard', 'Only a few words']])], appliesTo: (c) => c.safety.allowExertionTests },

  // ---------------- J. Youth / sports performance ----------------
  { id: 'J_sport_profile', category: 'J', subcategory: 'Sport profile', kind: 'question', prompt: 'Tell me about your sport.', exertion: 'none', appliesTo: sportsy,
    fields: [{ key: 'sport', label: 'Sport', type: 'text' }, { key: 'position', label: 'Position', type: 'text', optional: true },
      choice('level', 'Competition level', [['recreational', 'Recreational'], ['club', 'Club'], ['academy', 'Academy / elite youth'], ['school', 'School team'], ['adult_amateur', 'Adult amateur'], ['pro', 'Professional']]),
      num('practices_per_week', 'Practices per week', '', { optional: true }), num('matches_per_week', 'Matches per week', '', { optional: true }),
      choice('season', 'Season', [['off', 'Off-season'], ['pre', 'Pre-season'], ['in', 'In-season']]), { key: 'goals', label: 'Season goals', type: 'text', optional: true }] },
  { id: 'J_supervision', category: 'J', subcategory: 'Supervision', kind: 'question', prompt: 'Is a parent, guardian, or coach present to supervise the performance tests?', exertion: 'none', appliesTo: isYouth, fields: [yes('Supervisor present')] },
  { id: 'J_sprints', category: 'J', subcategory: 'Speed', kind: 'test', prompt: 'Sprint tests (10 / 20 / 30 m).', exertion: 'impact', protocol: 'Standing start, best of 2, hand or app timed',
    why: 'Acceleration and top speed are key in most field sports.', equipment: ['cones'], instructions: ['Mark 0, 10, 20 and 30 m with cones.', 'From a standing start, sprint through 30 m.', 'A partner records split times. Best of 2 with full rest.'], safety: ['Full warm-up first.', 'Youth: adult supervision required.'], camera: 'Side-on at the 10 m mark if using a timing app.', allowMedia: true,
    appliesTo: (c) => sportsy(c) && c.safety.allowHighImpact,
    fields: [num('s10', '10 m', 's', { optional: true }), num('s20', '20 m', 's', { optional: true }), num('s30', '30 m', 's', { optional: true }), choice('timing', 'Timing method', [['hand', 'Stopwatch'], ['app', 'Video app'], ['gates', 'Timing gates']])] },
  { id: 'J_jumps', category: 'J', subcategory: 'Power', kind: 'test', prompt: 'Vertical jump and standing broad jump.', exertion: 'impact', protocol: 'Best of 3 each',
    why: 'Jump tests measure lower-body power.', equipment: ['bodyweight'], instructions: ['Vertical: reach-mark on a wall, jump and touch as high as possible; measure the difference.', 'Broad: two-foot take-off and landing; measure to the back heel.'], safety: ['Land softly.', 'Youth: adult supervision required.'], camera: 'Side view.', allowMedia: true,
    appliesTo: (c) => sportsy(c) && c.safety.allowHighImpact, fields: [num('vertical_cm', 'Vertical jump', 'cm', { optional: true }), num('broad_cm', 'Broad jump', 'cm', { optional: true })] },
  { id: 'J_agility', category: 'J', subcategory: 'Agility', kind: 'test', prompt: 'Agility tests.', exertion: 'impact', protocol: '5-10-5 pro-agility and/or T-test, best of 2',
    why: 'Change-of-direction speed is crucial in soccer and most court/field sports.', equipment: ['cones'], instructions: ['5-10-5: start at middle cone, sprint 5 m right, 10 m left, 5 m back through the middle.', 'T-test: follow the standard T layout.'], safety: ['Good footwear and a non-slip surface.'], camera: 'Wide front view.', allowMedia: true,
    appliesTo: (c) => sportsy(c) && c.safety.allowHighImpact, fields: [num('pro_agility_s', '5-10-5 time', 's', { optional: true }), num('t_test_s', 'T-test time', 's', { optional: true }), num('illinois_s', 'Illinois time', 's', { optional: true })] },
  { id: 'J_endurance', category: 'J', subcategory: 'Endurance', kind: 'test', prompt: 'Progressive shuttle run.', exertion: 'high', protocol: '20 m progressive shuttle (beep test) or Yo-Yo IR1 where appropriate',
    why: 'Repeated-sprint endurance matters for match fitness.', equipment: ['cones'], instructions: ['Run 20 m shuttles in time with the audio beeps.', 'Record the last level and shuttle completed.'], safety: ['Stop with dizziness or chest pain.', 'Youth: supervision required.'], camera: 'Not needed.', allowMedia: false,
    appliesTo: (c) => sportsy(c) && c.safety.allowExertionTests, fields: [num('level', 'Level', '', { optional: true }), num('shuttle', 'Shuttle', '', { optional: true })] },
  { id: 'J_soccer_skills', category: 'J', subcategory: 'Soccer skills', kind: 'test', prompt: 'Soccer skills: dribbling, passing, ball control.', exertion: 'moderate', protocol: 'Cone dribble time, 10-pass accuracy at 10 m, juggling count',
    why: 'Sport-specific coordination baselines guide technical work.', equipment: ['cones', 'soccer_ball'], instructions: ['Dribble through 6 cones 1 m apart and back; record time.', 'Pass 10 balls at a 1 m target from 10 m; count hits.', 'Juggle and count max touches.'], safety: [], camera: 'Wide side view.', allowMedia: true,
    appliesTo: (c) => c.program === 'youth_soccer' || /soccer|football/i.test(String(c.goals?.enjoys ?? '')),
    fields: [num('dribble_s', 'Dribble time', 's', { optional: true }), num('pass_hits', 'Passing hits / 10', '', { optional: true, min: 0, max: 10 }), num('juggles', 'Max juggles', '', { optional: true })] },
];

export const ITEM_BY_ID: Record<string, AssessmentItem> = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

const PROGRAM_CATEGORIES: Record<ProgramType, CategoryKey[]> = {
  transformation_40: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  women_sculpt: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  men_muscle: ['A', 'B', 'C', 'D', 'E', 'F', 'H', 'I'],
  fat_loss_preserve: ['A', 'B', 'C', 'D', 'E', 'F', 'H', 'I'],
  general_fitness: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  corrective: ['A', 'B', 'D', 'E', 'F', 'G'],
  strength_conditioning: ['A', 'B', 'C', 'E', 'F', 'G', 'H', 'I', 'J'],
  sports_performance: ['A', 'B', 'E', 'F', 'G', 'H', 'I', 'J'],
  youth_soccer: ['A', 'B', 'E', 'F', 'G', 'H', 'J'],
  over_40: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  over_50: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  home: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  gym: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  mobility: ['A', 'B', 'D', 'E', 'F', 'G'],
  beginner: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
  custom: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
};

export function buildContext(profile: Profile, program: ProgramType, results: Record<string, AssessmentResult>, goals?: Goals, clearanceConfirmed = false): Context {
  const par: Record<string, boolean> = {};
  for (const [id, r] of Object.entries(results)) if (id.startsWith('A_par_') && r.status === 'answered') par[id.slice(6)] = Boolean(r.values.value);
  const pain = ((results.A_pain?.values.value as string[]) ?? []).filter((p) => p !== 'none');
  const bp = results.A_blood_pressure?.values;
  const safety = evaluateSafety(profile, par, {
    clearanceConfirmed, painAreas: pain, restingHr: Number(results.A_resting_hr?.values.bpm) || undefined,
    systolic: Number(bp?.systolic) || undefined, diastolic: Number(bp?.diastolic) || undefined,
  });
  return { profile, program, goals, safety, age: ageFromDob(profile.dateOfBirth) };
}

/** Ordered list of items applicable to this user/program. Recomputed as answers change (e.g. safety gate). */
export function applicableItems(ctx: Context, results: Record<string, AssessmentResult> = {}): AssessmentItem[] {
  const cats = PROGRAM_CATEGORIES[ctx.program];
  const protocol = results.I_protocol_choice?.values.value as string | undefined;
  const youthUnsupervised = ctx.age < 18 && !(results.J_supervision?.status === 'answered' && results.J_supervision.values.value === true);
  return ITEMS.filter((i) => {
    if (!cats.includes(i.category)) return false;
    if (i.appliesTo && !i.appliesTo(ctx)) return false;
    if (!ctx.safety.allowExertionTests && (i.exertion === 'moderate' || i.exertion === 'high' || i.exertion === 'impact')) return false;
    if (youthUnsupervised && (i.exertion === 'impact' || i.exertion === 'high')) return false;
    if (i.category === 'I' && i.kind === 'test' && protocol) {
      const map: Record<string, string> = { rockport: 'I_rockport', six_min_walk: 'I_six_min_walk', step_test: 'I_step_test', talk_test: 'I_talk_test' };
      if (protocol === 'none') return false;
      if (map[protocol] !== i.id) return false;
    }
    if (i.equipment && i.kind === 'test' && !i.equipment.every((e) => e === 'bodyweight' || has(ctx, e))) return false;
    return true;
  });
}

export interface SessionState {
  total: number;
  completed: number;
  next: AssessmentItem | null;
  currentCategory: CategoryKey | null;
  categories: { key: CategoryKey; title: string; total: number; completed: number }[];
  safety: SafetyGate;
  done: boolean;
}

export function sessionState(ctx: Context, results: Record<string, AssessmentResult>): SessionState {
  const items = applicableItems(ctx, results);
  const next = items.find((i) => !results[i.id]) ?? null;
  const byCat = new Map<CategoryKey, { total: number; completed: number }>();
  for (const i of items) {
    const c = byCat.get(i.category) ?? { total: 0, completed: 0 };
    c.total++; if (results[i.id]) c.completed++;
    byCat.set(i.category, c);
  }
  const completed = items.filter((i) => results[i.id]).length;
  return {
    total: items.length, completed, next, currentCategory: next?.category ?? null,
    categories: [...byCat.entries()].map(([key, v]) => ({ key, title: CATEGORIES[key], ...v })),
    safety: ctx.safety, done: !next,
  };
}

export function validateAnswer(item: AssessmentItem, values: Record<string, unknown>): string[] {
  const errors: string[] = [];
  for (const f of item.fields) {
    const keys = f.sided ? [`${f.key}_left`, `${f.key}_right`] : [f.key];
    for (const k of keys) {
      const v = values[k];
      const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
      if (empty) { if (!f.optional && f.type !== 'photo') errors.push(`${f.label}${f.sided ? ` (${k.endsWith('left') ? 'left' : 'right'})` : ''} is required`); continue; }
      if (f.type === 'number') {
        const n = Number(v);
        if (Number.isNaN(n)) errors.push(`${f.label} must be a number`);
        else if ((f.min !== undefined && n < f.min) || (f.max !== undefined && n > f.max)) errors.push(`${f.label} must be between ${f.min} and ${f.max}`);
      }
      if (f.type === 'choice' && f.options && !f.options.some((o) => o.value === v)) errors.push(`${f.label} has an invalid option`);
      if (f.type === 'multi' && f.options && (!Array.isArray(v) || v.some((x) => !f.options!.some((o) => o.value === x)))) errors.push(`${f.label} has an invalid option`);
    }
  }
  return errors;
}

export function recordAnswer(
  ctx: Context, item: AssessmentItem, status: ItemStatus, values: Record<string, unknown>,
  previous?: AssessmentResult, opts: { source?: AssessmentResult['source']; mediaUrls?: string[]; now?: Date } = {},
): AssessmentResult {
  if (status === 'answered') {
    const errs = validateAnswer(item, values);
    if (errs.length) throw new AssessmentValidationError(errs);
  }
  const units = Object.fromEntries(item.fields.filter((f) => f.unit).map((f) => [f.key, f.unit!]));
  const source = opts.source ?? (item.kind === 'question' ? 'self_reported' : 'measured');
  return {
    itemId: item.id, status, values: status === 'answered' ? values : {}, recordedAt: (opts.now ?? new Date()).toISOString(),
    protocol: item.protocol, units, source, confidence: source === 'measured' ? 'medium' : source === 'ai_estimate' ? 'low' : 'medium',
    mediaUrls: opts.mediaUrls, attempt: (previous?.attempt ?? 0) + 1,
    interpretation: status === 'answered' && item.interpret ? item.interpret(values, ctx) : null,
  };
}

export class AssessmentValidationError extends Error {
  constructor(public errors: string[]) { super(errors.join('; ')); }
}

/** Short conversational lead-in ZAK uses when entering a new category. */
export function categoryIntro(cat: CategoryKey): string {
  const intros: Record<CategoryKey, string> = {
    A: "First, a few health questions so I can keep your training safe. Answer honestly — there are no wrong answers.",
    B: "Now let's talk about what you want to achieve.",
    C: "Next, some measurements. These give us a baseline to track change beyond the scale.",
    D: "Let's look at your posture. These are visual observations, not a diagnosis.",
    E: "Time to move. I'll watch how your body works together through a few movements.",
    F: "Now some mobility checks. We'll compare left and right sides.",
    G: "Balance and stability next.",
    H: "Let's measure your strength and endurance. Stop any test if something hurts.",
    I: "Now your cardiovascular fitness. Choose a test you can do safely today.",
    J: "Finally, athletic performance tests.",
  };
  return intros[cat];
}
