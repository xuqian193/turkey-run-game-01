// Gobble & Go — configuration.
// One clear job: every number that tunes how the game feels lives here,
// so the jump, the chase and the difficulty curve can be tuned in one place.
// All values were tuned by hand for this game (fixed 60 Hz step, see main.js).

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const GROUND_Y = 600; // y of the top of the ground strip
export const PLAYER_X = 260; // the turkey stays near here; the world scrolls

export const GOAL_DISTANCE_M = 2000; // reaching this = ESCAPED
export const START_LIVES = 3;
export const MAX_LIVES = 3;

// Player physics (pixels, seconds). Jump height = v^2 / (2*g):
// 980^2 / (2*2600) ~= 185 px, comfortably over the tallest oven (112 px).
export const GRAVITY = 2600;
export const FALL_GRAVITY_MULT = 1.55;
export const JUMP_VELOCITY = 980;
export const FLAP_VELOCITY = 840; // second jump in the air (wing flap)
export const MAX_FALL = 1250;
export const COYOTE_TIME = 0.09;
export const JUMP_BUFFER = 0.12;
export const JUMP_CUT = 0.45; // releasing jump early cuts upward speed to this
export const SLIDE_TIME = 0.55;
export const PLAYER_W = 62;
export const PLAYER_H = 66;

// The chase. `farmerGap` is pixels between the turkey and the farmer.
// Corn pushes him back, stumbles pull him in, 0 means he grabs the turkey.
export const FARMER_START_GAP = 280;
export const FARMER_MAX_GAP = 340;
export const FARMER_DRIFT = 7; // px/s he closes in on his own (pressure)
export const FARMER_CORN_PUSH = 34;
export const FARMER_HIT_PULL = 120;
export const FARMER_NEAR_MISS_PUSH = 16;
export const FARMER_HIDE_PUSH = 90;

// Speed / difficulty. Speed grows with distance; spawn gaps stay jumpable
// because they are measured in seconds of travel, not pixels.
export const BASE_SPEED = 340;
export const SPEED_PER_M = 0.14;
export const MAX_SPEED = 640;
export const MIN_SPAWN_GAP_S = 0.62;
export const MAX_SPAWN_GAP_S = 1.15;

// Scoring.
export const SCORE_PER_M = 10;
export const CORN_SCORE = 100;
export const FEATHER_SCORE = 250;
export const HEART_SCORE = 300;
export const NEAR_MISS_SCORE = 40;

// The four stages of the escape. The kitchen is where the ovens and the
// carving knives live; the forest gate is the finish line.
export const STAGES = [
  { name: 'THE FARMYARD', from: 0, sky: ['#ffd98a', '#ff9e57'], hill: '#7fae4c', ground: '#b98a4a' },
  { name: 'THE BARN & COOP', from: 500, sky: ['#ffc46b', '#e8703f'], hill: '#6f9e46', ground: '#a87c42' },
  { name: 'THE KITCHEN', from: 1000, sky: ['#f7b267', '#c96f2e'], hill: '#8a6a44', ground: '#8d6b3f' },
  { name: 'THE FOREST EDGE', from: 1500, sky: ['#a8d8a0', '#5e9e6a'], hill: '#4e8a44', ground: '#7d5f36' },
];

export function stageFor(distanceM) {
  let stage = STAGES[0];
  for (const s of STAGES) if (distanceM >= s.from) stage = s;
  return stage;
}

export function stageIndexFor(distanceM) {
  let idx = 0;
  STAGES.forEach((s, i) => { if (distanceM >= s.from) idx = i; });
  return idx;
}

export function speedFor(distanceM) {
  return Math.min(MAX_SPEED, BASE_SPEED + distanceM * SPEED_PER_M);
}

// Autumn palette (original art direction for this game).
export const PALETTE = {
  turkeyBody: '#8a5a2b',
  turkeyDark: '#6b421e',
  turkeyLight: '#c98d4b',
  turkeyHead: '#e8b48c',
  wattle: '#d9382b',
  beak: '#f2a007',
  tailA: '#7a4a22',
  tailB: '#a06a30',
  tailC: '#d98e32',
  farmerShirt: '#3f6fb5',
  farmerOveralls: '#2e4d7a',
  farmerSkin: '#e8b48c',
  farmerHat: '#d9b36c',
  ovenBody: '#5a5f6b',
  ovenGlow: '#ff7a1a',
  knifeBlade: '#dfe6ee',
  knifeHandle: '#4a2f1d',
  corn: '#ffd23e',
  heart: '#e63946',
};
