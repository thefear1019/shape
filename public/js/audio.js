// Tiny synth sound effects: no audio files needed.
let ac;
function tone(f, d = 0.12, type = 'sine', v = 0.14, slide = 0) {
  if (sfx.muted) return;
  try {
    ac ||= new AudioContext();
    if (ac.state === 'suspended') ac.resume();
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(f * slide, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(g).connect(ac.destination);
    o.start(t); o.stop(t + d + 0.02);
  } catch { /* audio not available */ }
}

export const sfx = {
  muted: false,
  pass() { tone(660, 0.1, 'triangle'); setTimeout(() => tone(990, 0.15, 'triangle'), 70); },
  crash() { tone(180, 0.3, 'sawtooth', 0.1, 0.4); },
  jump() { tone(380, 0.15, 'sine', 0.12, 1.8); },
  morph() { tone(520, 0.08, 'square', 0.05, 1.5); },
  tick() { tone(440, 0.12, 'triangle'); },
  go() { tone(880, 0.3, 'triangle'); },
  chat() { tone(1200, 0.06, 'sine', 0.05); },
  finish() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'triangle'), i * 90)); },
};
