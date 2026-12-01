/**
 * Original animated exercise demonstrations. Each demo is a looping set of key poses for a
 * stick figure; angles are absolute segment directions in degrees (0 = down, 90 = forward,
 * 180 = up, -90 = back). The figure is solved, grounded and pinned here so the component only draws.
 */
export type JointName = 'hip' | 'sh' | 'hd' | 'hipN' | 'hipF' | 'shN' | 'shF' | 'kneeN' | 'ankleN' | 'toeN' | 'kneeF' | 'ankleF' | 'toeF' | 'elbowN' | 'wristN' | 'elbowF' | 'wristF';
export type Pt = [number, number];
export type Joints = Record<JointName, Pt>;

export interface Pose {
  torso: number; head?: number;
  tN: number; sN: number; tF: number; sF: number; fN?: number; fF?: number;
  aN: [number, number]; aF: [number, number];
  /** Lift off the floor (jumps). */
  up?: number;
  /** Position of a roller/ball along its segment, 0..1. */
  roll?: number;
}
export interface PropSpec {
  k: 'dumbbell' | 'kettlebell' | 'barbell' | 'medball' | 'bar' | 'cable' | 'band' | 'seat' | 'bench' | 'box' | 'roller' | 'ball' | 'wall' | 'sled' | 'cones' | 'soccer' | 'treadmill' | 'elliptical' | 'bike' | 'loop';
  at?: JointName; to?: JointName; dx?: number; dy?: number; h?: number; r?: number; one?: boolean;
}
export interface Demo { frames: Pose[]; ms: number; props?: PropSpec[]; front?: boolean; pin?: JointName; hang?: boolean; ref?: number }

const L = { torso: 48, neck: 15, head: 8, thigh: 40, shin: 38, foot: 11, upper: 28, fore: 26 };
const go = (p: Pt, a: number, l: number): Pt => [p[0] + Math.sin((a * Math.PI) / 180) * l, p[1] + Math.cos((a * Math.PI) / 180) * l];
const mix = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

type Full = Required<Pose>;
const full = (p: Pose): Full => ({ head: p.torso, fN: 90, fF: 90, up: 0, roll: 0.5, ...p });

function solve(p: Full, front: boolean): Joints {
  const hip: Pt = [0, 0];
  const sh = go(hip, p.torso, L.torso);
  const hd = go(sh, p.head, L.neck);
  // Front view: limbs hang from hips/shoulders offset sideways; far-side angles mirror the near side.
  const side = (pt: Pt, w: number, s: 1 | -1) => (front ? go(pt, p.torso - 90 * s, w) : pt);
  const mir = (a: number) => (front ? 2 * (p.torso - 180) - a : a);
  const hipN = side(hip, 8, 1), hipF = side(hip, 8, -1), shN = side(sh, 13, 1), shF = side(sh, 13, -1);
  const kneeN = go(hipN, p.tN, L.thigh), ankleN = go(kneeN, p.sN, L.shin), toeN = go(ankleN, p.fN, L.foot);
  const kneeF = go(hipF, mir(p.tF), L.thigh), ankleF = go(kneeF, mir(p.sF), L.shin), toeF = go(ankleF, mir(p.fF), L.foot);
  const elbowN = go(shN, p.aN[0], L.upper), wristN = go(elbowN, p.aN[1], L.fore);
  const elbowF = go(shF, mir(p.aF[0]), L.upper), wristF = go(elbowF, mir(p.aF[1]), L.fore);
  return { hip, sh, hd, hipN, hipF, shN, shF, kneeN, ankleN, toeN, kneeF, ankleF, toeF, elbowN, wristN, elbowF, wristF };
}

const rollPt = (j: Joints, s: PropSpec, roll: number) => mix(j[s.at ?? 'hip'], j[s.to ?? s.at ?? 'hip'], roll);

/** Points that rest on the floor, including through props such as boxes, rollers and seats. */
function contacts(j: Joints, d: Demo, roll: number): number[] {
  const ys = (Object.keys(j) as JointName[]).map((k) => j[k][1]);
  ys.push(j.hd[1] + L.head);
  for (const s of d.props ?? []) {
    if (s.k === 'box' && s.h) ys.push(j[s.at ?? 'toeN'][1] + s.h);
    if ((s.k === 'roller' || s.k === 'ball') && s.r) ys.push(rollPt(j, s, roll)[1] + 2 * s.r + 3);
    if ((s.k === 'seat' || s.k === 'bench') && s.h) ys.push(Math.max(j[s.at ?? 'hip'][1], j[s.to ?? s.at ?? 'hip'][1]) + s.h);
  }
  return ys;
}

function place(p: Full, d: Demo, pinX: number): Joints {
  const j = solve(p, !!d.front);
  const pin = j[d.pin ?? (d.hang ? 'wristN' : 'ankleN')];
  const dx = pinX - pin[0];
  const dy = d.hang ? -pin[1] : -Math.max(...contacts(j, d, p.roll)) - p.up;
  for (const k of Object.keys(j) as JointName[]) j[k] = [j[k][0] + dx, j[k][1] + dy];
  return j;
}

export interface Frame { j: Joints; ref: Joints; roll: number }

/** Pose at time `ms` in the loop: eased transitions through each key pose and back to the first. */
export function frameAt(d: Demo, ms: number): Frame {
  const n = d.frames.length;
  const pos = (ms / d.ms) % n;
  const i = Math.floor(pos), t = (1 - Math.cos((pos - i) * Math.PI)) / 2;
  const a = full(d.frames[i]), b = full(d.frames[(i + 1) % n]);
  const lerp = (x: number, y: number) => x + (y - x) * t;
  const p: Full = {
    torso: lerp(a.torso, b.torso), head: lerp(a.head, b.head), tN: lerp(a.tN, b.tN), sN: lerp(a.sN, b.sN), tF: lerp(a.tF, b.tF), sF: lerp(a.sF, b.sF),
    fN: lerp(a.fN, b.fN), fF: lerp(a.fF, b.fF), aN: [lerp(a.aN[0], b.aN[0]), lerp(a.aN[1], b.aN[1])], aF: [lerp(a.aF[0], b.aF[0]), lerp(a.aF[1], b.aF[1])],
    up: lerp(a.up, b.up), roll: lerp(a.roll, b.roll)
  };
  return { j: place(p, d, 0), ref: place(full(d.frames[d.ref ?? 0]), d, 0), roll: p.roll };
}

