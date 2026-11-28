// Gobble & Go — physics and collisions (pure logic, no DOM).
// One clear job: the turkey's movement, the farmer chase, and every
// collision rule. This file imports only config.js, so Node can unit-test
// it directly (see tests/game.test.mjs).

import {
  GROUND_Y, GRAVITY, FALL_GRAVITY_MULT, JUMP_VELOCITY, FLAP_VELOCITY,
  MAX_FALL, COYOTE_TIME, JUMP_BUFFER, JUMP_CUT, SLIDE_TIME,
  PLAYER_W, PLAYER_H, FARMER_MAX_GAP,
  FARMER_LUNGE, FARMER_LUNGE_GAP, farmerDriftFor, FARMER_CORN_PUSH,
  FARMER_HIT_PULL, FARMER_NEAR_MISS_PUSH, FARMER_HIDE_PUSH,
  CORN_SCORE, FEATHER_SCORE, HEART_SCORE, NEAR_MISS_SCORE, MAX_LIVES,
} from './config.js';

export function createPlayer() {
  return {
    x: 260, y: GROUND_Y - PLAYER_H, w: PLAYER_W, h: PLAYER_H,
    vy: 0, grounded: true, jumps: 0, coyote: 0, slideT: 0, sliding: false,
    hideT: 0, hidden: false, hideCooldown: 0, invulnT: 0, runPhase: 0,
    wasGrounded: true,
  };
}

export function createGameState(seed = 1) {
  return {
    mode: 'title', // title | playing | paused | caught | escaped
    time: 0, distance: 0, score: 0, combo: 0, bestCombo: 0,
    lives: 3, best: 0, speed: 340, farmerGap: 280,
    player: createPlayer(),
    obstacles: [], pickups: [], particles: [], floaters: [],
    spawnDebt: 0, shake: 0, flash: 0, flashColor: '#ffffff',
    message: '', messageT: 0, stageAnnounce: '', stageAnnounceT: 0,
    muted: false, seed, rngState: seed >>> 0,
    stats: { jumps: 0, hits: 0, corn: 0, feathers: 0, nearMisses: 0, hides: 0 },
    endReason: '', endStats: null, newBest: false,
  };
}

