// Gobble & Go — rendering: all the art, drawn with Canvas 2D.
// One clear job: turn a game state into a picture. Every character, prop
// and screen is drawn from code (no image files, nothing fetched), in one
// original autumn style: warm sky, farmyard, kitchen and forest stages.

import { VIEW_W, VIEW_H, GROUND_Y, PLAYER_X, GOAL_DISTANCE_M, PALETTE, stageFor } from './config.js';

export function layoutButtons(state) {
  // Fixed button rects, shared by the renderer and the click handling in main.js.
  return {
    start: { x: VIEW_W / 2 - 170, y: 512, w: 340, h: 72 },
    restart: { x: VIEW_W / 2 - 170, y: 540, w: 340, h: 68 },
    mute: { x: VIEW_W - 64, y: 16, w: 48, h: 48 },
    pause: { x: VIEW_W - 122, y: 16, w: 48, h: 48 },
  };
}

export function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function circle(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 800, font = 'system-ui, sans-serif') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function shadowedText(ctx, str, x, y, size, color, align = 'center', weight = 900) {
  ctx.save();
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 8);
  ctx.strokeStyle = 'rgba(60,25,5,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// --- Background: sky, sun, clouds, hills, stage scenery, ground ---
// `opts.noBarn`: the title screen skips the barn — at distance 0 it lands
// at x≈200, sliced in half by the HOW TO ESCAPE panel.
export function drawBackground(ctx, state, t, opts = {}) {
  const stage = stageFor(state.distance);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, stage.sky[0]);
  g.addColorStop(0.62, stage.sky[1]);
  g.addColorStop(1, '#f7e8c8');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Sun with a sleepy face (original mascot touch).
  const sunX = 1150, sunY = 170;
  ctx.fillStyle = '#fff3b0';
  circle(ctx, sunX, sunY, 52);
  ctx.fillStyle = '#ffd23e';
  circle(ctx, sunX, sunY, 44);
  ctx.fillStyle = '#7a4a22';
  circle(ctx, sunX - 14, sunY - 6, 3.5);
  circle(ctx, sunX + 14, sunY - 6, 3.5);
  ctx.strokeStyle = '#7a4a22';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(sunX, sunY + 8, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();

  // Drifting clouds.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const cloudBase = (state.distance * 12) % 1400;
  for (let i = 0; i < 4; i++) {
    const cx = ((i * 360 - cloudBase) % 1400 + 1400) % 1400 - 60;
    const cy = 70 + i * 46;
    circle(ctx, cx, cy, 26); circle(ctx, cx + 28, cy + 4, 20); circle(ctx, cx + 56, cy, 24);
  }

  // Rolling hills (two parallax layers).
  ctx.fillStyle = stage.hill;
  ctx.beginPath();
  ctx.moveTo(0, 470);
  for (let x = 0; x <= VIEW_W; x += 40) {
    ctx.lineTo(x, 470 - Math.sin((x + state.distance * 30) * 0.004) * 26 - 18);
  }
  ctx.lineTo(VIEW_W, VIEW_H); ctx.lineTo(0, VIEW_H); ctx.closePath(); ctx.fill();

  ctx.fillStyle = '#5d7f3a';
  ctx.beginPath();
  ctx.moveTo(0, 520);
  for (let x = 0; x <= VIEW_W; x += 40) {
    ctx.lineTo(x, 520 - Math.sin((x + state.distance * 55) * 0.005) * 18 - 10);
  }
  ctx.lineTo(VIEW_W, VIEW_H); ctx.lineTo(0, VIEW_H); ctx.closePath(); ctx.fill();

  drawScenery(ctx, state, t, opts.noBarn);
  drawGround(ctx, state, stage);
}

function drawScenery(ctx, state, t, noBarn = false) {
  // Barn, trees and sunflowers scroll by with the distance.
  const span = 2600; // px of screen travel per scenery repeat
  const offset = (state.distance * 46) % span;
  for (let i = -1; i < 2; i++) {
    const baseX = i * span - offset + 200;
    if (!noBarn) drawBarn(ctx, baseX, GROUND_Y);
    drawTree(ctx, baseX + 420, GROUND_Y, 1);
    drawTree(ctx, baseX + 900, GROUND_Y, 0.8);
    drawSunflowers(ctx, baseX + 620, GROUND_Y);
    if (state.distance >= 1500) drawGate(ctx, baseX + 1150, GROUND_Y);
  }
  // (No extra backdrop in the kitchen stage: the ovens, knives and the
  // stage announcement already say "kitchen", and a window there would
  // collide with the HUD's stage name and farmer meter.)
}

function drawBarn(ctx, x, groundY) {
  if (x < -260 || x > VIEW_W + 100) return;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#b3402e';
  ctx.fillRect(0, -150, 190, 150);
  ctx.fillStyle = '#8f2f20';
  ctx.beginPath();
  ctx.moveTo(-12, -150); ctx.lineTo(95, -215); ctx.lineTo(202, -150); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f7e8c8';
  ctx.fillRect(72, -96, 46, 96);
  ctx.strokeStyle = '#8f2f20'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(72, -96); ctx.lineTo(118, 0); ctx.moveTo(118, -96); ctx.lineTo(72, 0); ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(22, -130, 30, 26); ctx.fillRect(138, -130, 30, 26);
  ctx.restore();
}