export function boundsOf(d: Demo): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const steps = d.frames.length * 8;
  for (let s = 0; s < steps; s++) {
    const { j } = frameAt(d, (s / 8) * d.ms);
    for (const [x, y] of Object.values(j)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    y0 = Math.min(y0, j.hd[1] - L.head);
  }
  return [x0, y0, x1, Math.max(y1, 0)];
}

// ---- Key poses ----------------------------------------------------------------------------
const ST: Pose = { torso: 180, tN: 0, sN: 0, tF: 0, sF: 0, aN: [6, 10], aF: [-6, -2] };
const s = (o: Partial<Pose>): Pose => ({ ...ST, ...o });
const both = (u: number, f: number) => ({ aN: [u, f] as [number, number], aF: [u, f] as [number, number] });
const legs = (t: number, sh: number) => ({ tN: t, sN: sh, tF: t, sF: sh });

const SQ_TOP = s(both(85, 88));
const SQ_BOT = s({ torso: 140, ...legs(80, -35), ...both(100, 100) });
const SEATED = (o: Partial<Pose> = {}) => s({ ...legs(90, 0), ...o });
const SUP: Pose = { torso: 270, ...legs(90, 90), fN: 180, fF: 180, ...both(90, 90) };
const PRONE: Pose = { torso: -90, head: -95, ...legs(90, 90), fN: 0, fF: 0, ...both(-90, -90) };
const QUAD: Pose = { torso: 90, head: 95, ...legs(0, -90), fN: -80, fF: -80, ...both(0, 0) };
const KNEEL = (o: Partial<Pose> = {}) => s({ tN: 82, sN: 0, tF: 0, sF: -90, fF: -80, ...o });
const LUNGE_BOT = s({ tN: 80, sN: 0, tF: -10, sF: -90, fF: 60, ...both(0, 0) });
const SPLIT_TOP = s({ tN: 25, sN: -5, tF: -20, sF: -35, fF: 60, ...both(0, 0) });
const PUSH_TOP: Pose = { torso: 116, ...legs(-66, -66), fN: 40, fF: 40, ...both(0, 0) };
const PUSH_BOT: Pose = { torso: 96, ...legs(-84, -84), fN: 15, fF: 15, ...both(-125, 25) };
const PLANK: Pose = { torso: 100, ...legs(-82, -82), fN: 15, fF: 15, ...both(0, 90) };
const WALK_A = s({ tN: 22, sN: 15, tF: -18, sF: -30, fF: 70, aN: [-20, -5], aF: [20, 35] });
const WALK_M = s({ tN: 0, sN: 0, tF: 12, sF: -40, aN: [0, 10], aF: [0, 10] });
const WALK_B = s({ tN: -18, sN: -30, fN: 70, tF: 22, sF: 15, aN: [20, 35], aF: [-20, -5] });
const WALK_M2 = s({ tN: 12, sN: -40, tF: 0, sF: 0, aN: [0, 10], aF: [0, 10] });
const WALK = [WALK_A, WALK_M, WALK_B, WALK_M2];
const RUN = WALK.map((p) => ({ ...p, torso: 170, aN: [p.aN[0] * 2, p.aN[1] + 80] as [number, number], aF: [p.aF[0] * 2, p.aF[1] + 80] as [number, number] }));
const HINGE_BOT = s({ torso: 105, ...legs(15, -5), ...both(0, 0) });
const BRIDGE_BOT: Pose = { ...SUP, torso: 270, ...legs(135, -30), fN: 90, fF: 90 };
const BRIDGE_TOP: Pose = { ...SUP, torso: 292, ...legs(110, -15), fN: 90, fF: 90 };
const BENCH_LIE = (arms: [number, number]): Pose => ({ ...SUP, ...legs(60, 0), fN: 90, fF: 90, aN: arms, aF: arms });
const ROW_START = SEATED({ torso: 165, ...legs(100, 80), ...both(90, 90) });
const ROW_END = SEATED({ torso: 185, ...legs(100, 80), ...both(-40, 90) });
const SIDE_PLANK: Pose = { torso: 112, ...legs(-68, -68), aN: [0, 0], aF: [180, 180] };
const FRONT = (o: Partial<Pose>) => s({ aN: [8, 8], aF: [8, 8], ...o });

const roll = (frames: Pose[], from: number, to: number) => [{ ...frames[0], roll: from }, { ...frames[frames.length - 1], roll: to }];

