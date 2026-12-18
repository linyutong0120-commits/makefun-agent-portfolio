// Tiny WebAudio synth: no audio files, every sound is two oscillators.
let ctx = null;
let muted = false;

export function toggleMute() {
  muted = !muted;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = "triangle", gain = 0.12, when = 0) {
  if (muted) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* sound is decoration; never break the game for it */ }
}

export const sfx = {
  play: () => { tone(392, 0.14); tone(587, 0.18, "triangle", 0.1, 0.07); },
  summon: () => { tone(262, 0.16, "sawtooth", 0.05); tone(523, 0.2, "triangle", 0.11, 0.06); },
  attack: () => { tone(180, 0.12, "square", 0.07); tone(90, 0.2, "sawtooth", 0.09, 0.05); },
  hurt: () => tone(140, 0.22, "sawtooth", 0.1),
  heal: () => { tone(523, 0.16); tone(659, 0.16, "triangle", 0.1, 0.09); tone(784, 0.24, "triangle", 0.1, 0.18); },
  draw: () => tone(880, 0.07, "sine", 0.06),
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.32, "triangle", 0.13, i * 0.13)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, "triangle", 0.12, i * 0.16)),
};
