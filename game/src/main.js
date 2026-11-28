// Gobble & Go — the game itself: state machine, fixed-step loop, wiring.
// One clear job: own the loop and the rules that connect the other files —
// input -> physics -> world -> render -> audio — and the title / playing /
// paused / caught / escaped screens. The pure step (stepGame) is exported
// so Node can play the game headlessly in the unit tests.

import {
  GROUND_Y, GOAL_DISTANCE_M, START_LIVES, FARMER_START_GAP,
  SCORE_PER_M, NEAR_MISS_SCORE, speedFor, stageFor, stageIndexFor,
} from './config.js';
import { makeRng } from './random.js';
import {
  createGameState, createPlayer, stepPlayer, stepPlayerPhysics, cutJump,
  startSlide, stepFarmer, takeHit, nearMiss, collectPickup, hideInHay,
  stepHide, playerHitbox, overlaps,
} from './physics.js';
import {
  spawnChunk, nextSpawnGap, stepParticles, spawnFeathers, spawnDust,
  spawnSteam, spawnStars, addFloater,
} from './world.js';
import { render, layoutButtons, obstacleHitbox } from './render.js';
import { createInput, attachInput, endInputFrame } from './input.js';
import { createAudio, unlockAudio, setMuted, sfx } from './audio.js';
import { stageShot, parseShot } from './shots.js';

export const STEP = 1 / 60;
export const VERSION = 'gobble-and-go 1.0.0';

const BEST_KEY = 'gobble-and-go-best';
const noSfx = {
  jump() {}, flap() {}, land() {}, corn() {}, feather() {}, heart() {},
  hit() {}, nearMiss() {}, gobble() {}, farmerYell() {}, click() {},
  caught() {}, escaped() {},
};

// The sound functions in audio.js take the audio state as their first
// argument; bind them to it once so the game calls plain no-arg methods.
function bindSfx(audioState) {
  if (!audioState) return noSfx;
  const bound = {};
  for (const key of Object.keys(sfx)) bound[key] = (...args) => sfx[key](audioState, ...args);
  return bound;
}