const D: Record<string, Demo> = {
  squat: { frames: [SQ_TOP, SQ_BOT], ms: 1400 },
  goblet: { frames: [s(both(25, 165)), { ...SQ_BOT, ...both(60, 175) }], ms: 1500, props: [{ k: 'kettlebell' }] },
  backSquat: { frames: [s(both(-35, 170)), { ...SQ_BOT, torso: 132, ...both(-20, 175) }], ms: 1600, props: [{ k: 'barbell', at: 'sh' }] },
  sitStand: { frames: [s(both(40, 150)), s({ torso: 145, ...legs(90, -20), ...both(70, 160) })], ms: 1500, ref: 1, props: [{ k: 'seat' }] },
  legPress: { frames: [s({ torso: 220, tN: 150, sN: 55, tF: 150, sF: 55, ...both(60, 90) }), s({ torso: 220, ...legs(118, 112), ...both(60, 90) })], ms: 1500, pin: 'hip', props: [{ k: 'seat', h: 22 }, { k: 'sled', at: 'ankleN' }] },
  legExt: { frames: [SEATED({ torso: 188, ...both(20, 20) }), SEATED({ torso: 188, sN: 85, sF: 85, fN: 175, fF: 175, ...both(20, 20) })], ms: 1400, pin: 'hip', props: [{ k: 'seat', h: 4 }] },
  legCurl: { frames: [SEATED({ torso: 192, sN: 80, sF: 80, fN: 170, fF: 170, ...both(20, 60) }), SEATED({ torso: 192, sN: -20, sF: -20, fN: 70, fF: 70, ...both(20, 60) })], ms: 1400, pin: 'hip', props: [{ k: 'seat', h: 4 }, { k: 'sled', at: 'ankleN' }] },
  rdl: { frames: [s(both(0, 0)), HINGE_BOT], ms: 1600, props: [{ k: 'dumbbell' }] },
  deadlift: { frames: [s({ torso: 128, ...legs(55, -20), ...both(0, 0) }), s(both(0, 0))], ms: 1700, props: [{ k: 'barbell' }] },
  hipThrust: { frames: [{ ...SUP, torso: 240, tN: 120, sN: 10, tF: 120, sF: 10, fN: 90, fF: 90, ...both(100, 100) }, { ...SUP, torso: 270, ...legs(90, 0), fN: 90, fF: 90, ...both(100, 100) }], ms: 1500, props: [{ k: 'bench', at: 'sh', to: 'sh', dx: -18 }, { k: 'barbell', at: 'hip' }] },
  bridge: { frames: [BRIDGE_BOT, BRIDGE_TOP], ms: 1500 },
  slBridge: { frames: [{ ...BRIDGE_BOT, tF: 160, sF: 160, fF: 250 }, { ...BRIDGE_TOP, tF: 110, sF: 110, fF: 200 }], ms: 1500 },
  lunge: { frames: [s(both(0, 0)), LUNGE_BOT], ms: 1600 },
  split: { frames: [SPLIT_TOP, LUNGE_BOT], ms: 1500 },
  stepUp: { frames: [s({ tN: 85, sN: -5, tF: 0, sF: 0, ...both(0, 0) }), s({ tN: 0, sN: 0, tF: -10, sF: -10, ...both(0, 0) })], ms: 1600, pin: 'ankleN', props: [{ k: 'box', at: 'toeN', h: 26 }] },
  stepBal: { frames: [s({ tN: 85, sN: -5, tF: 0, sF: 0, ...both(0, 0) }), s({ tN: 0, sN: 0, tF: 90, sF: 0, aN: [-30, 60], aF: [30, 90] })], ms: 1700, pin: 'ankleN', props: [{ k: 'box', at: 'toeN', h: 26 }] },
  pushup: { frames: [PUSH_TOP, PUSH_BOT], ms: 1400, pin: 'toeN' },
  inclinePush: { frames: [{ ...PUSH_TOP, torso: 135, ...legs(-45, -45), fN: 50, fF: 50 }, { ...PUSH_BOT, torso: 125, ...legs(-55, -55), fN: 45, fF: 45, ...both(-115, 35) }], ms: 1400, pin: 'toeN', props: [{ k: 'box', at: 'wristN', h: 40 }] },
  bench: { frames: [BENCH_LIE([180, 180]), BENCH_LIE([35, 175])], ms: 1500, props: [{ k: 'bench', at: 'sh', to: 'hip' }, { k: 'barbell' }] },
  dbBench: { frames: [BENCH_LIE([180, 180]), BENCH_LIE([35, 175])], ms: 1500, props: [{ k: 'bench', at: 'sh', to: 'hip' }, { k: 'dumbbell', one: true }] },
  chestPress: { frames: [SEATED({ ...both(-60, 90) }), SEATED({ ...both(90, 90) })], ms: 1400, props: [{ k: 'seat' }, { k: 'cable', at: 'wristN', dx: -50, dy: 0 }] },
  chestPass: { frames: [s({ torso: 165, ...legs(25, -20), ...both(-40, 95) }), s({ torso: 160, ...legs(25, -20), ...both(95, 95) })], ms: 1000, props: [{ k: 'medball' }] },
  cableRow: { frames: [ROW_START, ROW_END], ms: 1500, pin: 'hip', props: [{ k: 'seat', h: 8 }, { k: 'cable', at: 'toeN', dx: 18, dy: -8 }] },
  bandRow: { frames: [s({ ...legs(10, -10), ...both(90, 90) }), s({ ...legs(10, -10), ...both(-40, 90) })], ms: 1400, ref: 0, props: [{ k: 'band', at: 'wristN', dx: 40, dy: 0 }] },
  dbRow: { frames: [s({ torso: 100, tN: 10, sN: -5, tF: -10, sF: -10, aN: [0, 0], aF: [12, 12] }), s({ torso: 100, tN: 10, sN: -5, tF: -10, sF: -10, aN: [-80, 0], aF: [12, 12] })], ms: 1400, props: [{ k: 'dumbbell', one: true }, { k: 'box', at: 'wristF', h: 32 }] },
  facePull: { frames: [s({ ...legs(8, -8), ...both(100, 100) }), s({ ...legs(8, -8), ...both(-90, 150) })], ms: 1400, props: [{ k: 'cable', at: 'wristN', dx: 40, dy: -5 }] },
  pullApart: { frames: [FRONT({ aN: [-30, 160], aF: [-30, 160] }), FRONT({ aN: [90, 90], aF: [90, 90] })], ms: 1300, front: true, props: [{ k: 'loop', at: 'wristN', to: 'wristF' }] },
  pulldown: { frames: [SEATED({ ...both(172, 172) }), SEATED({ torso: 175, ...both(-15, 165) })], ms: 1500, pin: 'hip', props: [{ k: 'seat', h: 4 }, { k: 'cable', at: 'wristN', dx: 0, dy: -25 }] },
  bandPulldown: { frames: [KNEEL({ tN: 0, sN: -90, fN: -80, ...both(165, 165) }), KNEEL({ tN: 0, sN: -90, fN: -80, ...both(-15, 165) })], ms: 1500, props: [{ k: 'band', at: 'wristN', dx: 10, dy: -30 }] },
  pullup: { frames: [s({ ...legs(10, -20), ...both(180, 180) }), s({ ...legs(20, -30), ...both(-20, 160) })], ms: 1700, hang: true, props: [{ k: 'bar' }] },
  press: { frames: [SEATED(both(80, 180)), SEATED(both(178, 178))], ms: 1400, pin: 'hip', props: [{ k: 'seat', h: 4 }, { k: 'dumbbell', one: true }] },
  machinePress: { frames: [SEATED(both(80, 180)), SEATED(both(178, 178))], ms: 1400, pin: 'hip', props: [{ k: 'seat', h: 4 }, { k: 'cable', at: 'wristN', dx: -20, dy: 40 }] },
  lateral: { frames: [FRONT({ ...both(6, 6) }), FRONT({ ...both(85, 88) })], ms: 1400, front: true, props: [{ k: 'dumbbell' }] },
  curl: { frames: [s(both(0, 5)), s(both(5, 165))], ms: 1300, props: [{ k: 'dumbbell', one: true }] },
  pushdown: { frames: [s({ torso: 172, ...both(5, 140) }), s({ torso: 172, ...both(5, 5) })], ms: 1300, props: [{ k: 'cable', at: 'wristN', dx: 12, dy: -60 }] },
  calfRaise: { frames: [s({ ...both(0, 0) }), s({ ...both(0, 0), fN: 40, fF: 40 })], ms: 1200, pin: 'toeN' },
  tibRaise: { frames: [s({ torso: 172, ...legs(14, 14), ...both(0, 0) }), s({ torso: 172, ...legs(14, 14), fN: 130, fF: 130, ...both(0, 0) })], ms: 1100, props: [{ k: 'wall', at: 'sh', dx: -6 }] },
  plank: { frames: [PLANK, { ...PLANK, torso: 101 }], ms: 1600, pin: 'toeN' },
  sidePlank: { frames: [{ ...SIDE_PLANK, torso: 104, ...legs(-76, -76) }, SIDE_PLANK], ms: 1500, front: true, pin: 'toeN' },
  copenhagen: { frames: [{ ...SIDE_PLANK, torso: 100, tF: -80, sF: -80, tN: -50, sN: 15 }, { ...SIDE_PLANK, torso: 112, tF: -68, sF: -68, tN: -50, sN: 15 }], ms: 1500, front: true, pin: 'kneeF', props: [{ k: 'bench', at: 'kneeF', to: 'ankleF', h: 30 }] },
  deadBug: { frames: [{ ...SUP, tN: 180, sN: 90, tF: 180, sF: 90, ...both(180, 180) }, { ...SUP, tN: 100, sN: 100, tF: 180, sF: 90, aN: [180, 180], aF: [-95, -95] }, { ...SUP, tN: 180, sN: 90, tF: 180, sF: 90, ...both(180, 180) }, { ...SUP, tN: 180, sN: 90, tF: 100, sF: 100, aN: [-95, -95], aF: [180, 180] }], ms: 1100 },
  birdDog: { frames: [QUAD, { ...QUAD, aN: [95, 95], tF: -90, sF: -90 }, QUAD, { ...QUAD, aF: [95, 95], tN: -90, sN: -90 }], ms: 1200, pin: 'kneeN' },
  catCow: { frames: [{ ...QUAD, torso: 84, head: 40 }, { ...QUAD, torso: 96, head: 135 }], ms: 1800, pin: 'kneeN' },
  ballCrunch: { frames: [{ ...SUP, torso: 255, ...legs(65, 0), fN: 90, fF: 90, ...both(40, 150) }, { ...SUP, torso: 215, ...legs(65, 0), fN: 90, fF: 90, ...both(60, 160) }], ms: 1400, props: [{ k: 'ball', at: 'hip', to: 'sh', r: 18 }] },
  pallof: { frames: [s({ ...legs(12, -12), ...both(-30, 100) }), s({ ...legs(12, -12), ...both(90, 90) })], ms: 1600, props: [{ k: 'cable', at: 'wristN', dx: -70, dy: 0 }] },
  openBook: { frames: [{ ...SUP, ...legs(135, 45), fN: 135, fF: 135, ...both(150, 150) }, { ...SUP, ...legs(135, 45), fN: 135, fF: 135, aN: [-10, -10], aF: [150, 150] }], ms: 2000 },
  worlds: { frames: [{ ...LUNGE_BOT, torso: 135, ...both(0, 0) }, { ...LUNGE_BOT, torso: 135, aN: [180, 180], aF: [0, 0] }], ms: 1800 },
  ankleWall: { frames: [KNEEL({ sN: -8, ...both(80, 80) }), KNEEL({ sN: 18, ...both(80, 80) })], ms: 1300, props: [{ k: 'wall', at: 'toeN', dx: 10 }] },
  calfStretch: { frames: [s({ torso: 155, tN: 18, sN: 0, tF: -22, sF: -22, ...both(70, 70) }), s({ torso: 148, tN: 25, sN: 8, tF: -24, sF: -24, ...both(66, 66) })], ms: 2200, props: [{ k: 'wall', at: 'wristN', dx: 3 }] },
  hipFlexor: { frames: [KNEEL({ tF: -5, ...both(0, 0) }), KNEEL({ tF: -25, sN: 12, ...both(0, 0) })], ms: 2200, pin: 'ankleN' },
  latStretch: { frames: [KNEEL({ tN: 0, sN: -90, fN: -80, torso: 105, ...both(100, 100) }), KNEEL({ tN: -25, sN: -90, fN: -80, torso: 92, ...both(96, 96) })], ms: 2200, pin: 'kneeN', props: [{ k: 'ball', at: 'wristN', r: 16 }] },
  pecStretch: { frames: [s({ aN: [-80, 180], aF: [0, 0] }), s({ torso: 172, tN: 15, sN: 0, aN: [-100, 170], aF: [0, 0] })], ms: 2200, props: [{ k: 'wall', at: 'elbowN', dx: -2 }] },
  hamStretch: { frames: [{ ...SUP, tN: 165, sN: 165, fN: 255, ...both(150, 175) }, { ...SUP, tN: 185, sN: 185, fN: 275, ...both(160, 185) }], ms: 2200 },
  adductorStretch: { frames: [FRONT({ ...legs(30, 30) }), FRONT({ tN: 50, sN: -5, tF: 28, sF: 28 })], ms: 2200, front: true, pin: 'ankleF' },
  trapStretch: { frames: [FRONT({}), FRONT({ head: 150 })], ms: 2200, front: true },
  chinTuck: { frames: [s({ head: 175 }), s({ head: 192 })], ms: 1300 },
  rollCalves: { frames: roll([s({ torso: 220, ...legs(90, 90), fN: 180, fF: 180, ...both(-20, -20) })], 0.2, 0.9), ms: 1800, pin: 'wristN', props: [{ k: 'roller', at: 'ankleN', to: 'kneeN', r: 8 }] },
  rollHip: { frames: roll([{ ...SUP, torso: 262, ...both(0, 0), aF: [200, 200] }], 0.05, 0.6), ms: 1800, pin: 'wristN', props: [{ k: 'roller', at: 'hip', to: 'kneeN', r: 8 }] },
  rollAdductor: { frames: roll([{ ...PRONE, torso: -84, ...both(0, -90), tN: 120, sN: 60 }], 0.2, 0.8), ms: 1800, pin: 'elbowF', props: [{ k: 'roller', at: 'hipN', to: 'kneeN', r: 8 }] },
  rollLats: { frames: roll([{ ...SUP, torso: 265, aN: [-95, -95], aF: [60, 60] }], 0.3, 0.9), ms: 1800, pin: 'toeN', props: [{ k: 'roller', at: 'hip', to: 'sh', r: 8 }] },
  rollThoracic: { frames: roll([{ ...SUP, torso: 255, ...legs(140, 30), fN: 90, fF: 90, ...both(160, -60) }], 0.55, 0.95), ms: 1800, pin: 'ankleN', props: [{ k: 'roller', at: 'hip', to: 'sh', r: 8 }] },
  clamshell: { frames: [{ ...SUP, torso: 265, tN: 125, sN: 30, tF: 125, sF: 30, ...both(-90, 0) }, { ...SUP, torso: 265, tN: 165, sN: 40, tF: 125, sF: 30, ...both(-90, 0) }], ms: 1300, props: [{ k: 'loop', at: 'kneeN', to: 'kneeF' }] },
  lateralWalk: { frames: [FRONT({ ...legs(10, -4) }), FRONT({ tN: 22, sN: 4, tF: 10, sF: -4 }), FRONT({ ...legs(10, -4) }), FRONT({ tN: 10, sN: -4, tF: 2, sF: -8 })], ms: 700, front: true, pin: 'hip', props: [{ k: 'loop', at: 'kneeN', to: 'kneeF' }] },
  abduction: { frames: [FRONT({ ...legs(2, 2) }), FRONT({ tN: 35, sN: 35, tF: 2, sF: 2 })], ms: 1300, front: true, pin: 'ankleF', props: [{ k: 'cable', at: 'ankleN', dx: -70, dy: 0 }] },
  adductorMachine: { frames: [FRONT({ ...legs(40, 40) }), FRONT({ ...legs(6, 6) })], ms: 1300, front: true, pin: 'hip', props: [{ k: 'seat', h: 70 }] },
  cobra: { frames: [{ ...PRONE, ...both(88, 88) }, { ...PRONE, torso: -100, head: -112, ...both(100, 100) }], ms: 1700, pin: 'hip' },
  singleLegStand: { frames: [s({ tF: 90, sF: 0, aN: [80, 80], aF: [80, 80] }), s({ torso: 177, tF: 92, sF: 2, aN: [75, 75], aF: [85, 85] })], ms: 1500 },
  singleLegReach: { frames: [s({ ...both(0, 0) }), s({ torso: 100, tN: 10, sN: -8, tF: -82, sF: -82, fF: 0, ...both(0, 0) })], ms: 1800 },
  squatJump: { frames: [SQ_BOT, { ...SQ_TOP, ...both(170, 170), fN: 30, fF: 30, up: 26 }], ms: 650 },
  squatJumpHold: { frames: [SQ_BOT, { ...SQ_TOP, ...both(170, 170), fN: 30, fF: 30, up: 26 }, SQ_BOT, SQ_BOT], ms: 650 },
  walk: { frames: WALK, ms: 420 },
  treadmill: { frames: WALK, ms: 420, props: [{ k: 'treadmill' }] },
  aSkip: { frames: [s({ tN: 90, sN: 0, tF: 0, sF: 0, fF: 50, aN: [-40, 50], aF: [60, 150] }), s({ tN: 0, sN: 0, tF: 90, sF: 0, fN: 50, aN: [60, 150], aF: [-40, 50] })], ms: 450 },
  decel: { frames: [RUN[0], RUN[2], s({ torso: 145, tN: 60, sN: -25, tF: -15, sF: -50, fF: 60, ...both(60, 90) }), s({ torso: 145, tN: 60, sN: -25, tF: -15, sF: -50, fF: 60, ...both(60, 90) })], ms: 450 },
  dribble: { frames: RUN.map((p) => ({ ...p, torso: 165 })), ms: 380, props: [{ k: 'cones' }, { k: 'soccer', at: 'toeN' }] },
  bike: { frames: [SEATED({ torso: 135, tN: 115, sN: 25, tF: 70, sF: -5, ...both(95, 110) }), SEATED({ torso: 135, tN: 95, sN: 45, tF: 85, sF: -30, ...both(95, 110) }), SEATED({ torso: 135, tN: 70, sN: -5, tF: 115, sF: 25, ...both(95, 110) }), SEATED({ torso: 135, tN: 85, sN: -30, tF: 95, sF: 45, ...both(95, 110) })], ms: 300, pin: 'hip', props: [{ k: 'bike' }] },
  elliptical: { frames: WALK.map((p, i) => ({ ...p, tN: p.tN * 0.6, tF: p.tF * 0.6, aN: [i === 0 ? 40 : i === 2 ? 80 : 60, 110], aF: [i === 0 ? 80 : i === 2 ? 40 : 60, 110] })), ms: 560, pin: 'hip', props: [{ k: 'elliptical' }] },
  walkingLunge: { frames: [s(both(0, 0)), LUNGE_BOT, s(both(0, 0)), { ...LUNGE_BOT, tN: -10, sN: -90, fN: 60, tF: 80, sF: 0, fF: 90 }], ms: 1300, pin: 'hip', props: [{ k: 'dumbbell' }] },
  rower: { frames: [SEATED({ torso: 150, tN: 135, sN: 30, tF: 135, sF: 30, ...both(100, 100) }), SEATED({ torso: 200, ...legs(95, 95), ...both(-30, 100) })], ms: 1100, pin: 'ankleN', props: [{ k: 'seat', h: 8 }, { k: 'cable', at: 'toeN', dx: 12, dy: -18 }] },
  sprint: { frames: RUN.map((p) => ({ ...p, torso: 160 })), ms: 260, props: [{ k: 'cones' }] },
  shuttle: { frames: [RUN[0], RUN[2], s({ torso: 135, tN: 65, sN: -30, tF: -20, sF: -55, fF: 60, aN: [-20, 40], aF: [40, 30] }), RUN[2]], ms: 380, props: [{ k: 'cones' }] },
  stand: { frames: [s({}), s({ torso: 181 })], ms: 1500 }
};

