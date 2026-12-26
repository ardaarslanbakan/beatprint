// Dance styles. Each has its own signature shapes, footwork and a "groove":
// how the body bounces, sways and snaps between moves. A song gets the style
// that suits its scene and tempo.
//
// Arms:  A(leftUpper, leftFore, rightUpper, rightFore, [depth x4])
// Legs:  G(leftThigh, leftShin, rightThigh, rightShin, [depth x4])
const A = (lu, lf, ru, rf, z = [0, 0, 0, 0]) => ({ lu, lf, ru, rf, luz: z[0], lfz: z[1], ruz: z[2], rfz: z[3] });
const G = (lt, ls, rt, rs, z = [0, 0, 0, 0]) => ({ lt, ls, rt, rs, ltz: z[0], lsz: z[1], rtz: z[2], rsz: z[3] });

// Shapes every style can use, by difficulty tier.
export const BASE_ARMS = [
  [A(150, 160, 150, 160), A(90, 90, 90, 90), A(90, 180, 90, 180), A(45, 45, 45, 45), A(45, -40, 45, -40), A(15, 10, 165, 170), A(165, -170, 165, -170)],
  [A(135, 135, 45, 45), A(40, -45, 140, 150), A(90, 180, 90, 90), A(90, 180, 90, 0), A(-80, -90, 90, 90), A(80, -80, 80, -80, [0, 30, 0, 30]), A(60, 170, 60, 170)],
  [A(150, 100, 90, 180), A(90, 90, 90, -90, [0, 0, 0, 30]), A(170, 175, -20, -25), A(120, 60, 60, 120), A(40, -45, 90, 180)],
];
export const BASE_LEGS = [
  [G(6, 3, 6, 3), G(22, 12, 22, 12)],
  [G(5, 3, 30, 15), G(46, -12, 46, -12, [22, -25, 22, -25]), G(10, 5, 45, -5), G(4, 2, 8, 3, [0, 0, 26, -12])],
  [G(3, 0, 12, 2, [0, 0, 72, -20]), G(3, 0, 60, 55), G(3, 0, 8, 6, [0, 0, 55, 40]), G(3, 0, 72, 5)],
];
export const BASE_LEANS = [[0], [0, 0, 8], [0, 10, 16]];

