// Small synthesised sounds: wood blocks, plucked string, water, and the stamp.
let ctx, out;
export const sound = { on: true };

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = 0.5;
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}
const ready = () => sound.on && ctx && ctx.state === 'running';

function noise(len, shape) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
  const s = ctx.createBufferSource();
  s.buffer = b;
  return s;
}
function gain(v) { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; }
function filter(type, f, q, to) { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; }

let lastClack = 0;
export function clack(v = 1) {
  if (!ready() || ctx.currentTime - lastClack < 0.035) return;
  lastClack = ctx.currentTime;
  const s = noise(0.07, t => (1 - t) ** 6);
  s.connect(filter('bandpass', 900 + Math.random() * 700, 5, gain(1.3 * v)));
  s.start();
}
const SCALE = [0, 2, 5, 7, 9]; // Korean pyeongjo pentatonic
export function pluck(step, v = 1) {
  if (!ready()) return;
  const f = 196 * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);
  const sr = ctx.sampleRate, n = Math.round(sr / f), b = ctx.createBuffer(1, Math.ceil(sr * 1.3), sr), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  for (let i = n; i < d.length; i++) d[i] = (d[i - n] + d[Math.max(0, i - n - 1)]) * 0.4975;
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(filter('lowpass', 3200, 0.5, gain(0.32 * v)));
  s.start();
}
export function splash() {
  if (!ready()) return;
  const s = noise(0.6, t => Math.min(1, t * 20) * (1 - t) ** 2), f = filter('lowpass', 2400, 1, gain(0.6));
  f.frequency.exponentialRampToValueAtTime(260, ctx.currentTime + 0.55);
  s.connect(f);
  s.start();
}
export function thud() {
  if (!ready()) return;
  const o = ctx.createOscillator(), g = gain(1), t = ctx.currentTime;
  o.frequency.setValueAtTime(130, t);
  o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
  g.gain.setValueAtTime(1.4, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  o.connect(g);
  o.start();
  o.stop(t + 0.5);
  const s = noise(0.12, k => (1 - k) ** 4);
  s.connect(filter('lowpass', 900, 1, gain(1.2)));
  s.start();
}

// Say the name aloud the way a parent would call it. Returns false when no Korean voice exists.
export function callName(text) {
  const synth = window.speechSynthesis;
  if (!synth) return false;
  const voices = synth.getVoices();
  const ko = voices.find(v => v.lang.replace('_', '-').startsWith('ko'));
  if (voices.length && !ko) return false;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ko-KR';
  if (ko) u.voice = ko;
  u.rate = 0.85;
  u.pitch = 1.1;
  synth.speak(u);
  return true;
}
