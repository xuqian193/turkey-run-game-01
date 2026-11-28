// Gobble & Go — unit + headless playthrough tests (Node 22, no browser).
// Run: node --test tests/game.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROUND_Y, GOAL_DISTANCE_M, PLAYER_X, PLAYER_W, stageFor, speedFor, farmerDriftFor } from '../game/src/config.js';
import { makeRng } from '../game/src/random.js';
import {
  createGameState, createPlayer, stepPlayer, stepPlayerPhysics, cutJump,
  startSlide, stepFarmer, takeHit, nearMiss, collectPickup, overlaps,
  playerHitbox, hideInHay,
} from '../game/src/physics.js';
import { makeObstacle, spawnChunk, nextSpawnGap } from '../game/src/world.js';
import { createInput, endInputFrame } from '../game/src/input.js';
import { stepGame, startRun, endRun, STEP } from '../game/src/main.js';
import { stageShot } from '../game/src/shots.js';
import { render, obstacleHitbox } from '../game/src/render.js';
import { runBot } from './bot-harness.mjs';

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

test('flapping while still rising fast never cuts the jump', () => {
  // The old flap set vy = -FLAP_VELOCITY outright, so a flap right after
  // takeoff slammed a -1150 rise down to -840 and dropped the turkey onto
  // the obstacle. The flap must only ever lift (vy = min(vy, -FLAP)).
  const p = createPlayer();
  p.grounded = false; p.y = GROUND_Y - 100; p.jumps = 1; p.vy = -1100;
  const input = createInput();
  input.jumpBuffer = 0.12;
  assert.equal(stepPlayer(p, input, STEP), 'flap');
  assert.equal(p.vy, -1100, 'rising fast: flap leaves vy alone');
  // Falling, the same flap is a real save-hop.
  p.jumps = 1; p.vy = 200;
  input.jumpBuffer = 0.12;
  assert.equal(stepPlayer(p, input, STEP), 'flap');
  assert.ok(p.vy < 0, 'falling: flap gives upward velocity');
});

test('farmer drift grows with distance and he lunges when close', () => {
  assert.equal(farmerDriftFor(0), 7);
  assert.equal(farmerDriftFor(1000), 14);
  assert.equal(farmerDriftFor(5000), 14, 'drift caps at 14');
  const state = freshPlaying();
  state.distance = 1000;
  state.farmerGap = 200;
  stepFarmer(state, 1);
  assert.ok(Math.abs(state.farmerGap - (200 - 14)) < 0.01, `drift 14 at 1000m, gap ${state.farmerGap}`);
  state.farmerGap = 70; // inside lunge range: 14 + 18 = 32 px/s
  stepFarmer(state, 1);
  assert.ok(Math.abs(state.farmerGap - (70 - 32)) < 0.01, `lunge 32 at gap 70, gap ${state.farmerGap}`);
});

test('releasing jump early cuts the rise (variable jump height)', () => {
  const p = createPlayer();
  p.vy = -800;
  cutJump(p);
  assert.ok(p.vy > -800 && p.vy < -300, `cut vy ${p.vy}`);
});

// --- Tap-hop vs knifeFloor (audit failure 1) ---
// The suite used to have no test that actually taps: a 1-frame tap peaked
// at 84.6 px but stayed above the knifeFloor's top for only ~0.33 s, while
// the 92 px-wide knifeFloor needed ~0.45 s to pass under the turkey at
// 340 px/s, so the tap clipped the knife's far edge on the way down. A
// tap must clear the knifeFloor at every trigger distance and speed.
// `trigger` is the gap between the turkey's front and the knife's left
// edge when the tap starts; `speed` is the scroll speed in px/s.
function tapOverKnifeFloorStepGame({ trigger, speed, holdFrames }) {
  const state = freshPlaying();
  // Speed is recomputed from distance each step; park the distance at the
  // value that yields the target speed (340 at 0 m, 500 at ~1143 m).
  state.distance = speed <= 340 ? 0 : (speed - 340) / 0.14;
  state.farmerGap = 340; // the farmer cannot catch the turkey mid-test
  state.lives = 3;
  state.nextGap = 1e9; // no other obstacles spawn during the test
  const r = rng();
  const ob = makeObstacle('knifeFloor', PLAYER_X + PLAYER_W + trigger, r);
  state.obstacles = [ob];
  const input = createInput();
  let hit = false;
  for (let i = 0; i < 180; i++) {
    input.jumpHeld = i < holdFrames;
    if (i === 0) input.jumpBuffer = 0.12;
    const before = state.lives;
    stepGame(state, input, STEP, null, r);
    endInputFrame(input, STEP);
    if (state.lives < before) hit = true;
    if (ob.x + ob.w < state.player.x) break; // cleared it
    if (state.mode !== 'playing') break;
  }
  return { hit, cleared: ob.x + ob.w < state.player.x };
}