export function loadBest() {
  try {
    if (typeof localStorage === 'undefined') return 0;
    return Number(localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch { return 0; }
}

export function saveBest(best) {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(BEST_KEY, String(Math.floor(best)));
  } catch { /* storage unavailable: best score just lives for the session */ }
}

export function startRun(state, rng) {
  const best = state.best;
  const muted = state.muted;
  const fresh = createGameState((state.seed + 1) >>> 0);
  fresh.best = best;
  fresh.muted = muted;
  fresh.mode = 'playing';
  fresh.lives = START_LIVES;
  fresh.farmerGap = FARMER_START_GAP;
  fresh.speed = speedFor(0);
  fresh.nextGap = nextSpawnGap(fresh, rng);
  fresh.message = 'RUN! The farmer is coming!';
  fresh.messageT = 2.2;
  fresh.stageAnnounce = 'THE FARMYARD';
  fresh.stageAnnounceT = 2.2;
  return fresh;
}

export function endRun(state, reason, escaped, audio) {
  state.mode = escaped ? 'escaped' : 'caught';
  state.endReason = reason;
  state.endStats = {
    score: state.score, distance: state.distance,
    corn: state.stats.corn, bestCombo: state.bestCombo,
  };
  if (state.score > state.best) {
    state.best = Math.floor(state.score);
    state.newBest = true;
    saveBest(state.best);
  }
  if (escaped) (audio || noSfx).escaped();
  else (audio || noSfx).caught();
  return state;
}

function inside(rect, x, y) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

// The click / keypress that starts (or resumes, or restarts) a run also
// buffers a jump — without this the turkey hops the instant the run begins.
function consumeStartInput(input) {
  input.jumpBuffer = 0;
  input.jumpHeld = false;
  input._prevJumpHeld = false;
}

// --- One fixed step of the whole game (pure except for hooks/audio) ---
export function stepGame(state, input, dt, audioState, rng) {
  const s = bindSfx(audioState);
  state.time += dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt);
  if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
  if (state.messageT > 0) state.messageT -= dt;
  if (state.stageAnnounceT > 0) state.stageAnnounceT -= dt;

  // Mute toggle works on every screen (M key, or the speaker button).
  if (input.mutePressed) {
    state.muted = !state.muted;
    if (audioState) setMuted(audioState, state.muted);
  }
  if (input.pointerPressed && (state.mode === 'playing' || state.mode === 'paused' || state.mode === 'title')) {
    const muteBtn = layoutButtons(state).mute;
    if (inside(muteBtn, input.pointerX, input.pointerY)) {
      state.muted = !state.muted;
      if (audioState) setMuted(audioState, state.muted);
      input.pointerPressed = false;
      input.confirmPressed = false;
    }
  }

  if (state.mode === 'title') {
    const buttons = layoutButtons(state);
    if (input.pointerPressed && inside(buttons.mute, input.pointerX, input.pointerY)) {
      // Mute clicked: handled above, do not start.
    } else if (input.confirmPressed || input.pointerPressed) {
      s.click();
      const next = startRun(state, rng);
      consumeStartInput(input);
      return next;
    }
    return state;
  }

  if (state.mode === 'paused') {
    if (input.pausePressed || input.confirmPressed || input.pointerPressed) {
      state.mode = 'playing';
      s.click();
      consumeStartInput(input);
    }
    return state;
  }

  if (state.mode === 'caught' || state.mode === 'escaped') {
    const buttons = layoutButtons(state);
    const clickedRestart = input.pointerPressed && inside(buttons.restart, input.pointerX, input.pointerY);
    if (input.restartPressed || input.confirmPressed || clickedRestart) {
      s.click();
      const next = startRun(state, rng);
      consumeStartInput(input);
      return next;
    }
    return state;
  }

  // --- Playing ---
  if (input.pausePressed) {
    state.mode = 'paused';
    s.click();
    return state;
  }
  const buttons = layoutButtons(state);
  if (input.pointerPressed && inside(buttons.pause, input.pointerX, input.pointerY)) {
    state.mode = 'paused';
    return state;
  }

  const player = state.player;
  const prevJumpHeld = input._prevJumpHeld === true;
  if (prevJumpHeld && !input.jumpHeld && player.vy < 0) cutJump(player);
  input._prevJumpHeld = input.jumpHeld;

  // Hide takes priority over slide when standing by a haystack.
  if (input.hidePressed) {
    const nearHay = state.obstacles.some(
      (o) => o.kind === 'haystack' && player.x + player.w > o.x - 10 && player.x < o.x + o.w + 10,
    );
    if (nearHay && hideInHay(state)) {
      state.message = 'Hidden! The farmer runs right past…';
      state.messageT = 1.4;
      s.gobble();
    } else if (input.slidePressed) {
      startSlide(player);
    }
  } else if (input.slidePressed) {
    startSlide(player);
  }

  const jumpResult = stepPlayer(player, input, dt);
  if (jumpResult === 'jump') { state.stats.jumps += 1; s.jump(); spawnDust(state, player.x + 20, GROUND_Y, 4, rng); }
  if (jumpResult === 'flap') { state.stats.jumps += 1; s.flap(); spawnFeathers(state, player.x + 10, player.y + 30, 3, rng); }
  const landed = stepPlayerPhysics(player, dt);
  if (landed === 'land') { s.land(); spawnDust(state, player.x + 20, GROUND_Y, 3, rng); }
  stepHide(state, dt);

  // Speed, distance, score.
  state.speed = speedFor(state.distance);
  const distDelta = (state.speed * dt) / 46; // 46 px on screen = 1 m run
  state.distance += distDelta;
  state.score += distDelta * SCORE_PER_M;

  // Stage changes.
  const stageIdx = stageIndexFor(state.distance);
  if (stageIdx !== state._stageIdx) {
    state._stageIdx = stageIdx;
    const stage = stageFor(state.distance);
    state.stageAnnounce = `${stage.name} — ${stageIdx === 2 ? 'mind the oven!' : stageIdx === 3 ? 'the gate is close!' : 'keep running!'}`;
    state.stageAnnounceT = 2.4;
  }

  // The farmer closes in.
  if (stepFarmer(state, dt) === 'caught') {
    const result = takeHit(state, 'farmer');
    if (result === 'dead') {
      return endRun(state, 'Farmer Bram grabbed the turkey by the tail feathers!', false, s);
    }
    state.farmerGap = 240;
    state.message = 'He nearly had you! RUN!';
    state.messageT = 1.6;
    s.farmerYell();
    spawnFeathers(state, player.x + 10, player.y + 20, 8, rng);
  }

  // Spawn ahead.
  state.spawnDebt = (state.spawnDebt || 0) + state.speed * dt;
  if (state.spawnDebt >= (state.nextGap || 400)) {
    state.spawnDebt = 0;
    spawnChunk(state, rng);
    state.nextGap = nextSpawnGap(state, rng);
  }

  // Move the world left; cull what is gone.
  for (const ob of state.obstacles) ob.x -= state.speed * dt;
  for (const p of state.pickups) p.x -= state.speed * dt;
  state.obstacles = state.obstacles.filter((o) => o.x + o.w > -220);
  state.pickups = state.pickups.filter((p) => !p.taken && p.x > -80);

  // Oven steam.
  for (const ob of state.obstacles) {
    if (ob.kind === 'oven' && rng.chance(0.25)) spawnSteam(state, ob.x + ob.w / 2, ob.y - 10, rng);
  }
  if (player.grounded && !player.sliding && rng.chance(0.12)) {
    spawnDust(state, player.x + 8, GROUND_Y, 1, rng);
  }

  // --- Collisions ---
  const pBox = playerHitbox(player);
  for (const ob of state.obstacles) {
    if (ob.kind === 'haystack') continue; // a hiding place, not a wall
    if (ob.x + ob.w < player.x) {
      if (!ob.passed) {
        ob.passed = true;
        if (!ob.nearMissed && !player.hidden) {
          // Cleared it closely without touching: a near-miss.
          const gapPx = Math.min(Math.abs(pBox.y + pBox.h - ob.y), Math.abs(player.y - (ob.y + ob.h)));
          if (gapPx < 46) {
            ob.nearMissed = true;
            nearMiss(state);
            addFloater(state, player.x + 30, player.y - 18, `CLOSE! +${Math.round(NEAR_MISS_SCORE * 1)}`, '#ffd23e');
            s.nearMiss();
          }
        }
      }
      continue;
    }
    if (player.hidden || player.invulnT > 0) continue;
    const box = obstacleHitbox(ob, state.time);
    if (overlaps(pBox, box)) {
      const result = takeHit(state, ob.kind);
      spawnFeathers(state, player.x + 20, player.y + 20, 10, rng);
      spawnStars(state, player.x + 30, player.y, 5, rng);
      if (result === 'dead') {
        const reason = ob.kind === 'oven'
          ? 'The oven was hot — too hot. Thanksgiving dinner is served.'
          : ob.kind === 'knifeSwing' || ob.kind === 'knifeFloor'
            ? 'The carving knife caught a tail feather… and then the turkey.'
            : 'Tripped at full speed — and Bram was right there.';
        return endRun(state, reason, false, s);
      }
      s.hit();
      state.message = ob.kind === 'oven' ? 'HOT! Jump the ovens!' : 'Ouch! Watch the knives!';
      state.messageT = 1.4;
    }
  }

  // Pickups.
  for (const p of state.pickups) {
    if (p.taken) continue;
    if (overlaps(pBox, { x: p.x, y: p.y, w: p.w, h: p.h })) {
      p.taken = true;
      const kind = collectPickup(state, p);
      const gained = kind === 'corn' ? 100 : kind === 'feather' ? 250 : 300;
      addFloater(state, p.x, p.y - 14, `+${gained}`, kind === 'heart' ? '#ff8fa3' : '#ffd23e');
      if (kind === 'corn') s.corn();
      else if (kind === 'feather') s.feather();
      else s.heart();
    }
  }

  stepParticles(state, dt);

  // Escape!
  if (state.distance >= GOAL_DISTANCE_M) {
    spawnFeathers(state, player.x + 20, player.y, 16, rng);
    spawnStars(state, player.x + 30, player.y - 20, 10, rng);
    return endRun(state, '', true, s);
  }
  return state;
}

