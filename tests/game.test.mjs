// Gobble & Go — unit + headless playthrough tests (Node 22, no browser).
// Run: node --test tests/game.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND_Y, GOAL_DISTANCE_M, stageFor, speedFor } from '../game/src/config.js';
import { makeRng } from '../game/src/random.js';
import {
  createGameState, createPlayer, stepPlayer, stepPlayerPhysics, cutJump,
  startSlide, stepFarmer, takeHit, nearMiss, collectPickup, overlaps,
  playerHitbox, hideInHay,
} from '../game/src/physics.js';
import { makeObstacle, spawnChunk, nextSpawnGap } from '../game/src/world.js';
import { createInput } from '../game/src/input.js';
import { stepGame, startRun, endRun, STEP } from '../game/src/main.js';
import { stageShot } from '../game/src/shots.js';
import { render } from '../game/src/render.js';

const rng = () => makeRng(42);

// A canvas 2D context that absorbs every call (for headless render tests).
export function stubCtx() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(_t, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (prop === 'measureText') return () => ({ width: 10 });
      if (prop === 'getLineDash') return () => [];
      return () => {};
    },
    set() { return true; },
  });
}

function freshPlaying() {
  const state = createGameState(7);
  state.mode = 'playing';
  state._stageIdx = 0;
  state.nextGap = 500;
  return state;
}

test('jump clears the tallest oven (112 px) with margin', () => {
  const p = createPlayer();
  const input = createInput();
  input.jumpBuffer = 0.12;
  input.jumpHeld = true;
  assert.equal(stepPlayer(p, input, STEP), 'jump');
  let minY = p.y;
  for (let i = 0; i < 120; i++) {
    stepPlayerPhysics(p, STEP);
    minY = Math.min(minY, p.y);
    if (p.grounded && i > 5) break;
  }
  const height = (GROUND_Y - p.h) - minY;
  assert.ok(height > 130, `jump height ${height} should clear a 112px oven`);
  assert.ok(p.grounded, 'turkey lands back on the ground');
});

test('coyote time lets the turkey jump just after leaving the ground', () => {
  const p = createPlayer();
  p.grounded = false; p.y = GROUND_Y - p.h - 1; p.coyote = 0.09;
  const input = createInput();
  input.jumpBuffer = 0.12;
  assert.equal(stepPlayer(p, input, STEP), 'jump');
});

test('wing flap gives a second jump in the air, but not a third', () => {
  const p = createPlayer();
  p.grounded = false; p.y = GROUND_Y - 200; p.jumps = 1; p.vy = 100;
  const input = createInput();
  input.jumpBuffer = 0.12;
  assert.equal(stepPlayer(p, input, STEP), 'flap');
  input.jumpBuffer = 0.12;
  assert.equal(stepPlayer(p, input, STEP), null);
});

test('releasing jump early cuts the rise (variable jump height)', () => {
  const p = createPlayer();
  p.vy = -800;
  cutJump(p);
  assert.ok(p.vy > -800 && p.vy < -300, `cut vy ${p.vy}`);
});

test('slide shortens the hitbox', () => {
  const p = createPlayer();
  const standing = playerHitbox(p).h;
  assert.equal(startSlide(p), true);
  assert.ok(playerHitbox(p).h < standing, 'sliding hitbox is shorter');
});

test('AABB overlap is exact', () => {
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 9, y: 9, w: 10, h: 10 }), true);
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }), false);
  assert.equal(overlaps({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 20, w: 5, h: 5 }), false);
});

test('farmer catches the turkey when the gap closes', () => {
  const state = freshPlaying();
  state.farmerGap = 5;
  assert.equal(stepFarmer(state, 1), 'caught');
});

test('a hit costs a life and pulls the farmer in; three hits end the run', () => {
  const state = freshPlaying();
  assert.equal(takeHit(state, 'oven'), 'hit');
  assert.equal(state.lives, 2);
  assert.ok(state.player.invulnT > 0, 'mercy invulnerability after a hit');
  state.player.invulnT = 0;
  assert.equal(takeHit(state, 'knifeFloor'), 'hit');
  state.player.invulnT = 0;
  assert.equal(takeHit(state, 'fence'), 'dead');
});

test('corn pushes the farmer back and scores; near-miss builds the combo', () => {
  const state = freshPlaying();
  state.farmerGap = 100;
  const before = state.score;
  collectPickup(state, { kind: 'corn' });
  assert.equal(state.stats.corn, 1);
  assert.ok(state.farmerGap > 100, 'farmer pushed back by corn');
  assert.ok(state.score > before);
  nearMiss(state);
  assert.equal(state.combo, 1);
  nearMiss(state);
  assert.equal(state.combo, 2);
});

