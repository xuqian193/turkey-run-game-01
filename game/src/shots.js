// Gobble & Go — deterministic screenshot staging.
// One clear job: build the exact game state each screenshot shows, from a
// seed, with no user input. `?shot=start|play|end|win&seed=N` renders one
// staged frame of the real game (same update + render code as play).
// This is how the entry's screenshots are taken: real renders of the game.

import { GROUND_Y, GOAL_DISTANCE_M } from './config.js';
import { createGameState, createPlayer } from './physics.js';
import { makeObstacle, makePickup } from './world.js';
import { makeRng } from './random.js';

export function stageShot(shot, seed = 1) {
  const rng = makeRng(seed * 7919 + 13);
  const state = createGameState(seed);
  state.best = 12450;
  state.muted = true; // screenshots never need sound

  if (shot === 'start') {
    state.mode = 'title';
    state.distance = 0;
    state.score = 0;
    return state;
  }

  if (shot === 'play') {
    // Mid-run in the kitchen: turkey mid-jump over a glowing oven, a
    // swinging cleaver ahead, corn arc, farmer close behind, HUD busy.
    // Staging (re-composed 2026-11-28): distance 1141 puts the scenery
    // barn off-screen (offset 486 -> barn at -286 / 2314) and the trees
    // clear of the turkey; the oven sits UNDER the turkey (240-336, turkey
    // 260-322) so the jump reads; the cleaver is frozen mid-swing
    // (phase 4.83 -> ~49 deg, blade diagonal, not a sliver); the haystack
    // is fully on-screen (1120-1230, its HIDE! label at x 1175).
    state.mode = 'playing';
    state.distance = 1141;
    state.score = 12840;
    state.combo = 4;
    state.bestCombo = 4;
    state.lives = 2;
    state.speed = 500;
    state.farmerGap = 92; // close! the threat meter is red
    state.stats.corn = 23;
    state.stats.nearMisses = 5;
    const p = state.player;
    p.x = 260; p.y = GROUND_Y - 66 - 150; p.vy = -380; p.grounded = false; p.jumps = 1;
    p.runPhase = 2.2;
    state.obstacles = [
      makeObstacle('oven', 240, rng),
      makeObstacle('knifeSwing', 760, rng),
      makeObstacle('fence', 950, rng),
      makeObstacle('haystack', 1120, rng),
    ];
    state.obstacles[1].phase = 4.83;
    state.pickups = [
      makePickup('corn', 265, GROUND_Y - 190),
      makePickup('corn', 305, GROUND_Y - 225),
      makePickup('corn', 345, GROUND_Y - 190),
      makePickup('feather', 860, GROUND_Y - 260),
      makePickup('corn', 1000, GROUND_Y - 150),
    ];
    state.message = '';
    state.stageAnnounce = 'THE KITCHEN — mind the oven!';
    state.stageAnnounceT = 1;
    return state;
  }

  if (shot === 'end') {
    // Caught: the end screen with a full stat table.
    state.mode = 'caught';
    state.distance = 1342;
    state.score = 14820;
    state.lives = 0;
    state.best = 14820;
    state.newBest = true;
    state.endReason = 'The oven was hot, the knife was sharp — and Bram was faster.';
    state.endStats = { score: 14820, distance: 1342, corn: 31, bestCombo: 6 };
    return state;
  }

  if (shot === 'win') {
    // Escaped: through the forest gate, confetti feathers in the air.
    state.mode = 'escaped';
    state.distance = GOAL_DISTANCE_M;
    state.score = 21480;
    state.lives = 2;
    state.best = 21480;
    state.newBest = true;
    state.endStats = { score: 21480, distance: GOAL_DISTANCE_M, corn: 41, bestCombo: 9 };
    for (let i = 0; i < 26; i++) {
      state.particles.push({
        kind: i % 3 === 0 ? 'star' : 'feather',
        x: rng.range(80, 1200), y: rng.range(80, 420),
        vx: rng.range(-30, 30), vy: rng.range(-20, 40),
        life: 1.5, maxLife: 1.5, size: rng.range(5, 10), rot: rng.range(0, 6), vr: rng.range(-3, 3),
      });
    }
    return state;
  }

  // Unknown shot name: fall back to the title screen.
  state.mode = 'title';
  return state;
}

export function parseShot(query) {
  const params = new URLSearchParams(query);
  const shot = params.get('shot');
  if (!shot) return null;
  const seed = Number(params.get('seed') || '1') || 1;
  return { shot, seed };
}
