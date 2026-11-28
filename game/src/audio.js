// Gobble & Go — sound, synthesized live with WebAudio.
// One clear job: every sound effect and the little banjo-pluck music loop,
// made from oscillators and filtered noise. No audio files, nothing fetched.
// The context is created lazily on the first user gesture (browsers require
// that) and everything no-ops safely when audio is unavailable or muted.

export function createAudio() {
  return {
    ctx: null,
    master: null,
    musicGain: null,
    muted: false,
    musicTimer: null,
    musicStep: 0,
    started: false,
  };
}

function ensureContext(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.muted ? 0 : 0.5;
    audio.master.connect(audio.ctx.destination);
    audio.musicGain = audio.ctx.createGain();
    audio.musicGain.gain.value = 0.16;
    audio.musicGain.connect(audio.master);
  } catch {
    audio.ctx = null;
  }
  return audio.ctx;
}

export function unlockAudio(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  if (ctx && !audio.started) { audio.started = true; startMusic(audio); }
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.master && audio.ctx) audio.master.gain.value = muted ? 0 : 0.5;
}

function tone(audio, { freq = 440, freqEnd = null, type = 'sine', dur = 0.15, vol = 0.5, delay = 0, slide = null }) {
  const ctx = ensureContext(audio);
  if (!ctx || audio.muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  else if (slide !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq + slide), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain); gain.connect(audio.master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noiseBurst(audio, { dur = 0.2, vol = 0.4, freq = 800, delay = 0 }) {
  const ctx = ensureContext(audio);
  if (!ctx || audio.muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  source.connect(filter); filter.connect(gain); gain.connect(audio.master);
  source.start(t0);
}

// --- The game's own sound effects (all original, all synthesized) ---
export const sfx = {
  jump(audio) { tone(audio, { freq: 320, freqEnd: 620, type: 'triangle', dur: 0.16, vol: 0.4 }); },
  flap(audio) { noiseBurst(audio, { dur: 0.12, vol: 0.25, freq: 1200 }); tone(audio, { freq: 420, freqEnd: 700, type: 'triangle', dur: 0.14, vol: 0.3 }); },
  land(audio) { noiseBurst(audio, { dur: 0.07, vol: 0.18, freq: 500 }); },
  corn(audio) { tone(audio, { freq: 880, type: 'sine', dur: 0.09, vol: 0.35 }); tone(audio, { freq: 1318, type: 'sine', dur: 0.12, vol: 0.3, delay: 0.07 }); },
  feather(audio) { tone(audio, { freq: 660, freqEnd: 1320, type: 'sine', dur: 0.22, vol: 0.35 }); },
  heart(audio) { tone(audio, { freq: 523, type: 'sine', dur: 0.12, vol: 0.35 }); tone(audio, { freq: 784, type: 'sine', dur: 0.18, vol: 0.35, delay: 0.1 }); },
  hit(audio) { noiseBurst(audio, { dur: 0.25, vol: 0.5, freq: 600 }); tone(audio, { freq: 160, freqEnd: 60, type: 'sawtooth', dur: 0.3, vol: 0.4 }); },
  nearMiss(audio) { tone(audio, { freq: 1200, freqEnd: 1800, type: 'sine', dur: 0.08, vol: 0.2 }); },
  gobble(audio) {
    // A turkey gobble: three fast low wobbles.
    for (let i = 0; i < 3; i++) tone(audio, { freq: 180, freqEnd: 120, type: 'square', dur: 0.09, vol: 0.22, delay: i * 0.11 });
  },
  farmerYell(audio) { tone(audio, { freq: 220, freqEnd: 90, type: 'sawtooth', dur: 0.5, vol: 0.4 }); noiseBurst(audio, { dur: 0.3, vol: 0.2, freq: 900 }); },
  click(audio) { tone(audio, { freq: 700, type: 'sine', dur: 0.06, vol: 0.3 }); },
  caught(audio) {
    tone(audio, { freq: 392, type: 'triangle', dur: 0.25, vol: 0.4 });
    tone(audio, { freq: 311, type: 'triangle', dur: 0.25, vol: 0.4, delay: 0.22 });
    tone(audio, { freq: 233, type: 'triangle', dur: 0.5, vol: 0.4, delay: 0.44 });
  },
  escaped(audio) {
    const notes = [523, 659, 784, 1046, 784, 1046];
    notes.forEach((f, i) => tone(audio, { freq: f, type: 'triangle', dur: 0.22, vol: 0.35, delay: i * 0.13 }));
  },
};

// --- Music: a cheerful plucked loop in A-minor pentatonic ---
// A simple original tune, not a copy of any song.
const MELODY = [440, 0, 523, 659, 0, 587, 523, 0, 440, 0, 392, 440, 0, 0, 523, 0];
const BASS = [110, 0, 0, 110, 0, 0, 82, 0, 98, 0, 0, 98, 0, 0, 110, 0];

function startMusic(audio) {
  if (audio.musicTimer) return;
  const stepMs = 210;
  audio.musicTimer = setInterval(() => {
    if (audio.muted || !audio.ctx || document.hidden) return;
    const i = audio.musicStep % MELODY.length;
    const m = MELODY[i];
    const b = BASS[i];
    if (m) tone(audio, { freq: m, type: 'triangle', dur: 0.18, vol: 0.22 });
    if (b) tone(audio, { freq: b, type: 'sine', dur: 0.3, vol: 0.3 });
    audio.musicStep += 1;
  }, stepMs);
}

export function stopMusic(audio) {
  if (audio.musicTimer) { clearInterval(audio.musicTimer); audio.musicTimer = null; }
}
