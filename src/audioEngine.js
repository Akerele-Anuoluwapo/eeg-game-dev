// audioEngine.js
// ─────────────────────────────────────────────────────────────────────────────
// Original royalty-free style audio generated entirely with the Web Audio API.
// No external files needed — everything is synthesised at runtime.
//
// Provides:
//   - startMusic(theme)   : looping battle music (fiery arena theme)
//   - stopMusic()
//   - sfx.hit() / sfx.special() / sfx.powerUp() / sfx.menuSelect() / sfx.finisher()
// ─────────────────────────────────────────────────────────────────────────────

let ctx = null;
let masterGain = null;
let musicNodes = [];
let musicTimer = null;
let musicPlaying = false;

function getCtx() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.35;
    masterGain.connect(ctx.destination);
  }
  // Resume if suspended (autoplay policy)
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// ── Simple oscillator helper with envelope ────────────────────────────────────
function tone(freq, dur, type = 'sine', vol = 0.3, destination = null, detune = 0) {
  const c = getCtx();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  osc.detune.value = detune;
  gain.gain.setValueAtTime(0, c.currentTime);
  gain.gain.linearRampToValueAtTime(vol, c.currentTime + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
  osc.connect(gain);
  gain.connect(destination || masterGain);
  osc.start();
  osc.stop(c.currentTime + dur + 0.05);
  return osc;
}

// Noise burst (for percussion / hits)
function noiseBurst(dur, vol = 0.3, filterFreq = 1000) {
  const c = getCtx();
  const bufferSize = c.sampleRate * dur;
  const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

  const noise = c.createBufferSource();
  noise.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = c.createGain();
  gain.gain.setValueAtTime(vol, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  noise.start();
  noise.stop(c.currentTime + dur);
}

// ── SOUND EFFECTS ───────────────────────────────────────────────────────────────
export const sfx = {
  // Punch / attack hit
  hit() {
    noiseBurst(0.12, 0.4, 1800);
    tone(120, 0.15, 'square', 0.25);
  },

  // Block sound
  block() {
    tone(300, 0.08, 'square', 0.2);
    noiseBurst(0.06, 0.2, 4000);
  },

  // Jump
  jump() {
    const c = getCtx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(440, c.currentTime + 0.15);
    gain.gain.setValueAtTime(0.2, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(c.currentTime + 0.25);
  },

  // Combo ding
  combo() {
    tone(660, 0.1, 'square', 0.2);
    setTimeout(() => tone(880, 0.12, 'square', 0.22), 60);
  },

  // Power-up / focus mode activation
  powerUp() {
    const c = getCtx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(660, c.currentTime + 0.6);
    gain.gain.setValueAtTime(0.001, c.currentTime);
    gain.gain.linearRampToValueAtTime(0.25, c.currentTime + 0.1);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.7);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(c.currentTime + 0.75);
  },

  // FATALITY-style finisher sound — dramatic descending tone + impact
  finisher() {
    const c = getCtx();
    // Deep impact
    noiseBurst(0.5, 0.5, 200);
    tone(60, 0.8, 'sawtooth', 0.4);
    // Descending sweep
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(880, c.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, c.currentTime + 1.2);
    gain.gain.setValueAtTime(0.3, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 1.3);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start();
    osc.stop(c.currentTime + 1.3);
    // "FINISH HIM" style stinger chord
    setTimeout(() => {
      [220, 277, 330].forEach((f, i) => tone(f, 1.0, 'square', 0.15, null, i * 5));
    }, 200);
  },

  // Round start
  roundStart() {
    [440, 554, 659].forEach((f, i) => {
      setTimeout(() => tone(f, 0.3, 'square', 0.25), i * 150);
    });
  },

  // Victory fanfare
  victory() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => tone(f, 0.5, 'triangle', 0.3), i * 150);
    });
  },

  // Defeat sound
  defeat() {
    [330, 277, 220, 165].forEach((f, i) => {
      setTimeout(() => tone(f, 0.6, 'sawtooth', 0.25), i * 200);
    });
  },

  // Menu navigation
  menuSelect() {
    tone(440, 0.08, 'square', 0.15);
  },
  menuConfirm() {
    tone(440, 0.08, 'square', 0.2);
    setTimeout(() => tone(660, 0.12, 'square', 0.2), 80);
  },
};

// ── BACKGROUND MUSIC ────────────────────────────────────────────────────────────
// Generates a looping fiery-arena battle theme:
// driving bass line + percussive hits + atmospheric drone

const BASS_PATTERN  = [55, 55, 82.5, 55, 73.5, 55, 82.5, 65.5];  // A1-ish minor riff
const BEAT_MS       = 280;  // tempo

function playBassNote(freq, dur) {
  const c = getCtx();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sawtooth';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, c.currentTime);
  gain.gain.linearRampToValueAtTime(0.18, c.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);

  const filter = c.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 400;

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(c.currentTime + dur);
}

function playKick() {
  const c = getCtx();
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, c.currentTime);
  osc.frequency.exponentialRampToValueAtTime(40, c.currentTime + 0.15);
  gain.gain.setValueAtTime(0.35, c.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.2);
  osc.connect(gain);
  gain.connect(masterGain);
  osc.start();
  osc.stop(c.currentTime + 0.2);
}

function playHiHat() {
  noiseBurst(0.04, 0.08, 8000);
}

// Atmospheric drone — sustained low pad with slow filter sweep
let droneOsc = null, droneGain = null, droneFilter = null, droneLFO = null;
function startDrone() {
  const c = getCtx();
  droneOsc = c.createOscillator();
  droneGain = c.createGain();
  droneFilter = c.createBiquadFilter();

  droneOsc.type = 'sawtooth';
  droneOsc.frequency.value = 55;
  droneFilter.type = 'lowpass';
  droneFilter.frequency.value = 300;
  droneGain.gain.value = 0.05;

  // LFO to slowly modulate filter — eerie fire crackle feel
  droneLFO = c.createOscillator();
  const lfoGain = c.createGain();
  droneLFO.frequency.value = 0.15;
  lfoGain.gain.value = 150;
  droneLFO.connect(lfoGain);
  lfoGain.connect(droneFilter.frequency);
  droneLFO.start();

  droneOsc.connect(droneFilter);
  droneFilter.connect(droneGain);
  droneGain.connect(masterGain);
  droneOsc.start();

  musicNodes.push(droneOsc, droneLFO);
}

function stopDrone() {
  if (droneOsc) { try { droneOsc.stop(); } catch(e){} droneOsc = null; }
  if (droneLFO) { try { droneLFO.stop(); } catch(e){} droneLFO = null; }
}

let beatIndex = 0;

export function startMusic() {
  getCtx();
  if (musicPlaying) return;
  musicPlaying = true;
  beatIndex = 0;
  startDrone();

  musicTimer = setInterval(() => {
    if (!musicPlaying) return;
    const i = beatIndex % BASS_PATTERN.length;
    playBassNote(BASS_PATTERN[i], BEAT_MS / 1000 * 1.8);
    if (i % 2 === 0) playKick();
    if (i % 1 === 0) playHiHat();
    beatIndex++;
  }, BEAT_MS);
}

export function stopMusic() {
  musicPlaying = false;
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = null;
  stopDrone();
}

export function setMusicIntensity(level) {
  // level: 0 (calm) to 1 (intense) — could modulate volume/tempo in future
  if (masterGain) {
    masterGain.gain.linearRampToValueAtTime(
      0.25 + level * 0.2,
      getCtx().currentTime + 0.5
    );
  }
}

export function initAudio() {
  getCtx();
}