function drawTree(ctx, x, groundY, s) {
  if (x < -120 || x > VIEW_W + 120) return;
  ctx.save();
  ctx.translate(x, groundY); ctx.scale(s, s);
  ctx.fillStyle = '#6b421e';
  ctx.fillRect(-8, -90, 16, 90);
  ctx.fillStyle = '#4e8a44';
  circle(ctx, 0, -120, 42); circle(ctx, -30, -92, 30); circle(ctx, 30, -92, 30);
  ctx.fillStyle = '#d98e32';
  circle(ctx, -18, -128, 6); circle(ctx, 14, -140, 6); circle(ctx, 26, -108, 5);
  ctx.restore();
}

function drawSunflowers(ctx, x, groundY) {
  if (x < -80 || x > VIEW_W + 80) return;
  for (let i = 0; i < 3; i++) {
    const sx = x + i * 26;
    ctx.strokeStyle = '#4e8a44'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(sx, groundY); ctx.lineTo(sx, groundY - 52); ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    for (let p = 0; p < 8; p++) {
      const a = (p / 8) * Math.PI * 2;
      circle(ctx, sx + Math.cos(a) * 11, groundY - 58 + Math.sin(a) * 11, 5);
    }
    ctx.fillStyle = '#6b421e'; circle(ctx, sx, groundY - 58, 8);
  }
}

function drawGate(ctx, x, groundY) {
  if (x < -160 || x > VIEW_W + 160) return;
  ctx.save();
  ctx.translate(x, groundY);
  ctx.fillStyle = '#6b421e';
  ctx.fillRect(-8, -190, 16, 190); ctx.fillRect(118, -190, 16, 190);
  ctx.fillRect(-8, -190, 142, 18);
  ctx.fillStyle = '#fff3b0';
  rr(ctx, 6, -178, 114, 40, 8); ctx.fill();
  text(ctx, 'FREEDOM', 63, -157, 17, '#2e7d32', 'center');
  ctx.restore();
}