const BY_ID: Record<string, keyof typeof D> = {
  roll_calves: 'rollCalves', roll_it_band_tfl: 'rollHip', roll_adductors: 'rollAdductor', roll_lats: 'rollLats', roll_thoracic: 'rollThoracic',
  stretch_calf_wall: 'calfStretch', stretch_hip_flexor_kneeling: 'hipFlexor', stretch_lat_ball: 'latStretch', stretch_pec_doorway: 'pecStretch',
  stretch_hamstring_supine: 'hamStretch', stretch_adductor_standing: 'adductorStretch', stretch_upper_trap: 'trapStretch',
  mob_ankle_knee_wall: 'ankleWall', mob_thoracic_open_book: 'openBook', mob_worlds_greatest: 'worlds', mob_cat_cow: 'catCow',
  act_glute_bridge: 'bridge', act_single_leg_bridge: 'slBridge', act_band_clamshell: 'clamshell', act_band_lateral_walk: 'lateralWalk',
  act_ball_wall_squat_cobra: 'cobra', act_band_pull_apart: 'pullApart', act_chin_tuck: 'chinTuck', act_tib_raise: 'tibRaise',
  core_dead_bug: 'deadBug', core_bird_dog: 'birdDog', core_plank: 'plank', core_side_plank: 'sidePlank', core_pallof_press: 'pallof', core_ball_crunch: 'ballCrunch',
  bal_single_leg_stand: 'singleLegStand', bal_single_leg_reach: 'singleLegReach', bal_step_up_balance: 'stepBal',
  plyo_squat_jump_stabilize: 'squatJumpHold', plyo_squat_jump: 'squatJump', plyo_med_ball_chest_pass: 'chestPass',
  res_bodyweight_squat: 'squat', res_sit_to_stand: 'sitStand', res_goblet_squat: 'goblet', res_barbell_back_squat: 'backSquat', res_smith_squat: 'backSquat',
  res_leg_press: 'legPress', res_leg_extension: 'legExt', res_leg_curl: 'legCurl', res_romanian_deadlift_db: 'rdl', res_barbell_deadlift: 'deadlift',
  res_hip_thrust: 'hipThrust', res_reverse_lunge: 'lunge', res_split_squat_supported: 'split', res_db_walking_lunge: 'walkingLunge',
  res_cable_hip_abduction: 'abduction', res_adductor_machine: 'adductorMachine', res_copenhagen_short: 'copenhagen', res_calf_raise: 'calfRaise',
  res_pushup: 'pushup', res_incline_pushup: 'inclinePush', res_db_bench_press: 'dbBench', res_barbell_bench: 'bench', res_chest_press_machine: 'chestPress',
  res_seated_cable_row: 'cableRow', res_band_row: 'bandRow', res_db_row: 'dbRow', res_lat_pulldown: 'pulldown', res_band_pulldown: 'bandPulldown', res_pullup: 'pullup',
  res_db_shoulder_press: 'press', res_shoulder_press_machine: 'machinePress', res_db_lateral_raise: 'lateral', res_face_pull: 'facePull', res_db_curl: 'curl',
  res_cable_triceps_pushdown: 'pushdown',
  spd_a_skip: 'aSkip', spd_acceleration_10m: 'sprint', spd_5_10_5_drill: 'shuttle', spd_decel_drill: 'decel', spd_ball_dribble_cones: 'dribble',
  cardio_brisk_walk: 'walk', cardio_treadmill: 'treadmill', cardio_bike: 'bike', cardio_elliptical: 'elliptical', cardio_rower: 'rower'
};

