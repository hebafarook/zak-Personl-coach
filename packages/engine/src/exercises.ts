import type { Equipment, MuscleGroup, OptPhase } from './types';

export type ExerciseCategory =
  | 'foam_roll' | 'stretch' | 'mobility' | 'activation' | 'core' | 'balance' | 'plyometric'
  | 'resistance' | 'speed_agility' | 'cardio';

export type MovementPattern =
  | 'squat' | 'hinge' | 'lunge' | 'push_horizontal' | 'push_vertical' | 'pull_horizontal'
  | 'pull_vertical' | 'core_stability' | 'rotation' | 'isolation' | 'locomotion' | 'none';

export type PainArea = 'knee' | 'low_back' | 'shoulder' | 'wrist' | 'hip' | 'ankle' | 'neck';

export interface Exercise {
  id: string;
  name: string;
  category: ExerciseCategory;
  pattern: MovementPattern;
  primary: MuscleGroup[];
  secondary: MuscleGroup[];
  equipment: Equipment[]; // all required
  difficulty: 1 | 2 | 3;
  phases: OptPhase[];
  technique: string[];
  breathing: string;
  mistakes: string[];
  safety: string;
  regression?: string;
  progression?: string;
  alternatives: string[];
  stresses: PainArea[];
  /** Licensed or original media only; null until uploaded through admin. */
  videoUrl: string | null;
  captionsUrl: string | null;
}

type Def = Omit<Exercise, 'videoUrl' | 'captionsUrl' | 'alternatives' | 'stresses'> &
  Partial<Pick<Exercise, 'alternatives' | 'stresses'>>;

const ex = (d: Def): Exercise => ({ alternatives: [], stresses: [], videoUrl: null, captionsUrl: null, ...d });

const ALL: OptPhase[] = [1, 2, 3, 4, 5];

