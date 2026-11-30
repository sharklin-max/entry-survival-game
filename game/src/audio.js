// SALT TIDE — sound, synthesized live with WebAudio. No audio files, no network.
// Every sound is a few oscillators; the game stays silent until the first click.

let audioCtx = null;
let muted = false;

function ensureAudio() {
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { audioCtx = null; }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, dur, type, vol, when) {
  const ctx = ensureAudio();
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function sfx(name) {
  if (muted) return;
  switch (name) {
    case 'gather': tone(660, 0.09, 'triangle', 0.10); tone(880, 0.08, 'triangle', 0.07, 0.06); break;
    case 'hit':    tone(180, 0.12, 'square', 0.10); break;
    case 'hurt':   tone(110, 0.25, 'sawtooth', 0.14); tone(82, 0.3, 'sawtooth', 0.10, 0.05); break;
    case 'kill':   tone(520, 0.1, 'triangle', 0.11); tone(390, 0.12, 'triangle', 0.10, 0.08); tone(260, 0.2, 'triangle', 0.10, 0.16); break;
    case 'craft':  tone(523, 0.1, 'sine', 0.10); tone(659, 0.1, 'sine', 0.10, 0.09); tone(784, 0.16, 'sine', 0.10, 0.18); break;
    case 'build':  tone(220, 0.12, 'triangle', 0.12); tone(330, 0.12, 'triangle', 0.12, 0.1); tone(440, 0.2, 'triangle', 0.12, 0.2); break;
    case 'eat':    tone(440, 0.08, 'sine', 0.09); tone(554, 0.1, 'sine', 0.09, 0.07); break;
    case 'trap':   tone(150, 0.15, 'square', 0.12); tone(90, 0.2, 'square', 0.10, 0.08); break;
    case 'deny':   tone(140, 0.15, 'square', 0.08); break;
    case 'medal':  tone(784, 0.12, 'sine', 0.11); tone(988, 0.14, 'sine', 0.11, 0.1); tone(1175, 0.22, 'sine', 0.11, 0.2); break;
    case 'sleep':  tone(392, 0.25, 'sine', 0.09); tone(330, 0.3, 'sine', 0.09, 0.2); tone(262, 0.45, 'sine', 0.09, 0.4); break;
    case 'win':    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'sine', 0.11, i * 0.16)); break;
    case 'lose':   [330, 262, 196, 131].forEach((f, i) => tone(f, 0.35, 'sine', 0.10, i * 0.18)); break;
  }
}

function toggleMute() {
  muted = !muted;
  return muted;
}