test('a 1-3 frame tap-hop clears the knifeFloor through the real stepGame', () => {
  // 640 px/s is not reachable in a real run (speed caps at ~620 before the
  // 2000 m goal), so stepGame covers 340/500 here and the physics-level
  // test below covers 640.
  for (const trigger of [40, 60, 80, 100, 120]) {
    for (const speed of [340, 500]) {
      for (const holdFrames of [1, 2, 3]) {
        const { hit, cleared } = tapOverKnifeFloorStepGame({ trigger, speed, holdFrames });
        assert.equal(hit, false, `${holdFrames}-frame tap hit the knifeFloor at ${trigger}px/${speed}px/s`);
        assert.equal(cleared, true, `${holdFrames}-frame tap never cleared the knifeFloor at ${trigger}px/${speed}px/s`);
      }
    }
  }
});

test('a 1-3 frame tap-hop clears the knifeFloor at 340/500/640 px/s (physics level)', () => {
  // Same jump + collision path stepGame uses (stepPlayer / cutJump on
  // release / stepPlayerPhysics / obstacleHitbox), driven directly so the
  // 640 px/s case can be checked too.
  for (const trigger of [40, 60, 80, 100, 120]) {
    for (const speed of [340, 500, 640]) {
      for (const holdFrames of [1, 2, 3]) {
        const p = createPlayer();
        const input = createInput();
        const ob = makeObstacle('knifeFloor', PLAYER_X + PLAYER_W + trigger, rng());
        let prevHeld = false;
        let t = 0;
        let hit = false;
        let cleared = false;
        for (let i = 0; i < 180; i++) {
          t += STEP;
          input.jumpHeld = i < holdFrames;
          if (i === 0) input.jumpBuffer = 0.12;
          if (prevHeld && !input.jumpHeld && p.vy < 0) cutJump(p);
          prevHeld = input.jumpHeld;
          stepPlayer(p, input, STEP);
          stepPlayerPhysics(p, STEP);
          ob.x -= speed * STEP;
          if (overlaps(playerHitbox(p), obstacleHitbox(ob, t))) { hit = true; break; }
          if (ob.x + ob.w < p.x) { cleared = true; break; }
        }
        assert.equal(hit, false, `${holdFrames}-frame tap hit the knifeFloor at ${trigger}px/${speed}px/s`);
        assert.equal(cleared, true, `${holdFrames}-frame tap never cleared the knifeFloor at ${trigger}px/${speed}px/s`);
      }
    }
  }
});

test('the smart-flap bot survives comparably to the no-flap bot (audit failure 2)', () => {
  // The flap is a save-hop, not a run-killer: with FLAP_VELOCITY 700 the
  // smart bot (flap only while descending, obstacle <=80 px ahead) died
  // at 120-187 m while the same bot without the flap reached 862-1438 m.
  // The smart bot must survive in the same band as the late (no-flap) bot.
  for (const seed of [1, 2, 3]) {
    const smart = runBot({ policy: 'smart', seed });
    const late = runBot({ policy: 'late', seed });
    assert.ok(smart.distanceM >= 600,
      `smart-flap seed ${seed} died at ${smart.distanceM}m (late reached ${late.distanceM}m)`);
    assert.ok(smart.distanceM >= 0.5 * late.distanceM,
      `smart-flap seed ${seed} reached ${smart.distanceM}m, under half of late's ${late.distanceM}m`);
  }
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

test('title-screen mute button toggles mute and does not start the run', () => {
  const state = createGameState(3);
  state.best = 0;
  const input = createInput();
  const r = rng();
  // A real click on the speaker also buffers a jump (pointerdown -> pressJump).
  const clickMute = () => {
    input.pointerX = 1240; input.pointerY = 40; // centre of the mute button
    input.pointerPressed = true; input.confirmPressed = true;
    input.jumpBuffer = 0.12; input.jumpHeld = true;
  };
  clickMute();
  let s = stepGame(state, input, STEP, null, r);
  assert.equal(s.mode, 'title', 'mute click must not start the run');
  assert.equal(s.muted, true, 'mute click toggles muted on');
  clickMute();
  s = stepGame(s, input, STEP, null, r);
  assert.equal(s.mode, 'title');
  assert.equal(s.muted, false, 'second mute click toggles muted off');
});

test('the click that starts a run does not trigger an opening hop', () => {
  const state = createGameState(3);
  const input = createInput();
  const r = rng();
  // Click START (centre 640, 548); the click also buffers a jump, as a real
  // pointerdown does (pressJump + confirmPressed).
  input.pointerX = 640; input.pointerY = 548;
  input.pointerPressed = true; input.confirmPressed = true;
  input.jumpBuffer = 0.12; input.jumpHeld = true;
  let s = stepGame(state, input, STEP, null, r);
  assert.equal(s.mode, 'playing');
  // Hold the click for half a second, as a real player would: no hop.
  for (let i = 0; i < 30; i++) {
    s = stepGame(s, input, STEP, null, r);
    endInputFrame(input, STEP);
  }
  assert.equal(s.stats.jumps, 0, 'starting click must not jump');
  assert.equal(s.player.grounded, true);
  assert.ok(Math.abs(s.player.y - (GROUND_Y - s.player.h)) < 1, 'turkey stays on the ground');
  // A fresh jump press after starting still works.
  input.jumpHeld = false;
  input.jumpBuffer = 0.12;
  input.jumpHeld = true;
  s = stepGame(s, input, STEP, null, r);
  assert.equal(s.stats.jumps, 1, 'a fresh jump press after starting works');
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