const BY_CATEGORY: Record<string, keyof typeof D> = {
  foam_roll: 'rollCalves', stretch: 'stand', mobility: 'catCow', activation: 'bridge', core: 'plank', balance: 'singleLegStand',
  plyometric: 'squatJump', resistance: 'squat', speed_agility: 'aSkip', cardio: 'walk'
};

export function demoFor(e: { id: string; category?: string }): Demo {
  return D[BY_ID[e.id] ?? BY_CATEGORY[e.category ?? ''] ?? 'stand'];
}
export const DEMO_IDS = Object.keys(BY_ID);
export const DEMOS = D;

// ---- Drawing primitives (shared by the app component and tooling) --------------------------
export type Tone = 'near' | 'far' | 'body' | 'prop' | 'floor' | 'weight' | 'work' | 'stab';
export type Shape =
  | { t: 'line'; a: Pt; b: Pt; tone: Tone; w: number; dash?: boolean; o?: number }
  | { t: 'circle'; c: Pt; r: number; tone: Tone; fill?: boolean }
  | { t: 'rect'; x: number; y: number; w: number; h: number; tone: Tone };

function propShapes(sp: PropSpec, f: Frame, back: boolean): Shape[] {
  const { j, ref } = f;
  const at = (k: JointName, from: Joints = j): Pt => from[k];
  const out: Shape[] = [];
  const bg = ['seat', 'bench', 'box', 'wall', 'treadmill', 'elliptical', 'bike', 'cones', 'roller', 'ball', 'sled', 'bar'].includes(sp.k);
  if (bg !== back) return out;
  switch (sp.k) {
    case 'dumbbell': {
      const pts = sp.one ? [j.wristN] : [j.wristF, j.wristN];
      for (const p of pts) out.push({ t: 'line', a: [p[0] - 7, p[1]], b: [p[0] + 7, p[1]], tone: 'weight', w: 4 }, { t: 'circle', c: [p[0] - 7, p[1]], r: 4, tone: 'weight', fill: true }, { t: 'circle', c: [p[0] + 7, p[1]], r: 4, tone: 'weight', fill: true });
      break;
    }
    case 'kettlebell': out.push({ t: 'circle', c: [j.wristN[0] + 4, j.wristN[1] + 7], r: 7, tone: 'weight', fill: true }); break;
    case 'medball': out.push({ t: 'circle', c: [j.wristN[0] + 7, j.wristN[1]], r: 8, tone: 'weight', fill: true }); break;
    case 'barbell': { const p = at(sp.at ?? 'wristN'); out.push({ t: 'circle', c: p, r: 13, tone: 'weight' }, { t: 'circle', c: p, r: 3, tone: 'weight', fill: true }); break; }
    case 'bar': { const p = ref.wristN; out.push({ t: 'line', a: [p[0] - 30, p[1] - 2], b: [p[0] + 30, p[1] - 2], tone: 'prop', w: 4 }); break; }
    case 'cable': case 'band': {
      const from = at(sp.at ?? 'wristN'), r0 = at(sp.at ?? 'wristN', ref);
      const anchor: Pt = [r0[0] + (sp.dx ?? 0), r0[1] + (sp.dy ?? 0)];
      out.push({ t: 'line', a: from, b: anchor, tone: 'prop', w: 1.6, dash: sp.k === 'band' }, { t: 'circle', c: anchor, r: 3, tone: 'prop', fill: true });
      break;
    }
    case 'loop': out.push({ t: 'line', a: at(sp.at ?? 'wristN'), b: at(sp.to ?? 'wristF'), tone: 'weight', w: 2, dash: true }); break;
    case 'seat': { const p = ref[sp.at ?? 'hip']; const top = p[1] + 5; out.push({ t: 'rect', x: p[0] - 18, y: top, w: 30, h: Math.max(2, -top), tone: 'prop' }); break; }
    case 'bench': {
      const a = ref[sp.at ?? 'sh'], b = ref[sp.to ?? 'hip'];
      const x0 = Math.min(a[0], b[0]) + (sp.dx ?? 0) - 10, x1 = Math.max(a[0], b[0]) + 10, top = Math.max(a[1], b[1]) + 5;
      out.push({ t: 'rect', x: x0, y: top, w: x1 - x0, h: 5, tone: 'prop' }, { t: 'line', a: [x0 + 6, top], b: [x0 + 6, 0], tone: 'prop', w: 3 }, { t: 'line', a: [x1 - 6, top], b: [x1 - 6, 0], tone: 'prop', w: 3 });
      break;
    }
    case 'box': { const p = ref[sp.at ?? 'toeN']; if (sp.h) out.push({ t: 'rect', x: p[0] - 22, y: -sp.h, w: 44, h: sp.h, tone: 'prop' }); break; }
    case 'wall': { const p = ref[sp.at ?? 'sh']; const x = p[0] + (sp.dx ?? 0); out.push({ t: 'line', a: [x, 0], b: [x, -150], tone: 'prop', w: 3 }); break; }
    case 'roller': case 'ball': {
      const r = sp.r ?? 14;
      const p = sp.r ? rollPt(j, sp, f.roll) : mix(j[sp.at ?? 'sh'], j[sp.to ?? sp.at ?? 'sh'], 0.5);
      out.push({ t: 'circle', c: [p[0] + (sp.dx ?? 0), sp.r ? p[1] + r + 3 : p[1]], r, tone: 'prop' });
      break;
    }
    case 'sled': { const p = j.ankleN; out.push({ t: 'line', a: [p[0] - 10, p[1] - 12], b: [p[0] + 12, p[1] + 10], tone: 'prop', w: 4 }); break; }
    case 'cones': for (const x of [-60, 0, 60]) out.push({ t: 'line', a: [x - 5, 0], b: [x, -12], tone: 'weight', w: 2 }, { t: 'line', a: [x, -12], b: [x + 5, 0], tone: 'weight', w: 2 }); break;
    case 'soccer': out.push({ t: 'circle', c: [j.toeN[0] + 10, -6], r: 6, tone: 'weight' }); break;
    case 'elliptical': out.push({ t: 'rect', x: -45, y: -6, w: 90, h: 6, tone: 'prop' }, { t: 'line', a: [42, -6], b: [52, -70], tone: 'prop', w: 3 }, { t: 'line', a: [52, -70], b: j.wristN, tone: 'prop', w: 2.5 }, { t: 'line', a: [52, -70], b: j.wristF, tone: 'prop', w: 2 }); break;
    case 'treadmill': out.push({ t: 'rect', x: -70, y: -5, w: 140, h: 5, tone: 'prop' }, { t: 'line', a: [60, -5], b: [70, -95], tone: 'prop', w: 3 }); break;
    case 'bike': {
      const h = ref.hip, w = ref.wristN;
      out.push({ t: 'line', a: [h[0], h[1] + 5], b: [h[0] + 22, 0], tone: 'prop', w: 3 }, { t: 'line', a: [h[0] + 22, -30], b: [w[0], w[1]], tone: 'prop', w: 3 }, { t: 'line', a: [w[0], w[1]], b: [w[0] + 10, 0], tone: 'prop', w: 3 }, { t: 'rect', x: h[0] - 12, y: h[1] + 3, w: 22, h: 4, tone: 'prop' });
      break;
    }
  }
  return out;
}