// A forgiving hitbox: inset from the drawn sprite so near-misses feel fair.
export function hitbox(entity, insetX = 8, insetTop = 6, insetBottom = 2) {
  return {
    x: entity.x + insetX,
    y: entity.y + insetTop,
    w: entity.w - insetX * 2,
    h: entity.h - insetTop - insetBottom,
  };
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function playerHitbox(player) {
  if (player.sliding) {
    return { x: player.x + 6, y: player.y + player.h - 30, w: player.w - 8, h: 28 };
  }
  return hitbox(player, 10, 8, 2);
}

// One fixed step of the turkey: gravity, coyote time, jump buffer,
// variable jump height, the wing-flap double jump, and sliding.
export function stepPlayer(player, input, dt) {
  player.coyote = player.grounded ? COYOTE_TIME : Math.max(0, player.coyote - dt);
  if (player.invulnT > 0) player.invulnT -= dt;
  if (player.hideCooldown > 0) player.hideCooldown -= dt;

  // Jump: buffered press + coyote, or the flap while airborne.
  if (input.jumpBuffer > 0) {
    if (player.coyote > 0) {
      player.vy = -JUMP_VELOCITY;
      player.grounded = false;
      player.jumps = 1;
      player.coyote = 0;
      input.jumpBuffer = 0;
      return 'jump';
    }
    if (!player.grounded && player.jumps < 2) {
      // Wing flap: a save-hop, not a second full jump. It only ever lifts
      // the turkey (vy = min(vy, -FLAP_VELOCITY)) — flapping while still
      // rising fast leaves vy alone, so an early flap wastes the flap
      // instead of cutting the jump short and dropping the turkey onto
      // the obstacle it was clearing.
      player.vy = Math.min(player.vy, -FLAP_VELOCITY);
      player.jumps = 2;
      input.jumpBuffer = 0;
      return 'flap';
    }
  }
  // Variable jump height is handled on release (cutJump, called from main.js).
  return null;
}

// Called once when the jump key is released while rising.
export function cutJump(player) {
  if (player.vy < -200) player.vy *= JUMP_CUT;
}

export function stepPlayerPhysics(player, dt) {
  const gravity = player.vy > 0 ? GRAVITY * FALL_GRAVITY_MULT : GRAVITY;
  player.vy = Math.min(MAX_FALL, player.vy + gravity * dt);
  player.y += player.vy * dt;
  player.wasGrounded = player.grounded;
  if (player.y >= GROUND_Y - player.h) {
    player.y = GROUND_Y - player.h;
    player.vy = 0;
    player.grounded = true;
    player.jumps = 0;
  } else {
    player.grounded = false;
  }
  if (player.slideT > 0) {
    player.slideT -= dt;
    player.sliding = player.slideT > 0;
  } else {
    player.sliding = false;
  }
  if (player.grounded) player.runPhase += dt * 11;
  return player.grounded && !player.wasGrounded ? 'land' : null;
}

export function startSlide(player) {
  if (player.grounded && !player.sliding) {
    player.slideT = SLIDE_TIME;
    player.sliding = true;
    return true;
  }
  return false;
}

// The farmer chase: he drifts closer on his own — faster the further the
// run has gone — and lunges when he is close; pickups and near-misses
// push him back; a stumble yanks him forward. Returns 'caught' when he
// grabs the turkey.
export function stepFarmer(state, dt) {
  const drift = farmerDriftFor(state.distance) + (state.farmerGap < FARMER_LUNGE_GAP ? FARMER_LUNGE : 0);
  state.farmerGap -= drift * dt;
  if (state.farmerGap > FARMER_MAX_GAP) state.farmerGap = FARMER_MAX_GAP;
  if (state.farmerGap <= 0) {
    state.farmerGap = 0;
    return 'caught';
  }
  return null;
}

export function pushFarmerBack(state, amount) {
  state.farmerGap = Math.min(FARMER_MAX_GAP, state.farmerGap + amount);
}

// Score with a combo multiplier: near-misses build the combo, a hit resets it.
export function comboMultiplier(state) {
  return 1 + Math.min(state.combo, 10) * 0.1;
}

export function addScore(state, base) {
  const gained = Math.round(base * comboMultiplier(state));
  state.score += gained;
  return gained;
}

export function collectPickup(state, pickup) {
  const p = state.player;
  if (pickup.kind === 'corn') {
    state.stats.corn += 1;
    pushFarmerBack(state, FARMER_CORN_PUSH);
    addScore(state, CORN_SCORE);
    return 'corn';
  }
  if (pickup.kind === 'feather') {
    state.stats.feathers += 1;
    pushFarmerBack(state, FARMER_NEAR_MISS_PUSH);
    addScore(state, FEATHER_SCORE);
    return 'feather';
  }
  if (pickup.kind === 'heart') {
    if (state.lives < MAX_LIVES) state.lives += 1;
    addScore(state, HEART_SCORE);
    return 'heart';
  }
  return null;
}

// A stumble: lose a life, the farmer lunges in, combo resets, brief mercy.
export function takeHit(state, cause) {
  if (state.player.invulnT > 0 || state.player.hidden) return null;
  state.lives -= 1;
  state.stats.hits += 1;
  state.combo = 0;
  state.player.invulnT = 1.6;
  state.farmerGap = Math.max(40, state.farmerGap - FARMER_HIT_PULL);
  state.shake = 0.45;
  state.flash = 0.25;
  state.flashColor = '#ff3b30';
  if (state.lives <= 0) return 'dead';
  return 'hit';
}

export function nearMiss(state) {
  state.stats.nearMisses += 1;
  state.combo += 1;
  state.bestCombo = Math.max(state.bestCombo, state.combo);
  pushFarmerBack(state, FARMER_NEAR_MISS_PUSH);
  addScore(state, NEAR_MISS_SCORE);
}

export function hideInHay(state) {
  const p = state.player;
  if (!p.grounded || p.hideCooldown > 0 || p.hidden) return false;
  p.hidden = true;
  p.hideT = 1.4;
  p.hideCooldown = 4;
  state.stats.hides += 1;
  pushFarmerBack(state, FARMER_HIDE_PUSH);
  return true;
}

export function stepHide(state, dt) {
  const p = state.player;
  if (!p.hidden) return;
  p.hideT -= dt;
  if (p.hideT <= 0) { p.hidden = false; p.hideT = 0; }
}