export const STYLES = {
  pop: {
    label: 'Pop',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(42, -100, 42, -100, [30, 42, 30, 42]), ...G(6, 3, 6, 3) }, { ...A(90, 90, 90, 90), ...G(22, 12, 22, 12) }, { ...A(165, 172, 165, 172), ...G(6, 3, 6, 3) }, { ...A(45, 45, 45, 45), ...G(22, 12, 22, 12) }], [{ ...A(48, -48, 92, 92), ...G(5, 3, 30, 15), lean: 6 }, { ...A(48, -48, 48, -48), ...G(6, 3, 6, 3) }, { ...A(92, 92, 48, -48), ...G(30, 15, 5, 3), lean: -6 }, { ...A(150, 160, 150, 160), ...G(6, 3, 6, 3) }]],
    arms: [],
    legs: [],
    fills: [A(30, -50, 30, -50, [25, 70, 25, 70]), A(60, 100, 60, 100)],
    groove: { bounce: 0.55, sway: 0.4, twist: 0.35, nod: 0.3, move: 0.6, lag: 0.05, over: 0.1 },
    spin: 0.25,
    travel: ['stepTouch', 'travel', 'fwdBack'],
  },
  disco: {
    label: 'Disco',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(40, -45, 140, 150), ...G(8, 4, 28, 14), lean: 6 }, { ...A(40, -45, -35, -40, [0, 0, 20, 25]), ...G(-8, -4, 16, 8), lean: -6 }, { ...A(40, -45, 140, 150), ...G(8, 4, 28, 14), lean: 6 }, { ...A(140, 150, 140, 150), ...G(22, 12, 22, 12) }], [{ ...A(60, -80, 60, -100, [30, 50, 30, 30]), ...G(8, 4, 8, 4) }, { ...A(15, 10, 90, 150), ...G(8, 4, 28, 14), twist: 14 }, { ...A(60, -100, 60, -80, [30, 30, 30, 50]), ...G(8, 4, 8, 4) }, { ...A(90, 150, 15, 10), ...G(28, 14, 8, 4), twist: -14 }]],
    arms: [A(40, -45, 140, 150), A(40, -45, -30, -35), A(35, -70, 35, -70, [10, 65, 10, 65]), A(150, 155, 150, 155), A(90, 90, 60, 170), A(140, 150, -30, -35)],
    legs: [G(8, 4, 28, 14), G(-8, -4, 16, 8)],
    fills: [A(35, -70, 35, -70, [10, 70, 10, 70]), A(30, 60, 30, 60, [30, 50, 30, 50]), A(45, -40, 45, -40)],
    groove: { bounce: 0.45, sway: 0.9, twist: 0.7, nod: 0.25, move: 0.55, lag: 0.06, over: 0.12 },
    spin: 0.5,
    travel: ['stepTouch', 'travel', 'zigzag'],
  },
  hiphop: {
    label: 'Hip-hop',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(40, -100, 40, -100, [20, 35, 20, 35]), ...G(26, 10, 26, 10, [18, -22, 18, -22]) }, { ...A(70, 60, 70, 60, [20, 30, 20, 30]), ...G(38, -6, 38, -6, [26, -30, 26, -30]) }, { ...A(15, 10, 110, 175), ...G(8, 4, 34, 18, [10, -12, 10, -12]) }, { ...A(25, 40, 25, 40, [30, 65, 30, 65]), ...G(26, 10, 26, 10, [18, -22, 18, -22]) }], [{ ...A(20, 10, 60, -20, [0, 0, 50, 70]), ...G(8, 4, 34, 18, [10, -12, 10, -12]), pitch: -6, lean: 8 }, { ...A(40, -100, 40, -100, [20, 35, 20, 35]), ...G(38, -6, 38, -6, [26, -30, 26, -30]), pitch: 10 }, { ...A(60, -20, 20, 10, [50, 70, 0, 0]), ...G(34, 18, 8, 4, [10, -12, 10, -12]), pitch: -6, lean: -8 }, { ...A(90, 180, 90, 180), ...G(26, 10, 26, 10, [18, -22, 18, -22]) }]],
    arms: [A(40, -100, 40, -100, [20, 35, 20, 35]), A(100, -125, 125, 125), A(90, 180, 90, 180), A(25, 40, 25, 40, [30, 65, 30, 65]), A(15, 10, 110, 175), A(60, -20, 60, -20, [40, 55, 40, 55]), A(20, 10, 80, 60, [0, 0, 40, 60])],
    legs: [G(26, 10, 26, 10, [18, -22, 18, -22]), G(38, -6, 38, -6, [26, -30, 26, -30]), G(8, 4, 34, 18, [10, -12, 10, -12])],
    fills: [A(25, 40, 25, 40, [30, 60, 30, 60]), A(40, -100, 40, -100, [20, 35, 20, 35]), A(20, 20, 20, 20, [-15, 10, -15, 10])],
    groove: { bounce: 1.0, sway: 0.45, twist: 0.45, nod: 0.8, move: 0.42, lag: 0.07, over: 0.08 },
    spin: 0.08,
    travel: ['fwdBack', 'stepTouch', 'none'],
  },
  rock: {
    label: 'Rock',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(70, -30, 40, -100, [10, 40, 10, 45]), ...G(30, 8, 30, 8) }, { ...A(70, -30, 40, -60, [10, 40, 10, 45]), ...G(34, 4, 34, 4, [14, -18, 14, -18]), pitch: 14 }, { ...A(15, 10, 170, 172), ...G(30, 8, 30, 8) }, { ...A(155, 160, 155, 160), ...G(12, 4, 40, 0, [0, 0, 20, -20]) }], [{ ...A(120, 170, 120, 170), ...G(30, 8, 30, 8) }, { ...A(60, 150, 60, 150, [20, 30, 20, 30]), ...G(34, 4, 34, 4, [14, -18, 14, -18]), pitch: 22 }, { ...A(15, 10, 120, 170), ...G(30, 8, 30, 8) }, { ...A(30, 30, 30, 30, [-20, 10, -20, 10]), ...G(34, 4, 34, 4, [14, -18, 14, -18]), pitch: 22 }]],
    arms: [A(15, 10, 170, 172), A(155, 160, 155, 160), A(70, -30, 40, -100, [10, 40, 10, 45]), A(90, 180, 90, 180), A(20, 10, 90, 90, [0, 0, 55, 65]), A(120, 170, 120, 170)],
    legs: [G(30, 8, 30, 8), G(34, 4, 34, 4, [14, -18, 14, -18]), G(12, 4, 40, 0, [0, 0, 20, -20])],
    fills: [A(70, -30, 40, -100, [10, 40, 10, 45]), A(30, 30, 30, 30, [-20, 10, -20, 10]), A(60, 150, 60, 150)],
    groove: { bounce: 0.8, sway: 0.2, twist: 0.3, nod: 1.3, move: 0.4, lag: 0.04, over: 0.14 },
    spin: 0.1,
    travel: ['none', 'fwdBack', 'stepTouch'],
  },
  latin: {
    label: 'Latin',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(80, 60, 160, -150), ...G(-8, -4, 16, 8), sway: 0.03 }, { ...A(60, -30, 60, -30, [20, 45, 20, 45]), ...G(6, 3, 6, 3, [-22, 10, 6, 0]) }, { ...A(160, -150, 80, 60), ...G(16, 8, -8, -4), sway: -0.03 }, { ...A(120, 170, 120, 170), ...G(10, 5, 30, 10) }], [{ ...A(70, 100, 70, 100, [15, 25, 15, 25]), ...G(4, 2, 8, 3, [0, 0, 28, -14]), twist: 16 }, { ...A(100, 120, 35, -60), ...G(-8, -4, 16, 8) }, { ...A(70, 100, 70, 100, [15, 25, 15, 25]), ...G(8, 3, 4, 2, [28, -14, 0, 0]), twist: -16 }, { ...A(35, -60, 100, 120), ...G(16, 8, -8, -4) }]],
    arms: [A(80, 60, 160, -150), A(60, -30, 60, -30, [20, 45, 20, 45]), A(100, 120, 35, -60), A(120, 170, 120, 170), A(45, -40, 90, 110), A(70, 110, 150, 175)],
    legs: [G(-8, -4, 16, 8), G(4, 2, 8, 3, [0, 0, 28, -14]), G(6, 3, 6, 3, [-22, 10, 6, 0]), G(10, 5, 30, 10)],
    fills: [A(60, -30, 60, -30, [20, 45, 20, 45]), A(50, 70, 50, 70, [20, 30, 20, 30]), A(45, -40, 70, 100)],
    groove: { bounce: 0.3, sway: 1.1, twist: 0.85, nod: 0.2, move: 0.7, lag: 0.08, over: 0.1 },
    spin: 0.55,
    travel: ['box', 'travel', 'fwdBack'],
  },
  flow: {
    label: 'Flowing',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(100, 80, 100, 120), ...G(6, 3, 26, 14) }, { ...A(100, 120, 100, 80), ...G(26, 14, 6, 3) }, { ...A(150, 130, 100, 80), ...G(10, 5, 50, -8, [0, 0, 10, -15]), lean: 8 }, { ...A(60, 70, 60, 70, [45, 60, 45, 60]), ...G(6, 3, 6, 3) }], [{ ...A(170, -175, 170, -175), ...G(6, 3, 26, 14) }, { ...A(120, 140, 60, 40), ...G(10, 5, 50, -8, [0, 0, 10, -15]), lean: 10 }, { ...A(80, 95, 80, 95, [20, 30, 20, 30]), ...G(4, 2, 6, 2, [0, 0, 30, -10]) }, { ...A(60, 40, 120, 140), ...G(50, -8, 10, 5, [10, -15, 0, 0]), lean: -10 }]],
    arms: [A(120, 140, 60, 40), A(170, -175, 170, -175), A(80, 95, 80, 95, [20, 30, 20, 30]), A(100, 110, -40, -50), A(60, 70, 60, 70, [45, 60, 45, 60]), A(150, 130, 100, 80), A(30, 20, 160, 140)],
    legs: [G(10, 5, 50, -8, [0, 0, 10, -15]), G(6, 3, 26, 14), G(4, 2, 6, 2, [0, 0, 30, -10])],
    fills: [A(60, 70, 60, 70, [40, 55, 40, 55]), A(100, 120, 100, 120), A(40, 30, 40, 30, [-10, 5, -10, 5])],
    groove: { bounce: 0.15, sway: 0.55, twist: 0.5, nod: 0.12, move: 0.95, lag: 0.12, over: 0.04 },
    spin: 0.35,
    travel: ['travel', 'zigzag', 'fwdBack'],
  },
  electro: {
    label: 'Electro',
    // Signature four-count combos: arms, legs and body together.
    combos: [[{ ...A(90, 180, 90, 0), ...G(18, 0, 18, 0) }, { ...A(90, 0, 90, 180), ...G(18, 0, 18, 0) }, { ...A(0, 90, 0, 90), ...G(0, 0, 36, 0) }, { ...A(90, 90, 90, 90, [0, 60, 0, 60]), ...G(18, 0, 18, 0) }], [{ ...A(0, 90, 90, 180), ...G(18, 0, 18, 0), twist: 15 }, { ...A(90, 180, 0, 90), ...G(18, 0, 18, 0), twist: -15 }, { ...A(90, 180, 90, 180), ...G(0, 0, 36, 0) }, { ...A(0, 0, 0, 0, [0, 85, 0, 85]), ...G(30, -30, 30, -30, [20, -20, 20, -20]), pitch: 8 }]],
    arms: [A(90, 180, 90, 0), A(0, 90, 0, 90), A(90, 90, 0, 90), A(0, 90, 90, 180), A(90, 0, 90, 0), A(180, 90, 0, 90), A(90, 180, 0, 0)],
    legs: [G(18, 0, 18, 0), G(0, 0, 36, 0), G(30, -30, 30, -30, [20, -20, 20, -20])],
    fills: [A(10, 10, 10, 10, [0, 85, 0, 85]), A(0, 90, 0, 90), A(90, 90, 90, 90, [0, 60, 0, 60])],
    groove: { bounce: 0.35, sway: 0.15, twist: 0.2, nod: 0.3, move: 0.3, lag: 0, over: 0.02 },
    spin: 0.05,
    travel: ['none', 'stepTouch', 'box'],
  },
};