test('hiding in hay needs the ground and a cooldown', () => {
  const state = freshPlaying();
  assert.equal(hideInHay(state), true);
  assert.equal(state.player.hidden, true);
  assert.equal(hideInHay(state), false, 'cannot hide twice at once');
});

test('spawning always makes fair, known obstacle kinds with pickups', () => {
  const state = freshPlaying();
  const kinds = new Set(['fence', 'haybale', 'oven', 'knifeFloor', 'knifeSwing', 'haystack']);
  for (let i = 0; i < 30; i++) {
    const before = state.obstacles.length;
    spawnChunk(state, rng());
    assert.ok(state.obstacles.length > before);
    for (const ob of state.obstacles) assert.ok(kinds.has(ob.kind), `unknown kind ${ob.kind}`);
    state.obstacles = [];
  }
  const gap = nextSpawnGap(state, rng());
  assert.ok(gap > 200 && gap < 1200, `spawn gap ${gap} stays jumpable`);
  const ob = makeObstacle('oven', 500, rng());
  assert.equal(ob.h, 112);
});

test('stages and speed rise with distance', () => {
  assert.equal(stageFor(0).name, 'THE FARMYARD');
  assert.equal(stageFor(1200).name, 'THE KITCHEN');
  assert.equal(stageFor(1999).name, 'THE FOREST EDGE');
  assert.ok(speedFor(1500) > speedFor(0));
  assert.ok(speedFor(99999) <= 640);
});

test('headless playthrough: title -> playing, distance and score grow', () => {
  const state = createGameState(3);
  state.best = 0;
  const input = createInput();
  const r = rng();
  input.confirmPressed = true;
  let s = stepGame(state, input, STEP, null, r);
  assert.equal(s.mode, 'playing');
  // Run 8 seconds with no input: the turkey stumbles, but keeps moving.
  for (let i = 0; i < 60 * 8; i++) {
    input.confirmPressed = false;
    s = stepGame(s, input, STEP, null, r);
    if (s.mode !== 'playing') break;
  }
  assert.ok(s.distance > 50, `distance ${s.distance} should grow`);
  assert.ok(s.score > 0);
  assert.ok(['playing', 'caught'].includes(s.mode));
});

test('headless playthrough: reaching the goal escapes; restart works', () => {
  const state = freshPlaying();
  state.distance = GOAL_DISTANCE_M - 0.05;
  const input = createInput();
  const s = stepGame(state, input, STEP, null, rng());
  assert.equal(s.mode, 'escaped');
  assert.ok(s.endStats && s.endStats.distance >= GOAL_DISTANCE_M - 1);
  // Restart from the end screen.
  input.restartPressed = true;
  const s2 = stepGame(s, input, STEP, null, rng());
  assert.equal(s2.mode, 'playing');
  assert.equal(s2.lives, 3);
  assert.equal(s2.distance, 0);
});

test('endRun records stats and a new best', () => {
  const state = freshPlaying();
  state.score = 5000;
  state.best = 100;
  endRun(state, 'test', false, null);
  assert.equal(state.mode, 'caught');
  assert.equal(state.best, 5000);
  assert.equal(state.newBest, true);
});

test('screenshot staging builds all four scenes and they render', () => {
  const ctx = stubCtx();
  for (const shot of ['start', 'play', 'end', 'win']) {
    const state = stageShot(shot, 1);
    assert.ok(state.mode, `${shot} has a mode`);
    render(ctx, state, 1.23); // must not throw with a stub context
  }
  const play = stageShot('play', 1);
  assert.equal(play.mode, 'playing');
  assert.ok(play.obstacles.some((o) => o.kind === 'oven'), 'play scene has an oven');
  assert.ok(play.obstacles.some((o) => o.kind === 'knifeSwing'), 'play scene has a swinging knife');
  assert.ok(play.farmerGap < 120, 'farmer is close in the play scene');
  const end = stageShot('end', 1);
  assert.equal(end.mode, 'caught');
  assert.ok(end.endStats.score > 0);
  const win = stageShot('win', 1);
  assert.equal(win.mode, 'escaped');
  assert.equal(win.distance, GOAL_DISTANCE_M);
});

test('startRun resets a fresh run but keeps the best score', () => {
  const state = freshPlaying();
  state.best = 777;
  state.score = 999;
  const next = startRun(state, rng());
  assert.equal(next.mode, 'playing');
  assert.equal(next.best, 777);
  assert.equal(next.score, 0);
  assert.equal(next.lives, 3);
});
