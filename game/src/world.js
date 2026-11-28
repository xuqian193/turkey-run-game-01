// Gobble & Go — the world: spawning, stages and scenery.
// One clear job: decide what the turkey meets next — fences, hay bales,
// ovens, carving knives, haystacks to hide in, corn and feathers — and keep
// the gaps fair at every speed. Obstacles are plain data; render.js draws them.

import { GROUND_Y, MIN_SPAWN_GAP_S, MAX_SPAWN_GAP_S, stageIndexFor } from './config.js';
import { makeRng } from './random.js';

// Obstacle shapes (x is the left edge in screen space, ground-anchored).
// `h` is height above the ground; `kind` decides how to beat it.
export function makeObstacle(kind, x, rng) {
  const base = { kind, x, passed: false, nearMissed: false, phase: rng ? rng.range(0, Math.PI * 2) : 0 };
  switch (kind) {
    case 'fence': return { ...base, w: 46, h: 72, y: GROUND_Y - 72 };
    case 'haybale': return { ...base, w: 84, h: 88, y: GROUND_Y - 88 };
    case 'oven': return { ...base, w: 96, h: 112, y: GROUND_Y - 112 };
    case 'knifeFloor': return { ...base, w: 92, h: 46, y: GROUND_Y - 46, low: true };
    case 'knifeSwing': return { ...base, w: 30, h: 150, y: GROUND_Y - 190, swing: true };
    case 'haystack': return { ...base, w: 110, h: 96, y: GROUND_Y - 96, hide: true };
    default: return { ...base, w: 50, h: 70, y: GROUND_Y - 70 };
  }
}

export function makePickup(kind, x, y) {
  return { kind, x, y, w: 34, h: 34, taken: false, bob: Math.random() * Math.PI * 2 };
}

// What can appear at each stage. The kitchen leans on ovens and knives;
// the farmyard leans on fences and hay; the forest mixes everything fast.
const STAGE_TABLES = [
  ['fence', 'fence', 'haybale', 'haystack', 'knifeFloor', 'fence', 'haybale'],
  ['fence', 'haybale', 'haybale', 'knifeFloor', 'haystack', 'oven', 'fence'],
  ['oven', 'knifeSwing', 'knifeFloor', 'oven', 'knifeSwing', 'haybale', 'oven'],
  ['knifeSwing', 'oven', 'fence', 'knifeFloor', 'haybale', 'oven', 'knifeSwing'],
];

export function pickObstacleKind(stageIdx, rng) {
  const table = STAGE_TABLES[Math.min(stageIdx, STAGE_TABLES.length - 1)];
  return table[Math.floor(rng.next() * table.length)];
}

// Spawn the next chunk of world ahead of the turkey. Called when the
// travel debt says the last chunk is far enough behind.
export function spawnChunk(state, rng) {
  const stageIdx = stageIndexFor(state.distance);
  const kind = pickObstacleKind(stageIdx, rng);
  const x = 1320;
  const obstacle = makeObstacle(kind, x, rng);
  state.obstacles.push(obstacle);

  // Pickups: a corn arc over jumpable obstacles, a line of corn on the
  // ground otherwise, sometimes a golden feather high up, rarely a heart.
  if (kind === 'fence' || kind === 'haybale' || kind === 'oven') {
    const cx = x + obstacle.w / 2 - 17;
    state.pickups.push(makePickup('corn', cx - 46, GROUND_Y - 190));
    state.pickups.push(makePickup('corn', cx, GROUND_Y - 225));
    state.pickups.push(makePickup('corn', cx + 46, GROUND_Y - 190));
  } else if (kind === 'knifeFloor') {
    state.pickups.push(makePickup('corn', x + 10, GROUND_Y - 150));
    state.pickups.push(makePickup('corn', x + 50, GROUND_Y - 150));
  } else if (kind === 'haystack') {
    state.pickups.push(makePickup('corn', x + 38, GROUND_Y - 150));
  }
  if (rng.chance(0.16)) {
    state.pickups.push(makePickup('feather', x + rng.range(60, 220), GROUND_Y - rng.range(200, 280)));
  }
  if (rng.chance(0.045) && state.lives < 3) {
    state.pickups.push(makePickup('heart', x + rng.range(40, 160), GROUND_Y - 130));
  }
  // A second obstacle close behind, but only when the pair stays fair:
  // never two tall jumps back to back, and never before the first is cleared.
  if (rng.chance(0.3) && stageIdx >= 1) {
    const second = kind === 'oven' || kind === 'knifeSwing'
      ? 'fence'
      : pickObstacleKind(stageIdx, rng);
    const gap = 230 + rng.range(0, 120);
    state.obstacles.push(makeObstacle(second, x + obstacle.w + gap, rng));
  }
  return obstacle;
}