// Footwork that moves the dancer around the floor: where the body should be on
// each beat, as [sideways, toward the viewer] times `a` body heights.
export const TRAVEL = {
  none: { a: 0, pts: [[0, 0]] },
  stepTouch: { a: 0.1, pts: [[1, 0], [1, 0], [-1, 0], [-1, 0]] },
  travel: { a: 0.22, pts: [[0.5, 0], [1, 0], [1, 0], [0.5, 0], [-0.5, 0], [-1, 0], [-1, 0], [-0.5, 0]] },
  fwdBack: { a: 0.2, pts: [[0, 0.5], [0, 1], [0, 0.5], [0, 0]] },
  box: { a: 0.08, pts: [[-1, 1], [1, 1], [1, -1], [-1, -1]] },
  zigzag: { a: 0.18, pts: [[0.5, 0.5], [1, 1], [0.5, 0.5], [0, 0], [-0.5, 0.5], [-1, 1], [-0.5, 0.5], [0, 0]] },
};

// Gestures that act out a lyric. A choreography plan places these on beats.
// A gesture is an arm shape that may also set the legs and body. One built with
// `seq` is a short move: the first shape lands on the beat (and is the one
// scored), the rest follow every `step` beats.
const seq = (step, first, ...rest) => ({ ...first, seq: rest, step });
const HEART = A(138, -158, 138, -158), HUG = A(42, -100, 42, -100, [30, 42, 30, 42]), ON_HEART = A(15, 10, 32, -95, [0, 0, 30, 48]);
const SHADE = A(15, 10, 100, -122, [0, 0, 20, 30]), SQUAT = G(44, -12, 44, -12, [22, -25, 22, -25]);
const RUN_L = { ...A(15, 20, 15, 20, [45, 80, -35, 10]), ...G(4, 2, 10, 4, [0, 0, 62, -25]), pitch: 8 };
const RUN_R = { ...A(15, 20, 15, 20, [-35, 10, 45, 80]), ...G(10, 4, 4, 2, [62, -25, 0, 0]), pitch: 8 };
const WALK_L = { ...A(12, 10, 12, 10, [28, 35, -22, -5]), ...G(4, 2, 8, 3, [-12, 0, 26, -12]) };
const WALK_R = { ...A(12, 10, 12, 10, [-22, -5, 28, 35]), ...G(8, 3, 4, 2, [26, -12, -12, 0]) };
const STAR = { ...A(140, 150, 140, 150), ...G(24, 22, 24, 22), air: 0.14 };
const ROLL_A = A(60, -55, 60, -130, [30, 55, 30, 25]), ROLL_B = A(60, -130, 60, -55, [30, 25, 30, 55]);
export const GESTURES = {
  point_up: A(15, 10, 172, 176),
  both_up: A(165, 172, 165, 172),
  reach_out: seq(1, A(55, 55, 55, 55, [70, 82, 70, 82]), A(40, -90, 40, -90, [30, 45, 30, 45])),
  point_you: A(15, 10, 30, 30, [0, 0, 78, 86]),
  point_away: A(15, 10, 92, 92),
  heart: seq(1, { ...HEART, lean: 7 }, { ...HEART, lean: -7 }),
  hand_on_heart: ON_HEART,
  hug: seq(1, HUG, { ...HUG, twist: 14 }, { ...HUG, twist: -14 }),
  wave: seq(0.5, A(15, 10, 120, 150), A(15, 10, 120, -160), A(15, 10, 120, 150), A(15, 10, 120, -160)),
  fly: seq(1, A(102, 96, 102, 96), A(80, 70, 80, 70), A(112, 120, 112, 120)),
  shrug: A(48, 122, 48, 122),
  pray: A(30, -62, 30, -62, [30, 62, 30, 62]),
  dream: A(15, 10, 72, -150),
  look_far: seq(1, { ...SHADE, twist: 16 }, { ...SHADE, twist: -16 }),
  strong: seq(0.5, A(90, 180, 90, 180), A(90, 150, 90, 150), A(90, 180, 90, 180)),
  clap_high: seq(0.5, A(170, -172, 170, -172), A(150, 165, 150, 165), A(170, -172, 170, -172)),
  sweep_side: seq(1, A(128, 140, -128, -140), A(-128, -140, 128, 140)),
  push_away: A(70, 70, 70, 70, [55, 85, 55, 85]),
  fall: seq(1, { ...A(28, 18, 28, 18, [38, 28, 38, 28]), lean: 0, pitch: 16 }, { ...A(20, 10, 20, 10, [30, 20, 30, 20]), ...G(30, -10, 30, -10, [20, -22, 20, -22]), pitch: 32 }),
  rise: seq(1, A(70, 80, 70, 80, [45, 40, 45, 40]), A(120, 150, 120, 150, [20, 10, 20, 10]), A(160, 172, 160, 172)),
  disco_point: seq(1, A(40, -45, 140, 150), A(40, -45, -35, -40, [0, 0, 20, 25]), A(40, -45, 140, 150)),
  no: seq(1, A(60, 150, 60, 150, [30, 40, 30, 40]), A(70, 75, 70, 75, [25, 30, 25, 30])),
  spin: { ...A(100, 95, 100, 95), spin: 1 },
  mirror: seq(1, { ...A(48, -48, 40, 165, [0, 0, 45, 55]), lean: 6 }, { ...A(48, -48, 40, 165, [0, 0, 45, 55]), lean: -6, twist: 12 }),
  sleep: { ...A(-70, -165, 62, -150, [35, 30, 0, 10]), lean: 12, pitch: 4 },
  kiss: seq(1, A(15, 10, 30, -165, [0, 0, 40, 50]), A(15, 10, 60, 70, [0, 0, 70, 80])),
  watch_you: seq(1, A(15, 10, 35, -160, [0, 0, 40, 48]), A(15, 10, 30, 30, [0, 0, 78, 86])),
  rain: seq(0.5, A(165, 172, 165, 172), A(140, 150, 140, 150, [35, 35, 35, 35]), A(100, 110, 100, 110, [50, 50, 50, 50]), A(55, 60, 55, 60, [45, 45, 45, 45])),
  run: seq(0.5, RUN_L, RUN_R, RUN_L, RUN_R),
  walk: seq(1, WALK_L, WALK_R, WALK_L),
  together: seq(1, { ...A(60, 55, 60, 55), sway: 0.03, lean: 5 }, { ...A(60, 55, 60, 55), sway: -0.03, lean: -5 }),
  snap: seq(1, { ...A(15, 10, 85, 165, [0, 0, 10, 20]), lean: 6, twist: 10 }, { ...A(85, 165, 15, 10, [10, 20, 0, 0]), lean: -6, twist: -10 }),
  cry: { ...A(40, -150, 40, -150, [35, 50, 35, 50]), pitch: 10 },
  shout: A(82, -112, 82, -112, [20, 45, 20, 45]),
  bow: { ...A(20, 15, 40, -80, [10, 10, 30, 40]), pitch: 38 },
  get_low: { ...A(60, 30, 60, 30, [30, 40, 30, 40]), ...SQUAT, pitch: 10 },
  jump: seq(0.5, STAR, { ...A(20, 10, 20, 10, [-20, 0, -20, 0]), ...SQUAT, pitch: 12 }, STAR),
  kick: seq(1, { ...A(95, 90, 40, -60, [0, 0, 20, 40]), ...G(3, 0, 12, 2, [0, 0, 72, -20]) }, { ...A(45, 45, 45, 45), ...G(6, 3, 6, 3) }),
  heartbeat: seq(0.5, ON_HEART, A(15, 10, 40, -60, [0, 0, 55, 70]), ON_HEART, A(15, 10, 40, -60, [0, 0, 55, 70])),
  clock: seq(1, A(90, 90, 172, 176), A(172, 176, 90, 90)),
  roll: seq(0.5, ROLL_A, ROLL_B, ROLL_A, ROLL_B),
  sway_up: seq(1, { ...A(160, 170, 160, 170), lean: 10 }, { ...A(160, 170, 160, 170), lean: -10 }, { ...A(160, 170, 160, 170), lean: 10 }),
  cheers: A(15, 10, 70, 150, [0, 0, 40, 30]),
  turn_away: seq(1, { ...A(15, 10, 92, 92), twist: 25 }, { ...A(20, 12, 20, 12), yaw: 160 }),
};
export const GESTURE_INFO = {
  point_up: 'one arm straight up (sky, star, high, up, heaven, number one)',
  both_up: 'both arms up (joy, freedom, celebration, yes)',
  reach_out: 'both arms reach to the viewer, then pull in to the chest (come, need, want, give me)',
  point_you: 'pointing at the viewer (you, your)',
  point_away: 'pointing off to the side (there, go, away)',
  heart: 'hands joined above the head in a heart, rocking side to side (love, the big romantic moment)',
  hand_on_heart: 'one hand on the chest (I, me, my heart, feeling, promise)',
  hug: 'arms crossed over the chest, rocking (hold, miss, lonely, cold)',
  wave: 'a raised hand waving (hello, goodbye, hey)',
  fly: 'arms out wide, beating like wings (fly, free, wind, wide, world)',
  shrug: 'elbows in, palms up (why, who knows, maybe, question)',
  pray: 'hands together at the chest (please, hope, wish, pray)',
  dream: 'hand beside the head (dream, think, remember, mind)',
  look_far: 'hand shading the eyes, scanning left and right (see, look, search, far)',
  strong: 'both arms flexed, pumping (strong, power, fight, can)',
  clap_high: 'two claps overhead (clap, party, the beat drops)',
  sweep_side: 'both arms swept to one side and then the other (night, time passing, move over, slide)',
  push_away: 'palms pushing forward (stop, no more, enough, wall)',
  fall: 'arms dropping, then folding forward and down (fall, down, low, tired)',
  rise: 'arms lifting forward and all the way up (rise, grow, morning, wake, begin)',
  disco_point: 'one arm up on the diagonal, down across the body, and up again (dance, disco, fever, groove)',
  no: 'forearms crossed in front, then cut apart (no, never, can\'t, don\'t)',
  spin: 'a full turn with arms out (turn, round, dizzy, spinning, again)',
  mirror: 'one hand held up before the face, the other on the hip, posing (mirror, vain, beautiful, look at me)',
  sleep: 'both hands under a tilted head (sleep, tired, night, bed)',
  kiss: 'a blown kiss (kiss, lips, darling, goodbye love)',
  watch_you: 'fingers to the eyes, then pointing at the viewer (I see you, eyes, watching)',
  rain: 'raised arms shimmering down (rain, tears falling, snow, stars falling)',
  run: 'running on the spot, knees and arms pumping (run, chase, escape, hurry)',
  walk: 'an easy walk on the spot (walk, street, going, on my way)',
  together: 'hands held out low to both sides, stepping side to side (together, hand in hand, we, friends)',
  snap: 'a finger snap out to one side, then the other (snap, just like that, cool, easy)',
  cry: 'hands over the face (cry, tears, shame, can\'t look)',
  shout: 'hands cupped at the mouth (shout, call, sing, say it)',
  bow: 'a deep bow (thank you, sorry, the end)',
  get_low: 'a deep squat with hands forward (low, down on the floor, heavy, bass)',
  jump: 'a star jump (jump, up, burst, wow)',
  kick: 'a front kick (kick, out, break, go)',
  heartbeat: 'hand on the chest pulsing out and back (heartbeat, pounding, alive)',
  clock: 'arms as clock hands swapping places (time, hours, tick-tock, waiting)',
  roll: 'forearms rolling in front of the chest (rolling, round and round, keep going)',
  sway_up: 'both arms overhead swaying left and right (sing along, everybody, lights, crowd)',
  cheers: 'a raised glass (cheers, drink, party, celebrate)',
  turn_away: 'pointing off, then turning the back to the viewer (leave, walk away, goodbye, over)',
};

