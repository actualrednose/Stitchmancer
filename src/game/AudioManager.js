let ctx = null, masterGain = null, muted = false;
function ensureCtx() { if (ctx) return ctx; const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; ctx = new AC(); masterGain = ctx.createGain(); masterGain.gain.value = 0.3; masterGain.connect(ctx.destination); return ctx; }
function init() { ensureCtx(); if (ctx && ctx.state === 'suspended') ctx.resume(); }
function setMuted(m) { muted = m; if (masterGain) masterGain.gain.value = m ? 0 : 0.3; }
function isMuted() { return muted; }
function tone(freq, duration, type = 'sine', attack = 0.005, decay = 0.1, peak = 0.5, freqEnd = null) { const c = ensureCtx(); if (!c || muted) return; const osc = c.createOscillator(); const gain = c.createGain(); osc.type = type; osc.frequency.setValueAtTime(freq, c.currentTime); if (freqEnd !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 0.01), c.currentTime + duration); gain.gain.setValueAtTime(0, c.currentTime); gain.gain.linearRampToValueAtTime(peak, c.currentTime + attack); gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration); osc.connect(gain); gain.connect(masterGain); osc.start(); osc.stop(c.currentTime + duration + 0.05); }
function noise(duration, peak = 0.4, filterFreq = 2000) { const c = ensureCtx(); if (!c || muted) return; const bs = Math.floor(c.sampleRate * duration); const buf = c.createBuffer(1, bs, c.sampleRate); const d = buf.getChannelData(0); for (let i = 0; i < bs; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / bs); const src = c.createBufferSource(); src.buffer = buf; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = filterFreq; const g = c.createGain(); g.gain.value = peak; src.connect(f); f.connect(g); g.connect(masterGain); src.start(); }
const SFX = {
  shoot() { tone(880, 0.12, 'square', 0.005, 0.1, 0.25, 440); },
  hit() { tone(180, 0.1, 'square', 0.005, 0.08, 0.4, 80); },
  enemyDeath() { tone(400, 0.25, 'sawtooth', 0.005, 0.2, 0.35, 80); },
  graftPickup() { tone(660, 0.1, 'sine', 0.005, 0.08, 0.3); setTimeout(() => tone(880, 0.15, 'sine', 0.005, 0.12, 0.3), 80); },
  potionPickup() { tone(523, 0.12, 'sine', 0.005, 0.1, 0.25); setTimeout(() => tone(784, 0.18, 'sine', 0.005, 0.15, 0.25), 90); },
  playerHurt() { noise(0.18, 0.4, 1500); },
  bossRoar() { tone(80, 0.8, 'sawtooth', 0.05, 0.6, 0.45, 40); noise(0.6, 0.2, 600); },
  bossCharge() { tone(200, 0.4, 'sawtooth', 0.05, 0.3, 0.3, 600); },
  bossDeath() { tone(120, 1.2, 'sawtooth', 0.05, 1.0, 0.5, 30); noise(1.0, 0.3, 400); },
  death() { tone(440, 1.0, 'triangle', 0.05, 0.9, 0.4, 110); },
  pause() { tone(440, 0.08, 'sine', 0.005, 0.06, 0.2); },
  resume() { tone(550, 0.08, 'sine', 0.005, 0.06, 0.2); },
  doorOpen() { tone(150, 0.1, 'square', 0.005, 0.08, 0.3); setTimeout(() => tone(120, 0.15, 'square', 0.005, 0.12, 0.3), 80); },
};
function play(name) { const fn = SFX[name]; if (fn) fn(); }
const audioManager = { init, play, setMuted, isMuted };
export default audioManager;
