export type GameId =
  | "breaker" | "blockfall" | "snake" | "merge" | "runner"
  | "echo" | "orbit" | "lantern" | "mirror" | "ink" | "glitch" | "surfer" | "ghost"
  | "fold" | "thief" | "magnet" | "tide" | "shadow" | "wind" | "night" | "reverse"
  | "arrows" | "shooter" | "zombie";

export interface GameProps {
  accent: string;
  best: number;
  onScore: (score: number, detail: string) => void;
}

/* Tiny WebAudio bleeps — no audio files, oscillators only. */
let audioCtx: AudioContext | null = null;
let soundOn = true;
export function setSoundOn(on: boolean) { soundOn = on; }

export function beep(freq = 440, dur = 0.07, type: OscillatorType = "square", gain = 0.04) {
  if (!soundOn) return;
  try {
    audioCtx ??= new AudioContext();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
    osc.connect(g).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + dur);
  } catch { /* audio unavailable */ }
}

export const sfx = {
  bounce: () => beep(520, 0.05),
  brick: () => beep(880, 0.06),
  eat: () => { beep(660, 0.06); setTimeout(() => beep(990, 0.07), 55); },
  move: () => beep(220, 0.03, "square", 0.02),
  rotate: () => beep(330, 0.04, "square", 0.025),
  lock: () => beep(180, 0.07, "triangle", 0.05),
  clear: () => { beep(784, 0.08); setTimeout(() => beep(1175, 0.1), 70); },
  jump: () => beep(440, 0.09, "sine", 0.05),
  merge: (v: number) => beep(300 + Math.min(v, 2048) / 4, 0.08, "triangle", 0.05),
  over: () => { beep(392, 0.14, "triangle", 0.06); setTimeout(() => beep(262, 0.22, "triangle", 0.06), 150); },
  win: () => { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.14, "triangle", 0.06), i * 110)); },
  sonar: () => { beep(1240, 0.35, "sine", 0.05); setTimeout(() => beep(830, 0.3, "sine", 0.03), 90); },
  thud: () => beep(110, 0.09, "triangle", 0.06),
  star: () => { beep(1319, 0.08, "sine", 0.05); setTimeout(() => beep(1760, 0.12, "sine", 0.05), 60); },
  fling: () => beep(300, 0.16, "sawtooth", 0.03),
  glitch: () => { [1400, 300, 1900, 500].forEach((f, i) => setTimeout(() => beep(f, 0.05, "square", 0.035), i * 45)); },
  kick: () => beep(92, 0.13, "sine", 0.1),
  hat: () => beep(6200, 0.03, "square", 0.012),
  bass: (f: number) => beep(f, 0.16, "triangle", 0.055),
  split: () => { beep(500, 0.08, "sine", 0.05); setTimeout(() => beep(750, 0.08, "sine", 0.05), 60); },
  mergeBack: () => { beep(750, 0.08, "sine", 0.05); setTimeout(() => beep(500, 0.1, "sine", 0.05), 60); },
  fold: () => { beep(392, 0.1, "triangle", 0.05); setTimeout(() => beep(587, 0.12, "triangle", 0.05), 80); },
  steal: () => { beep(1047, 0.07, "sine", 0.05); setTimeout(() => beep(784, 0.1, "sine", 0.05), 70); },
  door: () => { beep(262, 0.14, "triangle", 0.06); setTimeout(() => beep(523, 0.14, "triangle", 0.05), 110); },
  magnet: () => beep(196, 0.16, "sawtooth", 0.035),
  splash: () => { beep(300, 0.12, "sine", 0.05); setTimeout(() => beep(180, 0.16, "sine", 0.045), 70); },
  gust: () => beep(523, 0.22, "sine", 0.035),
  flip: () => { beep(880, 0.08, "triangle", 0.05); setTimeout(() => beep(440, 0.12, "triangle", 0.05), 80); },
  rewind: () => { [1200, 900, 600, 400].forEach((f, i) => setTimeout(() => beep(f, 0.06, "square", 0.03), i * 55)); },
  bow: () => beep(220, 0.18, "sawtooth", 0.025),
  arrowHit: () => { beep(1568, 0.09, "sine", 0.055); setTimeout(() => beep(2093, 0.14, "sine", 0.05), 70); },
  shoot: () => beep(1180, 0.05, "square", 0.028),
  boom: () => { beep(90, 0.22, "sawtooth", 0.07); setTimeout(() => beep(55, 0.28, "triangle", 0.07), 60); },
  groan: () => beep(98, 0.3, "sawtooth", 0.04),
};

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