// Styles that suit each scene, in order of preference.
const THEME_STYLES = {
  disco: ['disco', 'pop', 'electro'],
  city: ['hiphop', 'electro', 'pop'],
  fire: ['rock', 'hiphop', 'electro'],
  love: ['flow', 'latin', 'pop'],
  beach: ['latin', 'pop', 'flow'],
  space: ['electro', 'flow', 'pop'],
  snow: ['pop', 'flow', 'disco'],
  forest: ['flow', 'latin', 'pop'],
};
// Tempo each style feels right at: [ideal BPM, tolerance].
const TEMPO = { pop: [116, 26], disco: [120, 16], hiphop: [94, 20], rock: [140, 30], latin: [104, 22], flow: [80, 24], electro: [128, 22] };

export function pickStyle(analysis, themeId) {
  const live = analysis.phrases.filter((p) => !p.silent);
  const energy = live.reduce((s, p) => s + p.intensity, 0) / Math.max(1, live.length);
  let bpm = analysis.bpm;
  const options = THEME_STYLES[themeId] || THEME_STYLES.disco;
  let best = options[0], bestScore = -Infinity;
  options.forEach((id, rank) => {
    const [ideal, tol] = TEMPO[id];
    // Songs can be felt at half or double time; take the kinder reading.
    const off = Math.min(Math.abs(bpm - ideal), Math.abs(bpm / 2 - ideal), Math.abs(bpm * 2 - ideal));
    let score = (-off / tol) * 0.6 - rank * 0.35;
    if (id === 'flow') score += 0.6 - 1.4 * energy;
    if (id === 'rock' || id === 'electro') score += energy - 0.5;
    if (score > bestScore) { bestScore = score; best = id; }
  });
  return best;
}