export const EXERCISES: Exercise[] = [
  // ---------- Foam rolling (inhibit) ----------
  ex({ id: 'roll_calves', name: 'Foam Roll — Calves', category: 'foam_roll', pattern: 'none', primary: ['calves'], secondary: [], equipment: ['foam_roller'], difficulty: 1, phases: ALL,
    technique: ['Sit with the roller under your calves.', 'Lift hips and roll slowly from ankle to below the knee.', 'Pause on tender spots for 30–60 seconds.'],
    breathing: 'Breathe slowly and relax the muscle while holding tender spots.', mistakes: ['Rolling too fast', 'Rolling behind the knee'], safety: 'Avoid rolling directly over bones, joints, or areas with pain, swelling, or bruising.',
    alternatives: ['stretch_calf_wall'] }),
  ex({ id: 'roll_it_band_tfl', name: 'Foam Roll — TFL / Outer Hip', category: 'foam_roll', pattern: 'none', primary: ['abductors'], secondary: ['hip_flexors'], equipment: ['foam_roller'], difficulty: 1, phases: ALL,
    technique: ['Lie on your side with the roller just below the front of the hip bone.', 'Support with forearm and top leg.', 'Make small rolls and hold tender spots 30–60 seconds.'],
    breathing: 'Slow nasal breaths.', mistakes: ['Rolling over the hip bone', 'Holding breath'], safety: 'Stop if you feel sharp or radiating pain.' }),
  ex({ id: 'roll_adductors', name: 'Foam Roll — Adductors', category: 'foam_roll', pattern: 'none', primary: ['adductors'], secondary: [], equipment: ['foam_roller'], difficulty: 1, phases: ALL,
    technique: ['Lie face down with one thigh out to the side on the roller.', 'Roll from just above the knee toward the groin.', 'Hold tender spots 30–60 seconds.'],
    breathing: 'Relaxed breathing.', mistakes: ['Rolling too close to the groin'], safety: 'Use gentle pressure.' }),
  ex({ id: 'roll_lats', name: 'Foam Roll — Lats', category: 'foam_roll', pattern: 'none', primary: ['lats'], secondary: [], equipment: ['foam_roller'], difficulty: 1, phases: ALL,
    technique: ['Lie on your side with the roller under your armpit, arm overhead, thumb up.', 'Roll slowly down the side of the back.', 'Hold tender spots.'],
    breathing: 'Slow breaths.', mistakes: ['Rolling onto the lower back'], safety: 'Keep the neck relaxed.' }),
  ex({ id: 'roll_thoracic', name: 'Foam Roll — Thoracic Spine', category: 'foam_roll', pattern: 'none', primary: ['upper_back'], secondary: [], equipment: ['foam_roller'], difficulty: 1, phases: ALL,
    technique: ['Lie on your back with the roller under the mid back, hands supporting your head.', 'Lift hips and roll from mid back to upper back.', 'Do not roll the lower back.'],
    breathing: 'Exhale as you extend over the roller.', mistakes: ['Rolling the lumbar spine', 'Pulling on the neck'], safety: 'Avoid if you have osteoporosis unless cleared.', stresses: ['neck'] }),

  // ---------- Stretching (lengthen) ----------
  ex({ id: 'stretch_calf_wall', name: 'Standing Calf Stretch', category: 'stretch', pattern: 'none', primary: ['calves'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Hands on a wall, step one foot back.', 'Keep back heel down and toes forward.', 'Lean in until a stretch is felt; hold 30 seconds.'],
    breathing: 'Breathe normally.', mistakes: ['Back foot turned out', 'Heel lifting'], safety: 'Mild stretch only, no pain.' }),
  ex({ id: 'stretch_hip_flexor_kneeling', name: 'Kneeling Hip Flexor Stretch', category: 'stretch', pattern: 'none', primary: ['hip_flexors'], secondary: ['quads'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Half-kneel with the back knee on a cushion.', 'Squeeze the glute of the back leg and tuck the pelvis slightly.', 'Shift forward gently; hold 30 seconds.'],
    breathing: 'Slow breaths.', mistakes: ['Arching the lower back', 'Leaning too far forward'], safety: 'Pad the knee.', stresses: ['knee'] }),
  ex({ id: 'stretch_lat_ball', name: 'Lat Stretch on Ball or Bench', category: 'stretch', pattern: 'none', primary: ['lats'], secondary: ['shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Kneel, place forearms on a bench or ball.', 'Sit hips back and let the chest drop.', 'Hold 30 seconds.'],
    breathing: 'Exhale to sink deeper.', mistakes: ['Arching the low back excessively'], safety: 'Stop with shoulder pinching.', stresses: ['shoulder'] }),
  ex({ id: 'stretch_pec_doorway', name: 'Doorway Chest Stretch', category: 'stretch', pattern: 'none', primary: ['chest'], secondary: ['shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Forearm on a door frame, elbow at shoulder height.', 'Step through until a chest stretch is felt.', 'Hold 30 seconds per side.'],
    breathing: 'Breathe normally.', mistakes: ['Shrugging', 'Rotating the trunk'], safety: 'No tingling in the arm.', stresses: ['shoulder'] }),
  ex({ id: 'stretch_hamstring_supine', name: 'Supine Hamstring Stretch with Strap', category: 'stretch', pattern: 'none', primary: ['hamstrings'], secondary: ['calves'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Lie on your back, strap or towel around one foot.', 'Raise the straight leg until a stretch is felt.', 'Hold 30 seconds.'],
    breathing: 'Relaxed breaths.', mistakes: ['Bending the knee', 'Lifting the hips'], safety: 'Stop with radiating leg pain.' }),
  ex({ id: 'stretch_adductor_standing', name: 'Standing Adductor Stretch', category: 'stretch', pattern: 'none', primary: ['adductors'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Stand wide, shift weight to one side bending that knee.', 'Keep the other leg straight.', 'Hold 30 seconds.'],
    breathing: 'Breathe normally.', mistakes: ['Knee caving in on the bent leg'], safety: 'Mild stretch only.' }),
  ex({ id: 'stretch_upper_trap', name: 'Upper Trapezius Stretch', category: 'stretch', pattern: 'none', primary: ['neck'], secondary: ['shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Sit tall, tuck chin slightly.', 'Tilt ear toward shoulder.', 'Hold 30 seconds per side.'],
    breathing: 'Slow breaths.', mistakes: ['Pulling hard on the head'], safety: 'Gentle only; stop with dizziness.', stresses: ['neck'] }),

  // ---------- Mobility ----------
  ex({ id: 'mob_ankle_knee_wall', name: 'Ankle Knee-to-Wall Mobilization', category: 'mobility', pattern: 'none', primary: ['calves'], secondary: ['tibialis'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Face a wall in a split stance.', 'Drive the front knee toward the wall over the toes, heel down.', '10 controlled reps per side.'],
    breathing: 'Exhale as the knee moves forward.', mistakes: ['Heel lifting', 'Knee collapsing inward'], safety: 'Pain-free range only.', stresses: ['ankle'] }),
  ex({ id: 'mob_thoracic_open_book', name: 'Open Book Thoracic Rotation', category: 'mobility', pattern: 'rotation', primary: ['upper_back'], secondary: ['chest'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Lie on your side, knees bent at 90°.', 'Rotate the top arm open, following it with your eyes.', '8–10 reps per side.'],
    breathing: 'Exhale as you rotate open.', mistakes: ['Knees separating', 'Forcing range'], safety: 'Stop if shoulder pain occurs.' }),
  ex({ id: 'mob_worlds_greatest', name: "World's Greatest Stretch", category: 'mobility', pattern: 'lunge', primary: ['hip_flexors'], secondary: ['upper_back', 'hamstrings'], equipment: ['bodyweight'], difficulty: 2, phases: ALL,
    technique: ['Step into a long lunge, hands inside the front foot.', 'Rotate and reach the inside arm to the ceiling.', 'Return and straighten the front leg; 5 per side.'],
    breathing: 'Exhale during the reach.', mistakes: ['Back knee collapsing', 'Rushing'], safety: 'Use a shorter stance if hips are tight.', stresses: ['knee'] }),
  ex({ id: 'mob_cat_cow', name: 'Cat–Cow', category: 'mobility', pattern: 'none', primary: ['lower_back'], secondary: ['upper_back'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['On hands and knees, round the spine up.', 'Then let the chest drop and lift the head.', '8–10 slow reps.'],
    breathing: 'Inhale into extension, exhale into flexion.', mistakes: ['Moving only the neck'], safety: 'Pad knees; pain-free range.', stresses: ['wrist'] }),

  // ---------- Activation ----------
  ex({ id: 'act_glute_bridge', name: 'Glute Bridge', category: 'activation', pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings', 'core'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Lie on your back, knees bent, feet hip-width.', 'Brace, squeeze glutes and lift hips until in line with knees and shoulders.', 'Lower with control.'],
    breathing: 'Exhale as you lift, inhale as you lower.', mistakes: ['Arching the lower back', 'Pushing through toes', 'Knees falling in'], safety: 'Stop with back pain; reduce range.',
    progression: 'act_single_leg_bridge', alternatives: ['act_band_clamshell'] }),
  ex({ id: 'act_single_leg_bridge', name: 'Single-Leg Glute Bridge', category: 'activation', pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings', 'core'], equipment: ['bodyweight'], difficulty: 2, phases: ALL,
    technique: ['Bridge position, extend one leg.', 'Lift hips keeping the pelvis level.', 'Lower with control.'],
    breathing: 'Exhale on the lift.', mistakes: ['Pelvis dropping on one side'], safety: 'Stop with hamstring cramping; regress.', regression: 'act_glute_bridge' }),
  ex({ id: 'act_band_clamshell', name: 'Band Clamshell', category: 'activation', pattern: 'isolation', primary: ['abductors', 'glutes'], secondary: [], equipment: ['bands'], difficulty: 1, phases: ALL,
    technique: ['Lie on your side, knees bent, band above knees.', 'Keep feet together and open the top knee.', 'Do not roll the pelvis back.'],
    breathing: 'Exhale as the knee opens.', mistakes: ['Rolling backward', 'Moving too quickly'], safety: 'Pain-free range.', alternatives: ['act_band_lateral_walk'] }),
  ex({ id: 'act_band_lateral_walk', name: 'Band Lateral Walk', category: 'activation', pattern: 'locomotion', primary: ['abductors', 'glutes'], secondary: ['quads'], equipment: ['bands'], difficulty: 1, phases: ALL,
    technique: ['Band above knees or at ankles, quarter-squat.', 'Step sideways keeping tension and toes forward.', '10–15 steps each direction.'],
    breathing: 'Steady breathing.', mistakes: ['Knees caving', 'Feet turning out'], safety: 'Keep steps controlled.' }),
  ex({ id: 'act_ball_wall_squat_cobra', name: 'Floor Cobra (Prone Y-T)', category: 'activation', pattern: 'isolation', primary: ['upper_back'], secondary: ['lower_back', 'shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Lie face down, arms by sides, chin tucked.', 'Squeeze shoulder blades back and down, lift chest slightly, thumbs out.', 'Hold 1–2 seconds per rep.'],
    breathing: 'Exhale as you lift.', mistakes: ['Lifting the head', 'Shrugging'], safety: 'Small range; avoid back pain.', stresses: ['low_back'] }),
  ex({ id: 'act_band_pull_apart', name: 'Band Pull-Apart', category: 'activation', pattern: 'pull_horizontal', primary: ['upper_back'], secondary: ['shoulders'], equipment: ['bands'], difficulty: 1, phases: ALL,
    technique: ['Hold a band at shoulder height, arms straight.', 'Pull the band apart squeezing shoulder blades.', 'Return slowly.'],
    breathing: 'Exhale as you pull.', mistakes: ['Shrugging', 'Arching the back'], safety: 'Use a light band.' }),
  ex({ id: 'act_chin_tuck', name: 'Chin Tucks', category: 'activation', pattern: 'isolation', primary: ['neck'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Sit or stand tall.', 'Glide the chin straight back, making a double chin.', 'Hold 2–3 seconds, 10 reps.'],
    breathing: 'Breathe normally.', mistakes: ['Tilting the head down'], safety: 'Stop with dizziness.' }),
  ex({ id: 'act_tib_raise', name: 'Tibialis Raises', category: 'activation', pattern: 'isolation', primary: ['tibialis'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Lean against a wall, heels 30 cm from it.', 'Lift toes toward shins, lower slowly.', '15–20 reps.'],
    breathing: 'Breathe normally.', mistakes: ['Bending knees'], safety: 'Stop with shin pain.' }),

  // ---------- Core ----------
  ex({ id: 'core_dead_bug', name: 'Dead Bug', category: 'core', pattern: 'core_stability', primary: ['core'], secondary: ['hip_flexors'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Lie on your back, arms up, hips and knees at 90°.', 'Press lower back gently into the floor.', 'Extend opposite arm and leg slowly, return, switch.'],
    breathing: 'Exhale fully as you extend.', mistakes: ['Lower back arching', 'Moving fast'], safety: 'Reduce range if the back lifts.', progression: 'core_plank', alternatives: ['core_bird_dog'] }),
  ex({ id: 'core_bird_dog', name: 'Bird Dog', category: 'core', pattern: 'core_stability', primary: ['core', 'lower_back'], secondary: ['glutes', 'shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2, 3],
    technique: ['On hands and knees, neutral spine.', 'Extend opposite arm and leg without rotating.', 'Hold 2 seconds, return.'],
    breathing: 'Exhale as you extend.', mistakes: ['Hips rotating', 'Arching back'], safety: 'Pad knees.', stresses: ['wrist'], alternatives: ['core_dead_bug'] }),
  ex({ id: 'core_plank', name: 'Front Plank', category: 'core', pattern: 'core_stability', primary: ['core'], secondary: ['shoulders', 'glutes'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Forearms under shoulders, legs extended.', 'Straight line from head to heels, glutes squeezed.', 'Hold for prescribed time.'],
    breathing: 'Short, controlled breaths while braced.', mistakes: ['Sagging hips', 'Hips too high', 'Holding breath'], safety: 'Drop to knees if the back sags.', regression: 'core_dead_bug', progression: 'core_side_plank', stresses: ['shoulder'] }),
  ex({ id: 'core_side_plank', name: 'Side Plank', category: 'core', pattern: 'core_stability', primary: ['obliques'], secondary: ['abductors', 'shoulders'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2, 3, 4],
    technique: ['Lie on your side, elbow under shoulder.', 'Lift hips to form a straight line.', 'Hold.'],
    breathing: 'Controlled breathing.', mistakes: ['Hips dropping', 'Rotating forward'], safety: 'Bend knees to regress.', regression: 'core_plank', stresses: ['shoulder'] }),
  ex({ id: 'core_pallof_press', name: 'Cable/Band Pallof Press', category: 'core', pattern: 'rotation', primary: ['obliques', 'core'], secondary: ['shoulders'], equipment: ['bands'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Stand side-on to an anchored band at chest height.', 'Press hands straight out without letting the torso rotate.', 'Hold 2 seconds, return.'],
    breathing: 'Exhale as you press.', mistakes: ['Rotating toward the anchor'], safety: 'Use light resistance first.' }),
  ex({ id: 'core_ball_crunch', name: 'Stability Ball Crunch', category: 'core', pattern: 'core_stability', primary: ['core'], secondary: ['obliques'], equipment: ['stability_ball'], difficulty: 2, phases: [2, 3],
    technique: ['Lie with the ball under your mid back, feet flat.', 'Curl the ribcage toward the pelvis.', 'Lower slowly.'],
    breathing: 'Exhale on the curl.', mistakes: ['Pulling on the neck'], safety: 'Keep feet wide for balance.', stresses: ['neck'] }),

  // ---------- Balance ----------
  ex({ id: 'bal_single_leg_stand', name: 'Single-Leg Balance', category: 'balance', pattern: 'none', primary: ['glutes'], secondary: ['calves', 'core'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Stand tall on one leg, slight knee bend.', 'Keep the pelvis level.', 'Hold 20–30 seconds.'],
    breathing: 'Steady breathing.', mistakes: ['Hip hiking', 'Knee locking'], safety: 'Stand next to a wall or chair.', progression: 'bal_single_leg_reach', stresses: ['ankle'] }),
  ex({ id: 'bal_single_leg_reach', name: 'Single-Leg Balance Reach', category: 'balance', pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings', 'core'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Balance on one leg.', 'Reach the free foot forward, side, and back without touching down.', 'Keep knee tracking over toes.'],
    breathing: 'Steady breathing.', mistakes: ['Knee caving', 'Losing posture'], safety: 'Use support as needed.', regression: 'bal_single_leg_stand', stresses: ['knee', 'ankle'] }),
  ex({ id: 'bal_step_up_balance', name: 'Step-Up to Balance', category: 'balance', pattern: 'lunge', primary: ['glutes', 'quads'], secondary: ['calves', 'core'], equipment: ['box'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Step onto a low box and drive to stand on one leg.', 'Hold the top for 2 seconds.', 'Step down with control.'],
    breathing: 'Exhale on the step up.', mistakes: ['Pushing off the back foot', 'Knee caving'], safety: 'Start with a low step.', stresses: ['knee'] }),

  // ---------- Plyometric / power ----------
  ex({ id: 'plyo_squat_jump_stabilize', name: 'Squat Jump with Stabilization', category: 'plyometric', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2],
    technique: ['Squat slightly and jump vertically.', 'Land softly with knees over toes.', 'Hold the landing 3–5 seconds.'],
    breathing: 'Exhale on the jump.', mistakes: ['Knees caving on landing', 'Stiff landing'], safety: 'Only when pain-free and landing mechanics are adequate.', progression: 'plyo_squat_jump', stresses: ['knee', 'ankle'] }),
  ex({ id: 'plyo_squat_jump', name: 'Repeated Squat Jumps', category: 'plyometric', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['calves'], equipment: ['bodyweight'], difficulty: 3, phases: [5],
    technique: ['Jump as high as possible.', 'Land softly and immediately repeat.', 'Maintain knee alignment.'],
    breathing: 'Exhale on each jump.', mistakes: ['Knees caving', 'Loud landings'], safety: 'Requires demonstrated landing control.', regression: 'plyo_squat_jump_stabilize', stresses: ['knee', 'ankle'] }),
  ex({ id: 'plyo_med_ball_chest_pass', name: 'Medicine Ball Chest Pass', category: 'plyometric', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['bodyweight'], difficulty: 2, phases: [5],
    technique: ['Stand facing a wall holding a light ball at chest.', 'Explosively push the ball into the wall.', 'Catch and repeat.'],
    breathing: 'Exhale on the throw.', mistakes: ['Arching the back'], safety: 'Use a light ball.', stresses: ['shoulder', 'wrist'] }),

  // ---------- Resistance: lower body ----------
  ex({ id: 'res_bodyweight_squat', name: 'Bodyweight Squat', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['adductors', 'core'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Feet shoulder-width, toes slightly out.', 'Sit hips back and down, knees tracking over toes.', 'Stand by driving through the whole foot.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Knees caving', 'Heels lifting', 'Excessive forward lean'], safety: 'Squat to a box to control depth if needed.',
    regression: 'res_sit_to_stand', progression: 'res_goblet_squat', stresses: ['knee'], alternatives: ['res_leg_press'] }),
  ex({ id: 'res_sit_to_stand', name: 'Sit-to-Stand (Box Squat)', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['core'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2],
    technique: ['Sit tall on a chair.', 'Lean slightly forward and stand without using hands.', 'Sit back down slowly.'],
    breathing: 'Exhale as you stand.', mistakes: ['Dropping into the chair', 'Using momentum'], safety: 'Use a sturdy chair.', progression: 'res_bodyweight_squat', stresses: ['knee'] }),
  ex({ id: 'res_goblet_squat', name: 'Goblet Squat', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['core', 'adductors'], equipment: ['dumbbells'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Hold a dumbbell vertically at the chest.', 'Squat between the knees, chest tall.', 'Drive up through mid-foot.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Rounding the back', 'Knees caving'], safety: 'Choose a weight you control for every rep.',
    regression: 'res_bodyweight_squat', progression: 'res_barbell_back_squat', stresses: ['knee'], alternatives: ['res_leg_press', 'res_smith_squat'] }),
  ex({ id: 'res_barbell_back_squat', name: 'Barbell Back Squat', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['hamstrings', 'core', 'lower_back'], equipment: ['barbell'], difficulty: 3, phases: [2, 3, 4, 5],
    technique: ['Bar on upper back, feet shoulder-width.', 'Brace and squat to a controlled depth.', 'Drive up keeping chest and hips rising together.'],
    breathing: 'Big breath and brace before descending, exhale near the top.', mistakes: ['Knees caving', 'Good-morning out of the hole', 'Losing brace'], safety: 'Use safety pins or a spotter.',
    regression: 'res_goblet_squat', stresses: ['knee', 'low_back'], alternatives: ['res_smith_squat', 'res_leg_press'] }),
  ex({ id: 'res_smith_squat', name: 'Smith Machine Squat', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['core'], equipment: ['smith'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Bar across upper back, feet slightly forward.', 'Squat with control.', 'Drive up.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Feet too far forward', 'Bouncing'], safety: 'Set safety stops.', stresses: ['knee'], alternatives: ['res_goblet_squat'] }),
  ex({ id: 'res_leg_press', name: 'Leg Press', category: 'resistance', pattern: 'squat', primary: ['quads', 'glutes'], secondary: ['hamstrings', 'adductors'], equipment: ['machines'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Feet hip-width on the platform.', 'Lower until knees reach about 90° without the pelvis curling.', 'Press without locking knees.'],
    breathing: 'Inhale down, exhale as you press.', mistakes: ['Lower back lifting off the pad', 'Locking knees'], safety: 'Keep the safety handles engaged.', stresses: ['knee'], alternatives: ['res_goblet_squat'] }),
  ex({ id: 'res_leg_extension', name: 'Leg Extension Machine', category: 'resistance', pattern: 'isolation', primary: ['quads'], secondary: [], equipment: ['machines'], difficulty: 1, phases: [2, 3],
    technique: ['Align knees with the machine pivot.', 'Extend knees fully with control.', 'Lower slowly.'],
    breathing: 'Exhale as you extend.', mistakes: ['Swinging', 'Lifting hips'], safety: 'Reduce range if knee discomfort.', stresses: ['knee'] }),
  ex({ id: 'res_leg_curl', name: 'Seated Leg Curl Machine', category: 'resistance', pattern: 'isolation', primary: ['hamstrings'], secondary: ['calves'], equipment: ['machines'], difficulty: 1, phases: [2, 3],
    technique: ['Knees aligned with the pivot, thigh pad snug.', 'Curl heels toward you.', 'Return slowly.'],
    breathing: 'Exhale as you curl.', mistakes: ['Hips lifting', 'Fast eccentric'], safety: 'Controlled tempo.' }),
  ex({ id: 'res_romanian_deadlift_db', name: 'Dumbbell Romanian Deadlift', category: 'resistance', pattern: 'hinge', primary: ['hamstrings', 'glutes'], secondary: ['lower_back', 'core'], equipment: ['dumbbells'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Hold dumbbells in front of thighs, soft knees.', 'Push hips back, sliding weights down the legs with a flat back.', 'Drive hips forward to stand.'],
    breathing: 'Inhale on the hinge, exhale as you stand.', mistakes: ['Rounding the back', 'Squatting instead of hinging'], safety: 'Stop at the range where your back stays neutral.',
    regression: 'act_glute_bridge', progression: 'res_barbell_deadlift', stresses: ['low_back'], alternatives: ['res_hip_thrust'] }),
  ex({ id: 'res_barbell_deadlift', name: 'Barbell Deadlift', category: 'resistance', pattern: 'hinge', primary: ['glutes', 'hamstrings'], secondary: ['lower_back', 'quads', 'forearms'], equipment: ['barbell'], difficulty: 3, phases: [3, 4, 5],
    technique: ['Bar over mid-foot, hinge and grip.', 'Brace, pull slack out of the bar.', 'Stand by pushing the floor away; lower with control.'],
    breathing: 'Breathe and brace before each rep.', mistakes: ['Rounded back', 'Bar drifting away'], safety: 'Requires good hinge technique and pain-free back.', regression: 'res_romanian_deadlift_db', stresses: ['low_back'] }),
  ex({ id: 'res_hip_thrust', name: 'Hip Thrust', category: 'resistance', pattern: 'hinge', primary: ['glutes'], secondary: ['hamstrings', 'core'], equipment: ['bench'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Upper back on a bench, feet flat.', 'Drive hips up until thighs are parallel to floor.', 'Pause and lower.'],
    breathing: 'Exhale at the top.', mistakes: ['Hyperextending the lower back', 'Feet too far'], safety: 'Pad the bar if loaded.', regression: 'act_glute_bridge', alternatives: ['act_glute_bridge'] }),
  ex({ id: 'res_reverse_lunge', name: 'Reverse Lunge', category: 'resistance', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['adductors', 'core'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Step back into a lunge, both knees ~90°.', 'Keep the front knee over mid-foot.', 'Drive through the front foot to return.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Front knee caving', 'Torso collapsing'], safety: 'Hold support for balance if needed.', regression: 'res_split_squat_supported', progression: 'res_db_walking_lunge', stresses: ['knee'] }),
  ex({ id: 'res_split_squat_supported', name: 'Supported Split Squat', category: 'resistance', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2],
    technique: ['Split stance holding a support.', 'Lower straight down.', 'Push up through the front foot.'],
    breathing: 'Exhale as you rise.', mistakes: ['Short stance'], safety: 'Pain-free range.', progression: 'res_reverse_lunge', stresses: ['knee'] }),
  ex({ id: 'res_db_walking_lunge', name: 'Dumbbell Walking Lunge', category: 'resistance', pattern: 'lunge', primary: ['quads', 'glutes'], secondary: ['hamstrings', 'core'], equipment: ['dumbbells'], difficulty: 3, phases: [2, 3, 4],
    technique: ['Hold dumbbells at sides.', 'Lunge forward, then step through into the next lunge.', 'Keep torso tall.'],
    breathing: 'Exhale as you step through.', mistakes: ['Knee caving', 'Short steps'], safety: 'Clear walking path.', regression: 'res_reverse_lunge', stresses: ['knee'] }),
  ex({ id: 'res_cable_hip_abduction', name: 'Cable Standing Hip Abduction', category: 'resistance', pattern: 'isolation', primary: ['abductors', 'glutes'], secondary: ['core'], equipment: ['cable'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Ankle strap on the outside leg.', 'Lift the leg out to the side without leaning.', 'Return slowly.'],
    breathing: 'Exhale on the lift.', mistakes: ['Leaning', 'Rotating the foot out'], safety: 'Hold the machine for balance.', alternatives: ['act_band_lateral_walk'] }),
  ex({ id: 'res_adductor_machine', name: 'Hip Adductor Machine', category: 'resistance', pattern: 'isolation', primary: ['adductors'], secondary: [], equipment: ['machines'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Sit tall, pads inside the knees.', 'Squeeze legs together.', 'Return slowly.'],
    breathing: 'Exhale on the squeeze.', mistakes: ['Excessive range at start', 'Slamming the weight'], safety: 'Start with a comfortable range.', alternatives: ['res_copenhagen_short'] }),
  ex({ id: 'res_copenhagen_short', name: 'Short-Lever Copenhagen Plank', category: 'resistance', pattern: 'core_stability', primary: ['adductors'], secondary: ['obliques'], equipment: ['bench'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Side plank with the top knee on a bench.', 'Lift hips, bottom leg off the floor if able.', 'Hold.'],
    breathing: 'Controlled breathing.', mistakes: ['Hips sagging'], safety: 'Stop with groin pain.' }),
  ex({ id: 'res_calf_raise', name: 'Standing Calf Raise', category: 'resistance', pattern: 'isolation', primary: ['calves'], secondary: [], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Stand on a step edge.', 'Rise onto toes, pause.', 'Lower slowly below the step.'],
    breathing: 'Exhale on the rise.', mistakes: ['Bouncing'], safety: 'Hold support.', stresses: ['ankle'] }),

  // ---------- Resistance: upper body ----------
  ex({ id: 'res_pushup', name: 'Push-Up', category: 'resistance', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders', 'core'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2, 3],
    technique: ['Hands slightly wider than shoulders.', 'Lower chest toward floor in a straight line.', 'Press back up.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Sagging hips', 'Elbows flared to 90°', 'Head dropping'], safety: 'Elevate hands to regress.',
    regression: 'res_incline_pushup', progression: 'res_db_bench_press', stresses: ['shoulder', 'wrist'], alternatives: ['res_chest_press_machine'] }),
  ex({ id: 'res_incline_pushup', name: 'Incline Push-Up', category: 'resistance', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['bodyweight'], difficulty: 1, phases: [1, 2],
    technique: ['Hands on a bench or wall.', 'Lower chest to the edge with a rigid body.', 'Press away.'],
    breathing: 'Exhale as you press.', mistakes: ['Sagging hips'], safety: 'Use a stable surface.', progression: 'res_pushup', stresses: ['wrist'] }),
  ex({ id: 'res_db_bench_press', name: 'Dumbbell Bench Press', category: 'resistance', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['dumbbells', 'bench'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Lie on a bench, dumbbells over chest.', 'Lower to chest level, elbows ~45°.', 'Press up.'],
    breathing: 'Inhale down, exhale up.', mistakes: ['Bouncing', 'Flaring elbows'], safety: 'Use a weight you can control.', regression: 'res_pushup', progression: 'res_barbell_bench', stresses: ['shoulder'], alternatives: ['res_chest_press_machine'] }),
  ex({ id: 'res_barbell_bench', name: 'Barbell Bench Press', category: 'resistance', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['barbell', 'bench'], difficulty: 3, phases: [3, 4, 5],
    technique: ['Eyes under the bar, shoulder blades retracted.', 'Lower to mid-chest.', 'Press up and slightly back.'],
    breathing: 'Breath and brace at the top, exhale after the sticking point.', mistakes: ['Bouncing off chest', 'Hips lifting'], safety: 'Always use a spotter or safeties.', regression: 'res_db_bench_press', stresses: ['shoulder'] }),
  ex({ id: 'res_chest_press_machine', name: 'Chest Press Machine', category: 'resistance', pattern: 'push_horizontal', primary: ['chest'], secondary: ['triceps', 'shoulders'], equipment: ['machines'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Handles at mid-chest height.', 'Press forward without locking elbows.', 'Return slowly.'],
    breathing: 'Exhale as you press.', mistakes: ['Shrugging', 'Seat too low'], safety: 'Adjust seat before loading.', stresses: ['shoulder'], alternatives: ['res_pushup'] }),
  ex({ id: 'res_seated_cable_row', name: 'Seated Cable Row', category: 'resistance', pattern: 'pull_horizontal', primary: ['upper_back', 'lats'], secondary: ['biceps'], equipment: ['cable'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Sit tall, slight knee bend.', 'Pull handle to the lower ribs, squeezing shoulder blades.', 'Return with control.'],
    breathing: 'Exhale as you pull.', mistakes: ['Leaning back', 'Shrugging'], safety: 'Keep the spine neutral.', alternatives: ['res_band_row', 'res_db_row'] }),
  ex({ id: 'res_band_row', name: 'Band Row', category: 'resistance', pattern: 'pull_horizontal', primary: ['upper_back', 'lats'], secondary: ['biceps'], equipment: ['bands'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Anchor band at chest height.', 'Row hands to ribs.', 'Return slowly.'],
    breathing: 'Exhale as you pull.', mistakes: ['Shrugging'], safety: 'Check the anchor is secure.', alternatives: ['res_seated_cable_row'] }),
  ex({ id: 'res_db_row', name: 'Single-Arm Dumbbell Row', category: 'resistance', pattern: 'pull_horizontal', primary: ['lats', 'upper_back'], secondary: ['biceps', 'core'], equipment: ['dumbbells', 'bench'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Hand and knee on bench, flat back.', 'Row dumbbell to hip.', 'Lower fully.'],
    breathing: 'Exhale as you row.', mistakes: ['Twisting the torso'], safety: 'Keep the back flat.', stresses: ['low_back'] }),
  ex({ id: 'res_lat_pulldown', name: 'Lat Pulldown', category: 'resistance', pattern: 'pull_vertical', primary: ['lats'], secondary: ['biceps', 'upper_back'], equipment: ['cable'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Grip slightly wider than shoulders.', 'Pull bar to upper chest, chest tall.', 'Return slowly to full stretch.'],
    breathing: 'Exhale as you pull.', mistakes: ['Pulling behind the neck', 'Leaning far back'], safety: 'Pull to the front only.', progression: 'res_pullup', alternatives: ['res_band_pulldown'], stresses: ['shoulder'] }),
  ex({ id: 'res_band_pulldown', name: 'Band Lat Pulldown', category: 'resistance', pattern: 'pull_vertical', primary: ['lats'], secondary: ['biceps'], equipment: ['bands'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Anchor band high, kneel facing it.', 'Pull elbows down to sides.', 'Return slowly.'],
    breathing: 'Exhale as you pull.', mistakes: ['Shrugging'], safety: 'Secure anchor.', alternatives: ['res_lat_pulldown'] }),
  ex({ id: 'res_pullup', name: 'Pull-Up', category: 'resistance', pattern: 'pull_vertical', primary: ['lats'], secondary: ['biceps', 'upper_back', 'core'], equipment: ['pullup_bar'], difficulty: 3, phases: [3, 4, 5],
    technique: ['Hang with straight arms.', 'Pull chest toward the bar.', 'Lower to full hang.'],
    breathing: 'Exhale as you pull.', mistakes: ['Kipping', 'Half reps'], safety: 'Use assistance band if needed.', regression: 'res_lat_pulldown', stresses: ['shoulder'] }),
  ex({ id: 'res_db_shoulder_press', name: 'Seated Dumbbell Shoulder Press', category: 'resistance', pattern: 'push_vertical', primary: ['shoulders'], secondary: ['triceps', 'upper_back'], equipment: ['dumbbells'], difficulty: 2, phases: [2, 3, 4],
    technique: ['Sit tall, dumbbells at shoulder height.', 'Press overhead without arching.', 'Lower to ear level.'],
    breathing: 'Exhale as you press.', mistakes: ['Arching the back', 'Elbows flaring behind'], safety: 'Avoid if overhead reach is painful; substitute landmine press.', stresses: ['shoulder', 'low_back'], alternatives: ['res_shoulder_press_machine'] }),
  ex({ id: 'res_shoulder_press_machine', name: 'Shoulder Press Machine', category: 'resistance', pattern: 'push_vertical', primary: ['shoulders'], secondary: ['triceps'], equipment: ['machines'], difficulty: 1, phases: [1, 2, 3, 4],
    technique: ['Handles at shoulder height.', 'Press up.', 'Return slowly.'],
    breathing: 'Exhale as you press.', mistakes: ['Arching'], safety: 'Adjust the seat first.', stresses: ['shoulder'] }),
  ex({ id: 'res_db_lateral_raise', name: 'Dumbbell Lateral Raise', category: 'resistance', pattern: 'isolation', primary: ['shoulders'], secondary: ['upper_back'], equipment: ['dumbbells'], difficulty: 1, phases: [2, 3],
    technique: ['Slight elbow bend, dumbbells at sides.', 'Raise to shoulder height.', 'Lower slowly.'],
    breathing: 'Exhale on the raise.', mistakes: ['Shrugging', 'Swinging'], safety: 'Light weight, controlled.', stresses: ['shoulder'] }),
  ex({ id: 'res_face_pull', name: 'Cable Face Pull', category: 'resistance', pattern: 'pull_horizontal', primary: ['upper_back', 'shoulders'], secondary: [], equipment: ['cable'], difficulty: 1, phases: [1, 2, 3],
    technique: ['Rope at face height.', 'Pull toward the forehead, elbows high, rotating out.', 'Return slowly.'],
    breathing: 'Exhale as you pull.', mistakes: ['Leaning back'], safety: 'Light to moderate load.', alternatives: ['act_band_pull_apart'] }),
  ex({ id: 'res_db_curl', name: 'Dumbbell Biceps Curl', category: 'resistance', pattern: 'isolation', primary: ['biceps'], secondary: ['forearms'], equipment: ['dumbbells'], difficulty: 1, phases: [2, 3],
    technique: ['Elbows by sides.', 'Curl up without swinging.', 'Lower slowly.'],
    breathing: 'Exhale as you curl.', mistakes: ['Swinging the torso'], safety: 'Controlled tempo.' }),
  ex({ id: 'res_cable_triceps_pushdown', name: 'Cable Triceps Pushdown', category: 'resistance', pattern: 'isolation', primary: ['triceps'], secondary: [], equipment: ['cable'], difficulty: 1, phases: [2, 3],
    technique: ['Elbows pinned to sides.', 'Extend elbows fully.', 'Return to 90°.'],
    breathing: 'Exhale on the push.', mistakes: ['Elbows drifting'], safety: 'Controlled tempo.', stresses: ['wrist'] }),

  // ---------- Speed / agility (sports) ----------
  ex({ id: 'spd_a_skip', name: 'A-Skips', category: 'speed_agility', pattern: 'locomotion', primary: ['hip_flexors', 'calves'], secondary: ['glutes'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Skip driving one knee to hip height.', 'Strike down under the hip.', 'Opposite arm drive.'],
    breathing: 'Rhythmic breathing.', mistakes: ['Leaning back', 'Flat-footed contacts'], safety: 'Flat, non-slip surface.', stresses: ['ankle'] }),
  ex({ id: 'spd_acceleration_10m', name: '10 m Acceleration Sprints', category: 'speed_agility', pattern: 'locomotion', primary: ['glutes', 'quads'], secondary: ['calves', 'hamstrings'], equipment: ['bodyweight'], difficulty: 2, phases: [2, 3, 4, 5],
    technique: ['Start in a 2-point stance.', 'Drive forward with a forward lean.', 'Walk back for full recovery.'],
    breathing: 'Relaxed.', mistakes: ['Standing up too soon'], safety: 'Fully warm up first.', stresses: ['ankle', 'knee'] }),
  ex({ id: 'spd_5_10_5_drill', name: 'Pro-Agility Shuttle Drill', category: 'speed_agility', pattern: 'locomotion', primary: ['quads', 'glutes'], secondary: ['adductors', 'calves'], equipment: ['cones'], difficulty: 2, phases: [3, 4, 5],
    technique: ['Sprint 5 m, plant and change direction.', 'Sprint 10 m, plant.', 'Sprint 5 m through start.'],
    breathing: 'Relaxed.', mistakes: ['Rounded turns', 'Knee caving on plant'], safety: 'Good footwear.', stresses: ['knee', 'ankle'] }),
  ex({ id: 'spd_decel_drill', name: 'Deceleration Stick Drill', category: 'speed_agility', pattern: 'locomotion', primary: ['quads', 'glutes'], secondary: ['hamstrings'], equipment: ['bodyweight'], difficulty: 2, phases: [1, 2, 3, 4, 5],
    technique: ['Jog 5 m, accelerate 5 m.', 'Decelerate to a balanced stop in 3 steps.', 'Hold the athletic stance 2 seconds.'],
    breathing: 'Relaxed.', mistakes: ['Stopping with straight legs'], safety: 'Progress speed gradually.', stresses: ['knee'] }),
  ex({ id: 'spd_ball_dribble_cones', name: 'Cone Dribbling', category: 'speed_agility', pattern: 'locomotion', primary: ['full_body'], secondary: ['calves'], equipment: ['cones', 'soccer_ball'], difficulty: 2, phases: ALL,
    technique: ['Set 6 cones 1 m apart.', 'Dribble through using both feet.', 'Keep the ball close.'],
    breathing: 'Relaxed.', mistakes: ['Looking only at the ball'], safety: 'Clear area.', stresses: ['ankle'] }),

  // ---------- Cardio ----------
  ex({ id: 'cardio_brisk_walk', name: 'Brisk Walk', category: 'cardio', pattern: 'locomotion', primary: ['cardio'], secondary: ['calves', 'glutes'], equipment: ['bodyweight'], difficulty: 1, phases: ALL,
    technique: ['Walk at a pace where talking is possible but singing is hard.'], breathing: 'Comfortable rhythm.', mistakes: ['Overstriding'], safety: 'Stop with chest pain, dizziness, or unusual breathlessness.', alternatives: ['cardio_treadmill'] }),
  ex({ id: 'cardio_treadmill', name: 'Treadmill Intervals', category: 'cardio', pattern: 'locomotion', primary: ['cardio'], secondary: ['calves', 'quads'], equipment: ['treadmill'], difficulty: 1, phases: ALL,
    technique: ['Alternate prescribed work and recovery speeds.'], breathing: 'Rhythmic.', mistakes: ['Holding the rails'], safety: 'Clip the safety key.', alternatives: ['cardio_bike', 'cardio_brisk_walk'] }),
  ex({ id: 'cardio_bike', name: 'Stationary Bike', category: 'cardio', pattern: 'locomotion', primary: ['cardio'], secondary: ['quads'], equipment: ['bike'], difficulty: 1, phases: ALL,
    technique: ['Seat height so the knee is slightly bent at the bottom.', 'Maintain prescribed cadence and intensity.'], breathing: 'Rhythmic.', mistakes: ['Seat too low'], safety: 'Low impact option for knee issues.', alternatives: ['cardio_elliptical'] }),
  ex({ id: 'cardio_elliptical', name: 'Elliptical', category: 'cardio', pattern: 'locomotion', primary: ['cardio'], secondary: ['glutes', 'quads'], equipment: ['elliptical'], difficulty: 1, phases: ALL,
    technique: ['Upright posture, push and pull handles.'], breathing: 'Rhythmic.', mistakes: ['Leaning on handles'], safety: 'Low impact.', alternatives: ['cardio_bike'] }),
  ex({ id: 'cardio_rower', name: 'Rowing Machine', category: 'cardio', pattern: 'locomotion', primary: ['cardio'], secondary: ['upper_back', 'quads', 'glutes'], equipment: ['rower'], difficulty: 2, phases: ALL,
    technique: ['Legs, then hips, then arms on the drive.', 'Reverse on recovery.'], breathing: 'Exhale on the drive.', mistakes: ['Pulling with arms first', 'Rounded back'], safety: 'Keep spine neutral.', stresses: ['low_back'] }),
];

export const EXERCISE_BY_ID: Record<string, Exercise> = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));

export function getExercise(id: string): Exercise {
  const e = EXERCISE_BY_ID[id];
  if (!e) throw new Error(`Unknown exercise: ${id}`);
  return e;
}

export function hasEquipment(e: Exercise, available: Equipment[]): boolean {
  const set = new Set<Equipment>(['bodyweight', ...available]);
  return e.equipment.every((q) => set.has(q));
}

export interface ExerciseQuery {
  q?: string; category?: ExerciseCategory; muscle?: MuscleGroup; equipment?: Equipment; difficulty?: number;
}

export function searchExercises(query: ExerciseQuery): Exercise[] {
  const q = query.q?.toLowerCase().trim();
  return EXERCISES.filter((e) =>
    (!q || e.name.toLowerCase().includes(q) || e.primary.some((m) => m.includes(q))) &&
    (!query.category || e.category === query.category) &&
    (!query.muscle || e.primary.includes(query.muscle) || e.secondary.includes(query.muscle)) &&
    (!query.equipment || e.equipment.includes(query.equipment)) &&
    (!query.difficulty || e.difficulty === query.difficulty));
}

/** Find a substitute matching pattern/category that fits equipment and avoids painful areas. */
export function findSubstitute(
  exerciseId: string, opts: { equipment: Equipment[]; avoid?: PainArea[]; exclude?: string[]; phase?: OptPhase },
): Exercise | null {
  const base = getExercise(exerciseId);
  const avoid = new Set(opts.avoid ?? []);
  const exclude = new Set([exerciseId, ...(opts.exclude ?? [])]);
  const ok = (e: Exercise) => !exclude.has(e.id) && hasEquipment(e, opts.equipment) && !e.stresses.some((s) => avoid.has(s)) &&
    (!opts.phase || e.phases.includes(opts.phase));
  const ordered = [
    ...base.alternatives.map((id) => EXERCISE_BY_ID[id]).filter(Boolean),
    ...(base.regression ? [EXERCISE_BY_ID[base.regression]] : []),
    ...EXERCISES.filter((e) => e.pattern === base.pattern && e.category === base.category),
    ...EXERCISES.filter((e) => e.category === base.category && e.primary.some((m) => base.primary.includes(m))),
  ];
  return ordered.find((e) => e && ok(e)) ?? null;
}