// Distance (px of travel) until the next chunk spawns.
export function nextSpawnGap(state, rng) {
  const seconds = MIN_SPAWN_GAP_S + rng.next() * (MAX_SPAWN_GAP_S - MIN_SPAWN_GAP_S);
  return seconds * state.speed;
}

// --- Particles: feathers, dust, steam, stars. Cosmetic only. ---
export function spawnFeathers(state, x, y, n, rng) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      kind: 'feather', x, y,
      vx: -rng.range(40, 160), vy: -rng.range(40, 200),
      life: rng.range(0.6, 1.2), maxLife: 1.2, size: rng.range(5, 10), rot: rng.range(0, 6.28), vr: rng.range(-4, 4),
    });
  }
}

export function spawnDust(state, x, y, n, rng) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      kind: 'dust', x: x + rng.range(-8, 8), y,
      vx: -rng.range(20, 70), vy: -rng.range(10, 60),
      life: rng.range(0.3, 0.6), maxLife: 0.6, size: rng.range(3, 7), rot: 0, vr: 0,
    });
  }
}

export function spawnSteam(state, x, y, rng) {
  state.particles.push({
    kind: 'steam', x: x + rng.range(-14, 14), y,
    vx: rng.range(-8, 8), vy: -rng.range(40, 80),
    life: rng.range(0.7, 1.1), maxLife: 1.1, size: rng.range(8, 14), rot: 0, vr: 0,
  });
}

export function spawnStars(state, x, y, n, rng) {
  for (let i = 0; i < n; i++) {
    state.particles.push({
      kind: 'star', x: x + rng.range(-24, 24), y: y + rng.range(-24, 10),
      vx: rng.range(-30, 30), vy: -rng.range(60, 140),
      life: rng.range(0.4, 0.8), maxLife: 0.8, size: rng.range(4, 8), rot: rng.range(0, 6.28), vr: rng.range(-6, 6),
    });
  }
}

export function stepParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += (p.kind === 'feather' ? 60 : 30) * dt;
    p.rot += p.vr * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  for (const f of state.floaters) { f.y -= 34 * dt; f.life -= dt; }
  state.floaters = state.floaters.filter((f) => f.life > 0);
}

export function addFloater(state, x, y, text, color = '#ffffff') {
  state.floaters.push({ x, y, text, color, life: 1.1 });
}

// --- Scenery: parallax props placed by distance, drawn by render.js ---
// A prop is {kind, at (distance in m), offset}: the renderer converts the
// distance into screen x with its parallax factor.
export function sceneryFor(distanceM, seed) {
  const rng = makeRng((seed ^ 0x9e3779b9) >>> 0);
  const props = [];
  const start = Math.max(0, Math.floor(distanceM) - 40);
  for (let d = start; d < distanceM + 60; d += 7) {
    const r = rng.next();
    if (d % 21 === 0) props.push({ kind: 'barn', at: d, offset: r * 80 });
    else if (r < 0.22) props.push({ kind: 'tree', at: d, offset: r * 120 });
    else if (r < 0.34) props.push({ kind: 'sunflower', at: d, offset: r * 60 });
    else if (r < 0.4) props.push({ kind: 'fencePost', at: d, offset: 0 });
  }
  return props;
}