export interface MuscleRoles { primary: readonly string[]; secondary: readonly string[] }

type Seg = 'torso' | 'neck' | 'thigh' | 'shin' | 'upper' | 'fore';
type Side = 'ant' | 'post' | 'mid';
/** Where each muscle group sits on the figure: segment, part of its length, and front/back side. */
const MUSCLES: Record<string, [Seg, number, number, Side, number][]> = {
  neck: [['neck', 0, 0.9, 'mid', 5]],
  chest: [['torso', 0.62, 0.92, 'ant', 6]],
  upper_back: [['torso', 0.62, 0.95, 'post', 6]],
  lats: [['torso', 0.38, 0.82, 'post', 5]],
  shoulders: [['upper', 0, 0.32, 'mid', 8]],
  biceps: [['upper', 0.3, 0.9, 'ant', 4]],
  triceps: [['upper', 0.3, 0.9, 'post', 4]],
  forearms: [['fore', 0.05, 0.7, 'mid', 4]],
  core: [['torso', 0.12, 0.58, 'ant', 6]],
  obliques: [['torso', 0.15, 0.55, 'mid', 6]],
  lower_back: [['torso', 0.05, 0.42, 'post', 5]],
  glutes: [['thigh', 0, 0.3, 'post', 8]],
  hip_flexors: [['thigh', 0, 0.28, 'ant', 5]],
  adductors: [['thigh', 0.1, 0.75, 'mid', 4]],
  abductors: [['thigh', 0, 0.4, 'mid', 6]],
  quads: [['thigh', 0.18, 0.88, 'ant', 5]],
  hamstrings: [['thigh', 0.25, 0.9, 'post', 5]],
  calves: [['shin', 0.08, 0.6, 'post', 5]],
  tibialis: [['shin', 0.1, 0.75, 'ant', 4]]
};
const ALL_MAJOR = ['shoulders', 'chest', 'upper_back', 'core', 'glutes', 'quads', 'hamstrings', 'calves'];