// Re-export for tests that import from main.js.
export { createGameState, createPlayer };

// --- Browser boot ---
export function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const audio = createAudio();
  const input = createInput();
  attachInput(input, canvas);
  const rng = makeRng((Date.now() % 2147483647) || 1);

  let state = createGameState(1);
  state.best = loadBest();
  state._stageIdx = 0;

  const shot = parseShot(window.location.search);
  if (shot) {
    // Screenshot mode: one deterministic staged frame, no loop, no sound.
    state = stageShot(shot.shot, shot.seed);
    render(ctx, state, 1.23);
    window.__game = { state, version: VERSION, shot: shot.shot };
    document.getElementById('status').textContent = `Gobble & Go screenshot: ${shot.shot}`;
    return { state };
  }

  window.__game = { get state() { return state; }, version: VERSION };
  document.getElementById('status').textContent = 'Gobble & Go: a turkey escape game. Press Space to start.';

  // First gesture unlocks audio (browsers require it).
  const unlock = () => unlockAudio(audio);
  window.addEventListener('pointerdown', unlock, { once: false });
  window.addEventListener('keydown', unlock, { once: false });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.mode === 'playing') state.mode = 'paused';
  });

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.25) dt = 0.25; // tab was in the background: don't spiral
    acc += dt;
    let guard = 0;
    while (acc >= STEP && guard < 5) {
      const next = stepGame(state, input, STEP, audio, rng);
      if (next !== state) state = next;
      endInputFrame(input, STEP);
      acc -= STEP;
      guard += 1;
    }
    if (guard === 5) acc = 0;
    // Mute state flows into the audio object each frame.
    if (audio.ctx) setMuted(audio, state.muted);
    render(ctx, state, state.time);
  }
  requestAnimationFrame(frame);
  return { state };
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