function drawGround(ctx, state, stage) {
  ctx.fillStyle = stage.ground;
  ctx.fillRect(0, GROUND_Y, VIEW_W, VIEW_H - GROUND_Y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(0, GROUND_Y, VIEW_W, 6);
  // Scrolling dirt speckles and grass tufts.
  const off = (state.distance * 46) % 90;
  ctx.fillStyle = 'rgba(60,35,10,0.35)';
  for (let x = -off; x < VIEW_W; x += 90) {
    circle(ctx, x + 20, GROUND_Y + 34, 4);
    circle(ctx, x + 62, GROUND_Y + 78, 5);
  }
  ctx.strokeStyle = '#4e8a44'; ctx.lineWidth = 3;
  for (let x = -off; x < VIEW_W; x += 130) {
    ctx.beginPath();
    ctx.moveTo(x, GROUND_Y); ctx.lineTo(x - 5, GROUND_Y - 12);
    ctx.moveTo(x + 8, GROUND_Y); ctx.lineTo(x + 12, GROUND_Y - 13);
    ctx.stroke();
  }
  // (Distance is shown on the HUD progress bar, not on the ground.)
}

// --- The turkey (original character: "Pip") ---
// Brown body, fanned tail, red wattle, flapping wings; legs run, flap in
// the air, tuck into a slide, and vanish when he hides in a haystack.
export function drawTurkey(ctx, player, state, t) {
  if (player.hidden) return; // hiding: only his eyes show (drawn on the haystack)
  const blink = player.invulnT > 0 && Math.floor(t * 14) % 2 === 0;
  if (blink) ctx.globalAlpha = 0.35;
  const x = player.x;
  const y = player.y;
  const w = player.w;
  const h = player.h;
  const cx = x + w / 2;
  const cy = y + h / 2;
  const running = player.grounded && !player.sliding;
  const legSwing = running ? Math.sin(player.runPhase) * 12 : 0;
  const bob = running ? Math.abs(Math.sin(player.runPhase)) * -3 : 0;
  const airborne = !player.grounded;
  const flap = airborne ? Math.sin(t * 26) * 0.9 : Math.sin(player.runPhase) * 0.25;

  ctx.save();
  ctx.translate(cx, cy + bob);

  if (player.sliding) {
    // Slide: body low and horizontal, tail up behind, feet first.
    ctx.fillStyle = PALETTE.turkeyBody;
    ctx.beginPath(); ctx.ellipse(-2, 12, 34, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.tailA;
    ctx.beginPath(); ctx.ellipse(-34, -2, 14, 9, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.turkeyHead;
    circle(ctx, 30, 2, 13);
    ctx.fillStyle = '#20160c';
    circle(ctx, 34, -1, 2.5);
    ctx.fillStyle = PALETTE.beak;
    ctx.beginPath(); ctx.moveTo(40, 0); ctx.lineTo(54, 4); ctx.lineTo(40, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.wattle;
    circle(ctx, 36, 10, 4);
    ctx.strokeStyle = PALETTE.turkeyDark; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(14, 22); ctx.lineTo(26, 26); ctx.moveTo(2, 24); ctx.lineTo(12, 28); ctx.stroke();
    ctx.restore();
    if (blink) ctx.globalAlpha = 1;
    return;
  }

  // Tail fan (behind the body).
  const tailColors = [PALETTE.tailA, PALETTE.tailB, PALETTE.tailC, PALETTE.tailB, PALETTE.tailA];
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45 + (airborne ? -0.15 : 0);
    const tx = -20 + Math.cos(a + Math.PI) * 26;
    const ty = -6 + Math.sin(a + Math.PI) * 26;
    ctx.fillStyle = tailColors[i];
    ctx.beginPath(); ctx.ellipse(tx, ty, 9, 20, a, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.beginPath(); ctx.ellipse(tx, ty - 6, 4, 8, a, 0, Math.PI * 2); ctx.fill();
  }

  // Legs.
  ctx.strokeStyle = '#f2a007'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  const footY = h / 2 - bob;
  ctx.beginPath();
  ctx.moveTo(-6, 14); ctx.lineTo(-6 + legSwing, footY);
  ctx.moveTo(8, 14); ctx.lineTo(8 - legSwing, footY);
  ctx.stroke();
  ctx.fillStyle = '#f2a007';
  circle(ctx, -6 + legSwing, footY, 4);
  circle(ctx, 8 - legSwing, footY, 4);

  // Body.
  ctx.fillStyle = PALETTE.turkeyBody;
  ctx.beginPath(); ctx.ellipse(0, 2, 26, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.turkeyLight;
  ctx.beginPath(); ctx.ellipse(4, 10, 18, 13, 0, 0, Math.PI * 2); ctx.fill();

  // Wing (flaps in the air, tucks while running).
  ctx.save();
  ctx.translate(-4, -2);
  ctx.rotate(-0.5 - flap * 0.7);
  ctx.fillStyle = PALETTE.turkeyDark;
  ctx.beginPath(); ctx.ellipse(-8, 0, 16, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  // Head, beak, wattle, eye.
  ctx.fillStyle = PALETTE.turkeyHead;
  circle(ctx, 22, -24, 14);
  ctx.fillStyle = PALETTE.beak;
  ctx.beginPath(); ctx.moveTo(32, -27); ctx.lineTo(48, -22); ctx.lineTo(32, -18); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.wattle;
  ctx.beginPath(); ctx.ellipse(34, -14, 4, 8, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#20160c';
  circle(ctx, 26, -28, 3);
  ctx.fillStyle = '#ffffff';
  circle(ctx, 27, -29, 1.2);
  // Little head feather tuft.
  ctx.strokeStyle = PALETTE.turkeyDark; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(20, -37); ctx.lineTo(18, -45); ctx.moveTo(24, -37); ctx.lineTo(26, -46); ctx.stroke();

  ctx.restore();
  if (blink) ctx.globalAlpha = 1;
}

// --- The farmer ("Farmer Bram") ---
// Straw hat, red face, blue overalls, arms reaching for the turkey.
// He is drawn at player.x - farmerGap, so the closer he is, the scarier.
// `opts.x` places him explicitly (end screens); `opts.noBubble` hides the
// taunt (the escaped farmer has nothing left to shout).
export function drawFarmer(ctx, state, t, opts = {}) {
  const gap = state.farmerGap;
  const fx = opts.x !== undefined ? opts.x : PLAYER_X - gap - 30;
  if (fx < -150) return;
  const groundY = GROUND_Y;
  const run = Math.sin(t * 13) * 10;
  const close = gap < 120;
  const s = close ? 1.08 : 1;
  ctx.save();
  ctx.translate(fx, groundY);
  ctx.scale(s, s);
  // Legs (running).
  ctx.strokeStyle = PALETTE.farmerOveralls; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -58); ctx.lineTo(-6 + run, 0);
  ctx.moveTo(10, -58); ctx.lineTo(10 - run, 0);
  ctx.stroke();
  ctx.fillStyle = '#4a2f1d';
  circle(ctx, -6 + run, -2, 7); circle(ctx, 10 - run, -2, 7);
  // Body: overalls + checked shirt.
  ctx.fillStyle = PALETTE.farmerShirt;
  rr(ctx, -24, -118, 52, 62, 12); ctx.fill();
  ctx.fillStyle = PALETTE.farmerOveralls;
  ctx.fillRect(-20, -86, 44, 32);
  ctx.fillStyle = '#d9b36c';
  ctx.fillRect(-20, -86, 44, 6);
  // Arms reaching forward (toward the turkey).
  ctx.strokeStyle = PALETTE.farmerShirt; ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(18, -104); ctx.lineTo(44 + Math.sin(t * 13) * 4, -92);
  ctx.moveTo(16, -92); ctx.lineTo(42, -76);
  ctx.stroke();
  ctx.fillStyle = PALETTE.farmerSkin;
  circle(ctx, 46 + Math.sin(t * 13) * 4, -92, 7);
  circle(ctx, 44, -75, 7);
  // Head: red angry face, beard, straw hat.
  ctx.fillStyle = PALETTE.farmerSkin;
  circle(ctx, 2, -138, 20);
  ctx.fillStyle = '#e8e0c8';
  ctx.beginPath(); ctx.ellipse(2, -124, 15, 9, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#20160c';
  ctx.beginPath(); ctx.moveTo(-12, -146); ctx.lineTo(-2, -141); ctx.lineTo(-12, -138); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(16, -146); ctx.lineTo(6, -141); ctx.lineTo(16, -138); ctx.closePath(); ctx.fill();
  circle(ctx, -6, -138, 2.5); circle(ctx, 10, -138, 2.5);
  ctx.strokeStyle = '#7a2e1d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(2, -128, 7, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  // Straw hat.
  ctx.fillStyle = PALETTE.farmerHat;
  ctx.beginPath(); ctx.ellipse(2, -152, 30, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(2, -156, 17, 12, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#a34d2d';
  ctx.fillRect(-15, -158, 34, 5);
  if (close && !opts.noBubble) {
    // "HE'S RIGHT BEHIND YOU!" warning bubble.
    ctx.fillStyle = '#ffffff';
    rr(ctx, 6, -218, 150, 34, 10); ctx.fill();
    ctx.fillStyle = '#d9382b';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('HEY! GET BACK!', 81, -200);
  }
  ctx.restore();
}

// --- Obstacles ---
// The hitbox used by the game (fair: slightly smaller than the drawing).
export function obstacleHitbox(ob, t) {
  if (ob.kind === 'knifeSwing') {
    const angle = Math.sin(t * 2.2 + ob.phase) * 0.9;
    const cx = ob.x + 15 + Math.sin(angle) * 95;
    const cy = (GROUND_Y - 190) + Math.cos(angle) * 95;
    return { x: cx - 17, y: cy - 42, w: 34, h: 84, angle };
  }
  const inset = ob.kind === 'oven' ? 10 : 6;
  return { x: ob.x + inset, y: ob.y + 4, w: ob.w - inset * 2, h: ob.h - 4 };
}

export function drawObstacle(ctx, ob, state, t) {
  if (ob.x > VIEW_W + 160 || ob.x + ob.w < -160) return;
  switch (ob.kind) {
    case 'fence': drawFence(ctx, ob); break;
    case 'haybale': drawHaybale(ctx, ob); break;
    case 'oven': drawOven(ctx, ob, t); break;
    case 'knifeFloor': drawKnifeFloor(ctx, ob, t); break;
    case 'knifeSwing': drawKnifeSwing(ctx, ob, t); break;
    case 'haystack': drawHaystack(ctx, ob, state); break;
    default: break;
  }
}

function drawFence(ctx, ob) {
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(ob.x, ob.y, 8, ob.h);
  ctx.fillRect(ob.x + ob.w - 8, ob.y, 8, ob.h);
  ctx.fillStyle = '#a06a30';
  ctx.fillRect(ob.x - 4, ob.y + 12, ob.w + 8, 10);
  ctx.fillRect(ob.x - 4, ob.y + 38, ob.w + 8, 10);
  ctx.fillStyle = '#d9382b';
  ctx.beginPath();
  ctx.moveTo(ob.x + ob.w / 2 - 12, ob.y + 6); ctx.lineTo(ob.x + ob.w / 2 + 12, ob.y + 6);
  ctx.lineTo(ob.x + ob.w / 2, ob.y - 12); ctx.closePath(); ctx.fill();
  text(ctx, '!', ob.x + ob.w / 2, ob.y - 2, 13, '#ffffff', 'center');
}

function drawHaybale(ctx, ob) {
  ctx.fillStyle = '#d9a441';
  rr(ctx, ob.x, ob.y, ob.w, ob.h, 16); ctx.fill();
  ctx.strokeStyle = '#b9832a'; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(ob.x + ob.w / 2, ob.y + ob.h / 2, 26, 0, Math.PI * 2);
  ctx.arc(ob.x + ob.w / 2, ob.y + ob.h / 2, 14, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(185,131,42,0.7)'; ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(ob.x + 8 + i * 16, ob.y + 6);
    ctx.lineTo(ob.x + 4 + i * 16, ob.y + ob.h - 6);
    ctx.stroke();
  }
}

function drawOven(ctx, ob, t) {
  const flicker = 0.75 + Math.sin(t * 9 + ob.x) * 0.25;
  ctx.fillStyle = '#3c4048';
  rr(ctx, ob.x - 6, ob.y - 14, ob.w + 12, 20, 8); ctx.fill(); // chimney cap
  ctx.fillStyle = PALETTE.ovenBody;
  rr(ctx, ob.x, ob.y, ob.w, ob.h, 10); ctx.fill();
  ctx.fillStyle = '#2c2f36';
  rr(ctx, ob.x + 10, ob.y + 10, ob.w - 20, 14, 6); ctx.fill();
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = '#d9b36c';
    circle(ctx, ob.x + 22 + i * 20, ob.y + 17, 4);
  }
  // Glowing door window: the heat that makes it dangerous.
  const glow = ctx.createRadialGradient(
    ob.x + ob.w / 2, ob.y + 62, 4,
    ob.x + ob.w / 2, ob.y + 62, 46,
  );
  glow.addColorStop(0, `rgba(255,190,80,${0.95 * flicker})`);
  glow.addColorStop(0.5, `rgba(255,122,26,${0.85 * flicker})`);
  glow.addColorStop(1, 'rgba(180,40,10,0.9)');
  ctx.fillStyle = glow;
  rr(ctx, ob.x + 16, ob.y + 36, ob.w - 32, 56, 8); ctx.fill();
  ctx.strokeStyle = '#1c1e24'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(ob.x + ob.w / 2, ob.y + 36); ctx.lineTo(ob.x + ob.w / 2, ob.y + 92); ctx.stroke();
  ctx.fillStyle = '#ff5a1a';
  text(ctx, 'HOT!', ob.x + ob.w / 2, ob.y + ob.h - 10, 15, '#ff8a4d', 'center');
  // Heat shimmer lines.
  ctx.strokeStyle = `rgba(255,140,60,${0.5 * flicker})`; ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const hx = ob.x + 18 + i * 28;
    ctx.beginPath();
    ctx.moveTo(hx, ob.y - 16);
    ctx.quadraticCurveTo(hx + 8, ob.y - 30, hx, ob.y - 44);
    ctx.stroke();
  }
}

function drawKnifeFloor(ctx, ob, t) {
  // A carving knife jutting up out of the dirt, blade glinting.
  ctx.save();
  ctx.translate(ob.x + ob.w / 2, GROUND_Y);
  ctx.rotate(-0.5 + Math.sin(t * 3 + ob.x) * 0.03);
  ctx.fillStyle = PALETTE.knifeBlade;
  ctx.beginPath();
  ctx.moveTo(-8, 0); ctx.lineTo(-8, -38); ctx.lineTo(10, -46); ctx.lineTo(12, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-4, -36, 3, 30);
  ctx.fillStyle = PALETTE.knifeHandle;
  rr(ctx, -12, -2, 28, 12, 5); ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(ob.x + ob.w / 2, GROUND_Y + 4, 34, 5, 0, 0, Math.PI * 2); ctx.fill();
}

function drawKnifeSwing(ctx, ob, t) {
  const angle = Math.sin(t * 2.2 + ob.phase) * 0.9;
  const pivotX = ob.x + 15;
  const pivotY = GROUND_Y - 190;
  // Hook + rope from above.
  ctx.fillStyle = '#6b421e';
  ctx.fillRect(pivotX - 16, pivotY - 14, 32, 12);
  ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(pivotX, pivotY - 2); ctx.lineTo(pivotX, pivotY - 40); ctx.stroke();
  // The swinging cleaver.
  ctx.save();
  ctx.translate(pivotX, pivotY);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.knifeBlade;
  ctx.beginPath();
  ctx.moveTo(-14, 40); ctx.lineTo(-14, 150); ctx.lineTo(16, 168); ctx.lineTo(18, 40); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillRect(-8, 60, 4, 80);
  ctx.fillStyle = PALETTE.knifeHandle;
  rr(ctx, -18, 22, 40, 22, 8); ctx.fill();
  ctx.fillStyle = '#d9382b';
  circle(ctx, 0, 33, 4);
  ctx.restore();
  // Danger shadow on the ground where it sweeps.
  ctx.fillStyle = 'rgba(217,56,43,0.18)';
  ctx.beginPath(); ctx.ellipse(pivotX, GROUND_Y + 4, 90, 7, 0, 0, Math.PI * 2); ctx.fill();
}

function drawHaystack(ctx, ob, state) {
  const hiding = state.player.hidden && state.player.x + state.player.w > ob.x && state.player.x < ob.x + ob.w;
  ctx.fillStyle = '#e0aa3e';
  ctx.beginPath();
  ctx.moveTo(ob.x, GROUND_Y);
  ctx.quadraticCurveTo(ob.x + ob.w / 2, ob.y - 34, ob.x + ob.w, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#b9832a'; ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(ob.x + 12 + i * 16, GROUND_Y - 8);
    ctx.quadraticCurveTo(ob.x + 14 + i * 16, ob.y + 26, ob.x + 18 + i * 16, GROUND_Y - 4);
    ctx.stroke();
  }
  // Cream text with a dark outline: the old dark-brown fill on golden hay
  // was nearly unreadable at full size.
  shadowedText(ctx, 'HIDE!  ↓', ob.x + ob.w / 2, ob.y - 14, 15, '#fff3d6');
  if (hiding) {
    // Two nervous turkey eyes peeking out of the hay.
    ctx.fillStyle = '#ffffff';
    circle(ctx, ob.x + ob.w / 2 - 12, ob.y + 34, 8);
    circle(ctx, ob.x + ob.w / 2 + 12, ob.y + 34, 8);
    ctx.fillStyle = '#20160c';
    circle(ctx, ob.x + ob.w / 2 - 10, ob.y + 34, 3.5);
    circle(ctx, ob.x + ob.w / 2 + 14, ob.y + 34, 3.5);
  }
}

// --- Pickups ---
export function drawPickup(ctx, pickup, t) {
  if (pickup.taken) return;
  const bobY = Math.sin(t * 4 + pickup.bob) * 5;
  const x = pickup.x + 17;
  const y = pickup.y + 17 + bobY;
  if (pickup.kind === 'corn') {
    ctx.fillStyle = '#2e7d32';
    ctx.beginPath(); ctx.ellipse(x - 12, y + 8, 5, 12, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(x + 12, y + 8, 5, 12, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PALETTE.corn;
    ctx.beginPath(); ctx.ellipse(x, y, 11, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0a92e';
    for (let r = -1; r <= 1; r++) {
      ctx.beginPath(); ctx.ellipse(x, y + r * 8, 9, 2.5, 0, 0, Math.PI * 2); ctx.fill();
    }
  } else if (pickup.kind === 'feather') {
    const glow = 0.7 + Math.sin(t * 6) * 0.3;
    ctx.fillStyle = `rgba(255,210,62,${0.35 * glow})`;
    circle(ctx, x, y, 22);
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(x, y, 7, 15, 0.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b9832a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 6, y + 12); ctx.lineTo(x + 8, y - 12); ctx.stroke();
  } else if (pickup.kind === 'heart') {
    const s = 1 + Math.sin(t * 5) * 0.12;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = PALETTE.heart;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-16, -4, -9, -16, 0, -7);
    ctx.bezierCurveTo(9, -16, 16, -4, 0, 10);
    ctx.fill();
    ctx.restore();
  }
}

// --- Particles & floating score text ---
export function drawParticles(ctx, state) {
  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === 'feather') {
      ctx.fillStyle = '#c98d4b';
      ctx.beginPath(); ctx.ellipse(0, 0, p.size * 0.5, p.size, 0, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'dust') {
      ctx.fillStyle = '#b98a4a';
      circle(ctx, 0, 0, p.size);
    } else if (p.kind === 'steam') {
      ctx.fillStyle = '#ffffff';
      circle(ctx, 0, 0, p.size * (1.6 - a * 0.6));
    } else if (p.kind === 'star') {
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    }
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  for (const f of state.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    text(ctx, f.text, f.x, f.y, 20, f.color, 'center');
  }
  ctx.globalAlpha = 1;
}

// --- HUD: score, distance + progress to freedom, lives, farmer meter ---
export function drawHUD(ctx, state) {
  const buttons = layoutButtons(state);
  // Top bar.
  ctx.fillStyle = 'rgba(40,20,5,0.85)';
  rr(ctx, 12, 10, VIEW_W - 24, 64, 14); ctx.fill();
  // Score.
  text(ctx, 'SCORE', 30, 28, 13, '#ffd23e', 'left');
  text(ctx, String(Math.floor(state.score)).padStart(6, '0'), 30, 54, 28, '#ffffff', 'left');
  if (state.combo >= 2) {
    ctx.fillStyle = '#ff7a1a';
    rr(ctx, 150, 40, 92, 26, 12); ctx.fill();
    text(ctx, `COMBO x${(1 + Math.min(state.combo, 10) * 0.1).toFixed(1)}`, 196, 53, 15, '#ffffff', 'center');
  }
  // Distance + escape progress.
  const progress = Math.min(1, state.distance / GOAL_DISTANCE_M);
  text(ctx, 'DISTANCE', VIEW_W / 2 - 190, 28, 13, '#ffd23e', 'left');
  text(ctx, `${Math.floor(state.distance)} m  /  ${GOAL_DISTANCE_M} m`, VIEW_W / 2 - 190, 54, 24, '#ffffff', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, VIEW_W / 2 + 30, 34, 220, 16, 8); ctx.fill();
  ctx.fillStyle = '#7ddb4a';
  rr(ctx, VIEW_W / 2 + 30, 34, Math.max(16, 220 * progress), 16, 8); ctx.fill();
  // Turkey marker on the progress bar, gate flag at the end.
  const mx = VIEW_W / 2 + 30 + 220 * progress;
  ctx.fillStyle = '#8a5a2b';
  circle(ctx, mx, 26, 9);
  ctx.fillStyle = '#ffd23e';
  circle(ctx, mx - 3, 24, 2.5);
  ctx.fillStyle = '#2e7d32';
  ctx.fillRect(VIEW_W / 2 + 258, 30, 3, 22);
  ctx.beginPath();
  ctx.moveTo(VIEW_W / 2 + 261, 30); ctx.lineTo(VIEW_W / 2 + 275, 35); ctx.lineTo(VIEW_W / 2 + 261, 40);
  ctx.closePath(); ctx.fill();
  // Lives (hearts).
  text(ctx, 'LIVES', VIEW_W - 300, 28, 13, '#ffd23e', 'left');
  for (let i = 0; i < 3; i++) {
    const hx = VIEW_W - 282 + i * 34;
    const hy = 52;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.fillStyle = i < state.lives ? '#e63946' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.moveTo(0, 9);
    ctx.bezierCurveTo(-14, -3, -8, -13, 0, -6);
    ctx.bezierCurveTo(8, -13, 14, -3, 0, 9);
    ctx.fill();
    ctx.restore();
  }
  // Stage name, on its own dark pill so drifting clouds never wash it out.
  const stage = stageFor(state.distance);
  ctx.font = '800 16px system-ui, sans-serif';
  const stageW = Math.ceil(ctx.measureText(stage.name).width);
  ctx.fillStyle = 'rgba(40,20,5,0.85)';
  rr(ctx, 12, 80, stageW + 36, 26, 10); ctx.fill();
  text(ctx, stage.name, 30, 93, 16, 'rgba(255,255,255,0.9)', 'left');
  // Farmer threat meter, dropped below the stage-name pill.
  const threat = 1 - state.farmerGap / 340;
  ctx.fillStyle = 'rgba(40,20,5,0.85)';
  rr(ctx, 12, 114, 250, 30, 10); ctx.fill();
  text(ctx, 'FARMER', 24, 129, 13, '#ffb3ab', 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, 96, 121, 150, 15, 7); ctx.fill();
  ctx.fillStyle = threat > 0.66 ? '#e63946' : threat > 0.4 ? '#ff7a1a' : '#ffd23e';
  rr(ctx, 96, 121, Math.max(8, 150 * threat), 15, 7); ctx.fill();
  if (threat > 0.66) {
    // Dark-stroked so the red reads on the orange sky, not just on the pill.
    shadowedText(ctx, "HE'S CLOSE!", 258, 129, 14, '#ff6b5e', 'left');
  }
  // Pause + mute buttons (top right, drawn as icons).
  drawIconButton(ctx, buttons.pause, 'II', state.mode === 'paused');
  drawIconButton(ctx, buttons.mute, state.muted ? '✕♪' : '♪', false);
  // Message banner (stage announcements, hints).
  if (state.messageT > 0 && state.message) {
    ctx.globalAlpha = Math.min(1, state.messageT * 2);
    shadowedText(ctx, state.message, VIEW_W / 2, 150, 30, '#ffffff');
    ctx.globalAlpha = 1;
  }
  if (state.stageAnnounceT > 0 && state.stageAnnounce) {
    ctx.globalAlpha = Math.min(1, state.stageAnnounceT);
    shadowedText(ctx, state.stageAnnounce, VIEW_W / 2, 200, 26, '#ffd23e');
    ctx.globalAlpha = 1;
  }
}

function drawIconButton(ctx, rect, label, active) {
  ctx.fillStyle = active ? '#ffd23e' : 'rgba(40,20,5,0.85)';
  rr(ctx, rect.x, rect.y, rect.w, rect.h, 10); ctx.fill();
  text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 18, active ? '#3c1905' : '#ffffff', 'center');
}

function drawBigButton(ctx, rect, label, pulse) {
  const s = pulse ? 1 + Math.sin(Date.now() / 280) * 0.02 : 1;
  ctx.save();
  ctx.translate(rect.x + rect.w / 2, rect.y + rect.h / 2);
  ctx.scale(s, s);
  ctx.fillStyle = '#e63946';
  rr(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, 16); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  rr(ctx, -rect.w / 2 + 6, -rect.h / 2 + 5, rect.w - 12, 18, 10); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  rr(ctx, -rect.w / 2, -rect.h / 2, rect.w, rect.h, 16); ctx.stroke();
  text(ctx, label, 0, 2, 30, '#ffffff', 'center');
  ctx.restore();
}

// --- Title screen ---
export function drawTitle(ctx, state, t) {
  drawBackground(ctx, state, t, { noBarn: true });
  // A big friendly turkey (hero art) on the left, farmer peeking on the right.
  // The turkey stands on the ground clear of both panels: at scale 1.7 it
  // spans about x 6-182, y 459-600, so it clears the panels' left edge
  // (x=210) and the barn's left edge (x=188) with its feet on GROUND_Y.
  // (Scale 2.4 could never fit: the turkey is ~247 px wide at 2.4, wider
  // than the whole 210 px strip left of the panels.)
  ctx.save();
  ctx.translate(100, 537);
  ctx.scale(1.7, 1.7);
  drawTurkey(ctx, { x: -31, y: -33, w: 62, h: 66, grounded: true, sliding: false, invulnT: 0, runPhase: t * 2, hidden: false }, state, t);
  ctx.restore();
  // Farmer peeking in from the right edge (gap -870 puts him at x≈1100,
  // so his speech bubble, x≈1106-1268 at the 1.08 close scale, fully
  // clears the panels' right edge at x=1070 and stays inside the 1280 px
  // screen with room to spare — at gap -880 the bubble ended at ~1278,
  // inside by only ~1.5 px).
  drawFarmer(ctx, { farmerGap: -870 }, t);
  // Title block (opaque: drifting clouds must not bleed through).
  ctx.fillStyle = 'rgba(40,20,5,0.92)';
  rr(ctx, VIEW_W / 2 - 430, 56, 860, 250, 24); ctx.fill();
  shadowedText(ctx, 'GOBBLE & GO!', VIEW_W / 2, 122, 76, '#ffd23e');
  shadowedText(ctx, 'A THANKSGIVING TURKEY ESCAPE', VIEW_W / 2, 182, 26, '#ffffff');
  text(ctx, 'Thanksgiving is coming. The oven is hot, the carving knife is out,', VIEW_W / 2, 228, 19, '#ffe9b8', 'center');
  text(ctx, 'and Farmer Bram is right behind you. Run 2000 m to the forest gate!', VIEW_W / 2, 254, 19, '#ffe9b8', 'center');
  text(ctx, 'JUMP  Space / ↑ / Click     SLIDE  ↓ / Shift     HIDE in hay  ↓ near a haystack', VIEW_W / 2, 292, 17, '#ffffff', 'center');
  // Controls + tips panel (opaque, same as the title block above).
  ctx.fillStyle = 'rgba(40,20,5,0.92)';
  rr(ctx, VIEW_W / 2 - 430, 330, 860, 150, 18); ctx.fill();
  text(ctx, 'HOW TO ESCAPE', VIEW_W / 2, 356, 20, '#ffd23e', 'center');
  text(ctx, 'CORN pushes the farmer back  |  Golden feathers are worth 250', VIEW_W / 2, 388, 17, '#ffffff', 'center');
  text(ctx, 'Jump the ovens and knives — or time the swinging cleaver', VIEW_W / 2, 416, 17, '#ffffff', 'center');
  text(ctx, 'Near-misses build your combo  |  You have 3 lives — don\'t get caught!', VIEW_W / 2, 444, 17, '#ffffff', 'center');
  const buttons = layoutButtons(state);
  drawBigButton(ctx, buttons.start, '▶  START THE ESCAPE', true);
  // The speaker button (top right, same spot as in play) — it must be drawn
  // here or the title-screen mute click has nothing visible to hit.
  drawIconButton(ctx, buttons.mute, state.muted ? '✕♪' : '♪', false);
  if (state.best > 0) {
    text(ctx, `BEST SCORE: ${Math.floor(state.best)}`, VIEW_W / 2, 618, 20, '#ffffff', 'center');
  }
  text(ctx, 'An original game • No downloads • Plays offline • Keyboard + mouse', VIEW_W / 2, 652, 15, 'rgba(255,255,255,0.85)', 'center');
  text(ctx, 'P pause    M mute    R restart', VIEW_W / 2, 682, 14, 'rgba(255,255,255,0.7)', 'center');
}

// --- Pause overlay ---
export function drawPaused(ctx, state) {
  ctx.fillStyle = 'rgba(20,10,2,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  shadowedText(ctx, 'PAUSED', VIEW_W / 2, 300, 64, '#ffd23e');
  text(ctx, 'The turkey catches his breath… (the farmer waits too)', VIEW_W / 2, 360, 20, '#ffffff', 'center');
  text(ctx, 'Press P or click to keep running', VIEW_W / 2, 400, 18, '#ffffff', 'center');
}

// --- End screens: caught or escaped ---
export function drawEnd(ctx, state, t) {
  drawBackground(ctx, state, t);
  ctx.fillStyle = 'rgba(20,10,2,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const escaped = state.mode === 'escaped';
  const panelY = 110;
  ctx.fillStyle = escaped ? 'rgba(46,125,50,0.92)' : 'rgba(120,30,20,0.92)';
  rr(ctx, VIEW_W / 2 - 400, panelY, 800, 430, 24); ctx.fill();
  ctx.strokeStyle = '#ffd23e'; ctx.lineWidth = 4;
  rr(ctx, VIEW_W / 2 - 400, panelY, 800, 430, 24); ctx.stroke();
  if (escaped) {
    shadowedText(ctx, 'ESCAPED!', VIEW_W / 2, panelY + 62, 58, '#7ddb4a');
    text(ctx, 'Pip slipped through the forest gate. The turkey lives', VIEW_W / 2, panelY + 116, 20, '#ffffff', 'center');
    text(ctx, 'to gobble another day — no Thanksgiving dinner today!', VIEW_W / 2, panelY + 144, 20, '#ffffff', 'center');
  } else {
    shadowedText(ctx, 'CAUGHT!', VIEW_W / 2, panelY + 62, 64, '#ff6b5e');
    text(ctx, 'Farmer Bram finally got his hands on the turkey…', VIEW_W / 2, panelY + 116, 20, '#ffffff', 'center');
    text(ctx, state.endReason || 'Thanksgiving dinner is served. Better luck next run!', VIEW_W / 2, panelY + 144, 20, '#ffffff', 'center');
  }
  const s = state.endStats || { score: state.score, distance: state.distance, corn: 0, bestCombo: 0 };
  const rows = [
    ['FINAL SCORE', String(Math.floor(s.score))],
    ['DISTANCE', `${Math.floor(s.distance)} m / ${GOAL_DISTANCE_M} m`],
    ['CORN EATEN', String(s.corn)],
    ['BEST COMBO', `x${(1 + Math.min(s.bestCombo || 0, 10) * 0.1).toFixed(1)}`],
    ['BEST SCORE', String(Math.floor(state.best))],
  ];
  let y = panelY + 196;
  for (const [label, value] of rows) {
    text(ctx, label, VIEW_W / 2 - 260, y, 19, '#ffd23e', 'left');
    text(ctx, value, VIEW_W / 2 + 260, y, 19, '#ffffff', 'right');
    y += 34;
  }
  if (state.newBest) {
    text(ctx, '★ NEW BEST SCORE! ★', VIEW_W / 2, panelY + 196 + 5 * 34 + 6, 22, '#ffd23e', 'center');
  }
  const buttons = layoutButtons(state);
  drawBigButton(ctx, buttons.restart, 'RUN AGAIN  (R)', true);
  text(ctx, 'Tip: hide in a haystack when the farmer gets close — it buys you room.', VIEW_W / 2, 640, 16, 'rgba(255,255,255,0.85)', 'center');
  drawEndCharacters(ctx, state, t);
}

// The end screens put the two characters on either side of the panel —
// the turkey on the left, Farmer Bram on the right — so half the contact
// sheet is no longer an empty dimmed backdrop.
function drawEndCharacters(ctx, state, t) {
  const escaped = state.mode === 'escaped';
  const turkey = {
    x: -31, y: -33, w: 62, h: 66,
    grounded: !escaped, sliding: false, invulnT: 0,
    runPhase: t * 2, hidden: false,
  };
  // Escaped: Pip mid-jump, celebrating, feet 60 px off the ground.
  // Caught: Pip standing on the ground, facing the farmer.
  // (At scale 1.4 the feet sit 52 px below the translate point, so 548
  // puts them on GROUND_Y and 488 lifts them 60 px into the air.)
  ctx.save();
  ctx.translate(110, escaped ? 488 : 548);
  ctx.scale(1.4, 1.4);
  drawTurkey(ctx, turkey, state, t);
  ctx.restore();
  // The farmer stands at the right edge. Caught: close and taunting
  // (bubble on). Escaped: beaten, no bubble, standing further off.
  // Caught farmer at x=1100: his bubble spans ~1106-1268, inside the
  // 1280 px canvas (at 1120 it ran to ~1288 and clipped ~8 px past the
  // right edge).
  drawFarmer(ctx, { farmerGap: escaped ? 200 : 60 }, t,
    escaped ? { x: 1120, noBubble: true } : { x: 1100 });
}

// --- Main render entry ---
export function render(ctx, state, t) {
  ctx.save();
  if (state.shake > 0) {
    const s = state.shake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  if (state.mode === 'title') {
    drawTitle(ctx, state, t);
  } else if (state.mode === 'paused') {
    drawBackground(ctx, state, t);
    drawWorld(ctx, state, t);
    drawHUD(ctx, state);
    drawPaused(ctx, state);
  } else if (state.mode === 'caught' || state.mode === 'escaped') {
    drawEnd(ctx, state, t);
  } else {
    drawBackground(ctx, state, t);
    drawWorld(ctx, state, t);
    drawHUD(ctx, state);
  }
  if (state.flash > 0) {
    ctx.globalAlpha = Math.min(0.5, state.flash * 2);
    ctx.fillStyle = state.flashColor || '#ffffff';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawWorld(ctx, state, t) {
  for (const ob of state.obstacles) drawObstacle(ctx, ob, state, t);
  for (const p of state.pickups) drawPickup(ctx, p, t);
  drawFarmer(ctx, state, t);
  drawTurkey(ctx, state.player, state, t);
  drawParticles(ctx, state);
}