function muscleShapes(j: Joints, front: boolean, roles: MuscleRoles): { near: Shape[]; far: Shape[]; body: Shape[] } {
  const out = { near: [] as Shape[], far: [] as Shape[], body: [] as Shape[] };
  const expand = (ms: readonly string[]) => ms.flatMap((m) => (m === 'full_body' ? ALL_MAJOR : m === 'cardio' ? [] : [m]));
  const role = new Map<string, Tone>();
  for (const m of expand(roles.secondary)) role.set(m, 'stab');
  for (const m of expand(roles.primary)) role.set(m, 'work');
  const segs = (seg: Seg): { a: Pt; b: Pt; side: 'near' | 'far' | 'body'; torso?: boolean }[] =>
    seg === 'torso' ? [{ a: j.hip, b: j.sh, side: 'body', torso: true }]
      : seg === 'neck' ? [{ a: j.sh, b: mix(j.sh, j.hd, 0.5), side: 'body', torso: true }]
        : seg === 'thigh' ? [{ a: j.hipN, b: j.kneeN, side: 'near' }, { a: j.hipF, b: j.kneeF, side: 'far' }]
          : seg === 'shin' ? [{ a: j.kneeN, b: j.ankleN, side: 'near' }, { a: j.kneeF, b: j.ankleF, side: 'far' }]
            : seg === 'upper' ? [{ a: j.shN, b: j.elbowN, side: 'near' }, { a: j.shF, b: j.elbowF, side: 'far' }]
              : [{ a: j.elbowN, b: j.wristN, side: 'near' }, { a: j.elbowF, b: j.wristF, side: 'far' }];
  for (const [m, tone] of role) {
    for (const [seg, t0, t1, side, w] of MUSCLES[m] ?? []) {
      for (const g of segs(seg)) {
        const dx = g.b[0] - g.a[0], dy = g.b[1] - g.a[1], len = Math.hypot(dx, dy) || 1;
        // Anterior normal: limbs hang from their joint, the torso rises from the hip, so they rotate opposite ways.
        let nx = dy / len, ny = -dx / len;
        if (g.torso) { nx = -nx; ny = -ny; }
        const k = front || side === 'mid' ? 0 : side === 'ant' ? 3 : -3;
        const a: Pt = [g.a[0] + dx * t0 + nx * k, g.a[1] + dy * t0 + ny * k];
        const b: Pt = [g.a[0] + dx * t1 + nx * k, g.a[1] + dy * t1 + ny * k];
        out[g.side].push({ t: 'line', a, b, tone, w: w * 1.3, o: g.side === 'far' ? 0.55 : 1 });
      }
    }
  }
  return out;
}

export function shapesAt(d: Demo, ms: number, roles?: MuscleRoles): Shape[] {
  const f = frameAt(d, ms);
  const { j } = f;
  const out: Shape[] = [];
  if (!d.hang) out.push({ t: 'line', a: [-500, 0], b: [500, 0], tone: 'floor', w: 1.5 });
  for (const p of d.props ?? []) out.push(...propShapes(p, f, true));
  const limb = (pts: Pt[], tone: Tone, w: number) => { for (let i = 0; i < pts.length - 1; i++) out.push({ t: 'line', a: pts[i], b: pts[i + 1], tone, w }); };
  const mus = roles ? muscleShapes(j, !!d.front, roles) : { near: [], far: [], body: [] };
  limb([j.hipF, j.kneeF, j.ankleF, j.toeF], 'far', 6);
  limb([j.shF, j.elbowF, j.wristF], 'far', 5);
  out.push(...mus.far);
  if (d.front) { limb([j.hipF, j.hipN], 'body', 7); limb([j.shF, j.shN], 'body', 7); }
  limb([j.hip, j.sh], 'body', 9);
  limb([j.sh, mix(j.sh, j.hd, 0.45)], 'body', 5);
  out.push(...mus.body);
  out.push({ t: 'circle', c: j.hd, r: L.head, tone: 'body', fill: true });
  limb([j.hipN, j.kneeN, j.ankleN, j.toeN], 'near', 6.5);
  limb([j.shN, j.elbowN, j.wristN], 'near', 5.5);
  out.push(...mus.near);
  for (const p of d.props ?? []) out.push(...propShapes(p, f, false));
  return out;
}
