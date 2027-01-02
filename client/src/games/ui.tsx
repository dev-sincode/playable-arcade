import { useRef, type CSSProperties, type ReactNode } from "react";
import { Play, RotateCcw } from "lucide-react";

/* Each cabinet keeps the same lobby, but its in-game chrome (overlay, HUD,
   pad buttons) is dressed in that game's own visual style. */
export type GameTheme =
  | "neon" | "pixel" | "flat" | "nokia" | "pastel" | "ink" | "minimal"
  | "watercolour" | "mono" | "doodle" | "glitch" | "synthwave" | "ghost"
  | "paper" | "comic" | "blueprint" | "tide" | "noir" | "sky" | "daynight"
  | "vhs" | "archery" | "vector" | "horror";

interface ThemeSpec {
  overlay: string;          // overlay container classes (bg etc.)
  title: string;            // title classes
  titleStyle?: (accent: string) => CSSProperties;
  sub: string;
  button: string;
  buttonStyle?: (accent: string) => CSSProperties;
  hudBox: string;
  hudLabel: string;
  hudValue: string;         // extra classes for the value (font etc.)
  hudDefault: string;       // default value colour
  pad: string;
}

const THEMES: Record<GameTheme, ThemeSpec> = {
  neon: {
    overlay: "bg-[#07071a]/78 backdrop-blur-[2px]",
    title: "font-display text-2xl font-black tracking-wide text-white sm:text-3xl",
    titleStyle: (a) => ({ textShadow: `0 0 24px ${a}` }),
    sub: "text-[#c9c6ee]",
    button: "rounded-full font-display text-sm font-bold text-[#07071a]",
    buttonStyle: (a) => ({ background: a, boxShadow: `0 0 28px ${a}88` }),
    hudBox: "rounded-xl border border-[#2c2c57] bg-[#0d0d26]",
    hudLabel: "text-[#9a97c3]", hudValue: "led text-xl font-bold", hudDefault: "#f4f2ff",
    pad: "rounded-2xl border border-[#2c2c57] bg-[#1b1b3d] text-[#f4f2ff] shadow-[0_4px_0_#0d0d26]",
  },
  pixel: {
    overlay: "bg-black/82",
    title: "font-pixel text-lg leading-relaxed text-[#ffec27] sm:text-2xl",
    titleStyle: () => ({ textShadow: "4px 4px 0 #ff004d" }),
    sub: "font-pixel text-[10px] leading-loose text-[#c2c3c7] sm:text-[11px]",
    button: "rounded-none border-4 border-black font-pixel text-[11px] text-black shadow-[5px_5px_0_#ff004d]",
    buttonStyle: () => ({ background: "#00e436" }),
    hudBox: "rounded-none border-[3px] border-[#5f574f] bg-black",
    hudLabel: "font-pixel text-[8px] text-[#83769c]", hudValue: "font-pixel text-sm text-[#ffec27]", hudDefault: "#fff1e8",
    pad: "rounded-none border-[3px] border-black bg-[#29adff] text-black shadow-[4px_4px_0_#000]",
  },
  flat: {
    overlay: "bg-[#fafaf8]/88 backdrop-blur-[2px]",
    title: "text-3xl font-extrabold tracking-tight text-[#1f2937] sm:text-4xl",
    sub: "text-[#6b7280]",
    button: "rounded-xl text-sm font-bold text-white",
    buttonStyle: () => ({ background: "#111827" }),
    hudBox: "rounded-xl border border-[#e5e7eb] bg-white",
    hudLabel: "text-[#9ca3af]", hudValue: "text-xl font-extrabold tabular-nums", hudDefault: "#1f2937",
    pad: "rounded-xl border border-[#e5e7eb] bg-white text-[#1f2937] shadow-[0_2px_0_#e5e7eb]",
  },
  nokia: {
    overlay: "bg-[#c7f0d8]/92",
    title: "font-lcd text-3xl font-bold tracking-widest text-[#22301f] sm:text-4xl",
    sub: "font-lcd text-lg leading-tight text-[#43523d]",
    button: "rounded-lg border-2 border-[#22301f] font-lcd text-2xl font-bold tracking-wider text-[#c7f0d8] shadow-[3px_3px_0_#22301f]",
    buttonStyle: () => ({ background: "#43523d" }),
    hudBox: "rounded-lg border-2 border-[#43523d]/50 bg-[#c7f0d8]",
    hudLabel: "font-lcd text-sm tracking-widest text-[#5b7052]", hudValue: "font-lcd text-xl font-bold leading-none", hudDefault: "#22301f",
    pad: "rounded-full border-2 border-[#22301f] bg-[#43523d] text-[#c7f0d8] shadow-[3px_3px_0_rgba(0,0,0,0.45)]",
  },
  pastel: {
    overlay: "bg-[#fff7ed]/85 backdrop-blur-[2px]",
    title: "font-soft text-3xl font-bold tracking-tight text-[#9d4edd] sm:text-4xl",
    sub: "font-soft font-semibold text-[#8a6d8f]",
    button: "rounded-full font-soft text-base font-bold text-white shadow-[0_6px_16px_rgba(244,114,182,0.45)]",
    buttonStyle: () => ({ background: "linear-gradient(135deg,#f9a8d4,#c084fc)" }),
    hudBox: "rounded-3xl border-2 border-[#fbcfe8] bg-[#fff7ed]",
    hudLabel: "font-soft text-[#c084a8]", hudValue: "font-soft text-xl font-bold", hudDefault: "#7c3a5e",
    pad: "rounded-3xl border-2 border-[#fbcfe8] bg-[#fdf2f8] text-[#9d4edd] shadow-[0_4px_0_#fbcfe8]",
  },
  ink: {
    overlay: "bg-black/88",
    title: "text-3xl font-black tracking-[0.22em] text-white sm:text-4xl",
    sub: "text-[#a3a3a3]",
    button: "rounded-none border-2 border-white text-sm font-black tracking-[0.18em] text-black",
    buttonStyle: () => ({ background: "#ffffff" }),
    hudBox: "rounded-none border border-white/35 bg-black",
    hudLabel: "text-[#8a8a8a]", hudValue: "led text-xl font-bold", hudDefault: "#ffffff",
    pad: "rounded-none border border-white/50 bg-black text-white shadow-[4px_4px_0_rgba(255,255,255,0.35)]",
  },
  minimal: {
    overlay: "bg-[#0b1020]/86 backdrop-blur-[2px]",
    title: "text-2xl font-light tracking-[0.34em] text-white sm:text-3xl",
    sub: "font-light leading-relaxed text-[#94a3b8]",
    button: "rounded-full border border-white/70 text-sm font-medium tracking-[0.2em] text-white",
    buttonStyle: () => ({ background: "transparent" }),
    hudBox: "rounded-full border border-white/15 bg-[#0b1020]",
    hudLabel: "text-[#64748b]", hudValue: "text-xl font-light tabular-nums", hudDefault: "#f8fafc",
    pad: "rounded-full border border-white/25 bg-transparent text-white",
  },
  watercolour: {
    overlay: "bg-[#1d1836]/72 backdrop-blur-[2px]",
    title: "font-hand text-4xl font-bold leading-none text-[#fde9c8] sm:text-5xl",
    titleStyle: () => ({ textShadow: "0 2px 18px rgba(251,191,36,0.55)" }),
    sub: "text-[#e8dcc4]",
    button: "rounded-[46%_54%_52%_48%/58%_46%_54%_42%] font-hand text-xl font-bold text-[#3a2410] shadow-[0_0_26px_rgba(251,191,36,0.5)]",
    buttonStyle: () => ({ background: "radial-gradient(circle at 40% 35%,#fde68a,#f59e0b)" }),
    hudBox: "rounded-[42%_58%_55%_45%/60%_45%_55%_40%] border border-[#f59e0b]/35 bg-[#241d42]/90",
    hudLabel: "text-[#c9b48a]", hudValue: "font-hand text-xl font-bold leading-none", hudDefault: "#fde9c8",
    pad: "rounded-[46%_54%_52%_48%/58%_46%_54%_42%] border border-[#f59e0b]/40 bg-[#241d42] text-[#fde9c8]",
  },
  mono: {
    overlay: "bg-[linear-gradient(90deg,rgba(250,250,248,0.94)_0_50%,rgba(10,10,10,0.94)_50%_100%)]",
    title: "text-3xl font-black tracking-[0.14em] text-white mix-blend-difference sm:text-4xl",
    sub: "font-semibold text-white mix-blend-difference",
    button: "rounded-none border-[3px] border-[#111] text-sm font-black tracking-[0.14em] text-[#fafaf8]",
    buttonStyle: () => ({ background: "#111111", boxShadow: "6px 6px 0 rgba(128,128,128,0.55)" }),
    hudBox: "rounded-none border-2 border-[#111] bg-[#fafaf8]",
    hudLabel: "text-[#777]", hudValue: "led text-xl font-black", hudDefault: "#111111",
    pad: "rounded-none border-2 border-[#111] bg-[#fafaf8] text-[#111] shadow-[4px_4px_0_#111]",
  },
  doodle: {
    overlay: "bg-[#f7f3e8]/90",
    title: "font-hand text-4xl font-bold leading-none text-[#2b2b2b] sm:text-5xl",
    sub: "font-hand text-lg leading-tight text-[#5a5348]",
    button: "rounded-[255px_15px_225px_15px/15px_225px_15px_255px] border-[3px] border-[#2b2b2b] font-hand text-xl font-bold text-[#2b2b2b] shadow-[3px_3px_0_#2b2b2b]",
    buttonStyle: () => ({ background: "#fde68a" }),
    hudBox: "rounded-[225px_15px_255px_15px/15px_255px_15px_225px] border-2 border-[#2b2b2b]/70 bg-[#f7f3e8]",
    hudLabel: "font-hand text-base text-[#8a7f6d]", hudValue: "font-hand text-base font-bold leading-none", hudDefault: "#2b2b2b",
    pad: "rounded-[255px_15px_225px_15px/15px_225px_15px_255px] border-[3px] border-[#2b2b2b] bg-[#f7f3e8] text-[#2b2b2b] shadow-[3px_3px_0_#2b2b2b]",
  },
  glitch: {
    overlay: "bg-[#050a05]/84",
    title: "font-pixel text-base leading-relaxed text-[#a3e635] sm:text-xl",
    titleStyle: () => ({ textShadow: "3px 0 0 #f0f, -3px 0 0 #0ff" }),
    sub: "font-lcd text-lg leading-tight text-[#86efac]",
    button: "rounded-none border-2 border-[#a3e635] font-pixel text-[10px] text-[#052e05] shadow-[4px_0_0_#f0f,-4px_0_0_#0ff]",
    buttonStyle: () => ({ background: "#a3e635" }),
    hudBox: "rounded-none border border-[#a3e635]/50 bg-[#050a05]",
    hudLabel: "font-lcd text-sm tracking-widest text-[#4d7c0f]", hudValue: "font-lcd text-xl font-bold leading-none", hudDefault: "#d9f99d",
    pad: "rounded-none border-2 border-[#a3e635]/70 bg-[#0a140a] text-[#a3e635] shadow-[3px_0_0_rgba(255,0,255,0.5),-3px_0_0_rgba(0,255,255,0.5)]",
  },
  synthwave: {
    overlay: "bg-[#1b0533]/78 backdrop-blur-[2px]",
    title: "font-display text-2xl font-black italic tracking-wide text-[#f0abfc] sm:text-3xl",
    titleStyle: () => ({ textShadow: "0 0 18px #e879f9, 0 0 42px #7c3aed" }),
    sub: "text-[#f5d0fe]",
    button: "rounded-full font-display text-sm font-bold italic text-white",
    buttonStyle: () => ({
      background: "linear-gradient(90deg,#ec4899,#8b5cf6,#06b6d4)",
      boxShadow: "0 0 26px rgba(236,72,153,0.65)",
    }),
    hudBox: "rounded-xl border border-fuchsia-400/40 bg-[#1b0533]",
    hudLabel: "text-[#c084fc]", hudValue: "led text-xl font-bold italic", hudDefault: "#fdf4ff",
    pad: "rounded-2xl border border-fuchsia-400/50 bg-[#2a0a4a] text-[#f5d0fe] shadow-[0_4px_0_#701a75,0_0_18px_rgba(217,70,239,0.35)]",
  },
  ghost: {
    overlay: "bg-[#fdf4ff]/78 backdrop-blur-[3px]",
    title: "font-soft text-3xl font-bold tracking-tight text-[#7c6bb3] sm:text-4xl",
    sub: "font-soft font-semibold text-[#8b7fb8]",
    button: "rounded-full font-soft text-base font-bold text-white shadow-[0_8px_20px_rgba(167,139,250,0.5)]",
    buttonStyle: () => ({ background: "linear-gradient(135deg,#c4b5fd,#f9a8d4)" }),
    hudBox: "rounded-3xl border-2 border-[#e9d5ff] bg-white/80",
    hudLabel: "font-soft text-[#b39ddb]", hudValue: "font-soft text-xl font-bold", hudDefault: "#6d5ba8",
    pad: "rounded-3xl border-2 border-[#e9d5ff] bg-white/85 text-[#7c6bb3] shadow-[0_4px_0_#e9d5ff]",
  },
  paper: {
    overlay: "bg-[#f6efdd]/90",
    title: "font-mincho text-3xl font-extrabold tracking-[0.12em] text-[#8c2f1b] sm:text-4xl",
    sub: "text-[#6b5a43]",
    button: "rounded-sm border-2 border-[#8c2f1b] font-mincho text-base font-bold tracking-widest text-[#f6efdd] shadow-[4px_4px_0_rgba(140,47,27,0.35)]",
    buttonStyle: () => ({ background: "#c0392b" }),
    hudBox: "rounded-sm border border-[#d8c9a3] bg-[#fbf6e9]",
    hudLabel: "text-[#a08c5f]", hudValue: "font-mincho text-xl font-bold", hudDefault: "#5a4632",
    pad: "rounded-sm border-2 border-[#8c2f1b]/60 bg-[#fbf6e9] text-[#8c2f1b] shadow-[3px_3px_0_rgba(140,47,27,0.35)]",
  },
  comic: {
    overlay: "bg-[#ffef5e]/88",
    title: "font-comic text-4xl tracking-wide text-[#111] sm:text-5xl",
    titleStyle: () => ({ textShadow: "3px 3px 0 #ff3b6b" }),
    sub: "font-semibold text-[#333]",
    button: "rounded-lg border-[3px] border-black font-comic text-xl tracking-wider text-white shadow-[5px_5px_0_#111]",
    buttonStyle: () => ({ background: "#ff3b6b" }),
    hudBox: "rounded-lg border-[3px] border-black bg-white shadow-[3px_3px_0_#111]",
    hudLabel: "text-[#777]", hudValue: "font-comic text-2xl leading-none", hudDefault: "#111111",
    pad: "rounded-lg border-[3px] border-black bg-[#3ec6e0] text-black shadow-[4px_4px_0_#111]",
  },
  blueprint: {
    overlay: "bg-[#0a2a52]/88",
    title: "text-2xl font-bold tracking-[0.28em] text-[#bfe3ff] sm:text-3xl",
    sub: "text-[#8fb8dd]",
    button: "rounded-none border-2 border-dashed border-[#7cc4ff] text-sm font-bold tracking-[0.2em] text-[#eaf6ff]",
    buttonStyle: () => ({ background: "rgba(20,80,150,0.65)" }),
    hudBox: "rounded-none border border-[#2f6db3] bg-[#0a2a52]",
    hudLabel: "text-[#5f93c4]", hudValue: "led text-xl font-bold", hudDefault: "#eaf6ff",
    pad: "rounded-none border border-[#7cc4ff]/70 bg-[#0e3565] text-[#bfe3ff] shadow-[3px_3px_0_rgba(0,0,0,0.4)]",
  },
  tide: {
    overlay: "bg-[#e8f2ef]/86 backdrop-blur-[2px]",
    title: "font-mincho text-3xl font-extrabold tracking-[0.18em] text-[#12456b] sm:text-4xl",
    sub: "text-[#3d6474]",
    button: "rounded-full font-mincho text-base font-bold tracking-widest text-[#eaf6f2] shadow-[0_6px_18px_rgba(18,69,107,0.4)]",
    buttonStyle: () => ({ background: "linear-gradient(135deg,#1a6f8e,#12456b)" }),
    hudBox: "rounded-2xl border border-[#b7d8d2] bg-[#f4faf7]",
    hudLabel: "text-[#7fa8a0]", hudValue: "font-mincho text-xl font-bold", hudDefault: "#12456b",
    pad: "rounded-2xl border-2 border-[#1a6f8e]/50 bg-[#e8f2ef] text-[#12456b] shadow-[0_4px_0_#b7d8d2]",
  },
  noir: {
    overlay: "bg-black/82",
    title: "font-cinzel text-3xl font-extrabold tracking-[0.24em] text-[#f5c86b] sm:text-4xl",
    titleStyle: () => ({ textShadow: "0 0 26px rgba(245,200,107,0.6)" }),
    sub: "text-[#cfc4a5]",
    button: "rounded-none border border-[#f5c86b] font-cinzel text-sm font-bold tracking-[0.24em] text-black",
    buttonStyle: () => ({ background: "#f5c86b" }),
    hudBox: "rounded-none border border-[#f5c86b]/40 bg-black",
    hudLabel: "text-[#8a7a52]", hudValue: "font-cinzel text-xl font-bold", hudDefault: "#f5e3b3",
    pad: "rounded-none border border-[#f5c86b]/60 bg-[#141008] text-[#f5c86b] shadow-[3px_3px_0_rgba(245,200,107,0.25)]",
  },
  sky: {
    overlay: "bg-[#eaf6ff]/78 backdrop-blur-[3px]",
    title: "font-soft text-3xl font-bold tracking-tight text-[#1d6fb8] sm:text-4xl",
    sub: "font-soft font-semibold text-[#4a7fa5]",
    button: "rounded-full font-soft text-base font-bold text-white shadow-[0_8px_20px_rgba(56,150,220,0.45)]",
    buttonStyle: () => ({ background: "linear-gradient(135deg,#38bdf8,#2563eb)" }),
    hudBox: "rounded-3xl border-2 border-[#bae6fd] bg-white/85",
    hudLabel: "font-soft text-[#7fb6d9]", hudValue: "font-soft text-xl font-bold", hudDefault: "#155e8a",
    pad: "rounded-3xl border-2 border-[#bae6fd] bg-white/90 text-[#1d6fb8] shadow-[0_4px_0_#bae6fd]",
  },
  daynight: {
    overlay: "bg-[linear-gradient(105deg,rgba(255,236,200,0.92)_0_50%,rgba(13,16,48,0.92)_50%_100%)]",
    title: "font-display text-2xl font-black tracking-wide text-white mix-blend-difference sm:text-3xl",
    sub: "font-semibold text-white mix-blend-difference",
    button: "rounded-full font-display text-sm font-bold text-[#14142e]",
    buttonStyle: () => ({ background: "linear-gradient(90deg,#fbbf24,#818cf8)", boxShadow: "0 0 24px rgba(129,140,248,0.55)" }),
    hudBox: "rounded-xl border border-[#45457f] bg-[#14142e]",
    hudLabel: "text-[#9a97c3]", hudValue: "led text-xl font-bold", hudDefault: "#f4f2ff",
    pad: "rounded-2xl border border-[#45457f] bg-[#1b1b3d] text-[#f4f2ff] shadow-[0_4px_0_#0d0d26]",
  },
  vhs: {
    overlay: "bg-[#0d1420]/84",
    title: "font-lcd text-4xl font-bold tracking-[0.14em] text-[#e8f4ff] sm:text-5xl",
    titleStyle: () => ({ textShadow: "3px 0 0 rgba(255,60,90,0.75), -3px 0 0 rgba(60,200,255,0.75)" }),
    sub: "font-lcd text-lg leading-tight text-[#a8c4dc]",
    button: "rounded-sm border-2 border-[#e8f4ff] font-lcd text-2xl font-bold tracking-widest text-[#0d1420]",
    buttonStyle: () => ({ background: "#e8f4ff" }),
    hudBox: "rounded-sm border border-[#3a5878] bg-[#0d1420]",
    hudLabel: "font-lcd text-sm tracking-widest text-[#6b8cae]", hudValue: "font-lcd text-xl font-bold leading-none", hudDefault: "#e8f4ff",
    pad: "rounded-sm border-2 border-[#3a5878] bg-[#16222f] text-[#e8f4ff] shadow-[3px_3px_0_rgba(0,0,0,0.5)]",
  },
  archery: {
    overlay: "bg-[#f3e5c3]/90",
    title: "font-cinzel text-3xl font-extrabold tracking-[0.14em] text-[#5a3a1a] sm:text-4xl",
    sub: "text-[#7a5c38]",
    button: "rounded-md border-2 border-[#5a3a1a] font-cinzel text-base font-bold tracking-widest text-[#f3e5c3] shadow-[4px_4px_0_rgba(90,58,26,0.4)]",
    buttonStyle: () => ({ background: "#7a4a21" }),
    hudBox: "rounded-md border border-[#d9bd8a] bg-[#faf0d7]",
    hudLabel: "text-[#a98a58]", hudValue: "font-cinzel text-xl font-bold", hudDefault: "#5a3a1a",
    pad: "rounded-md border-2 border-[#7a4a21]/70 bg-[#faf0d7] text-[#5a3a1a] shadow-[3px_3px_0_rgba(90,58,26,0.35)]",
  },
  vector: {
    overlay: "bg-black/84",
    title: "font-lcd text-4xl font-bold tracking-[0.2em] text-[#4ade80] sm:text-5xl",
    titleStyle: () => ({ textShadow: "0 0 18px rgba(74,222,128,0.8)" }),
    sub: "font-lcd text-lg leading-tight text-[#86c79a]",
    button: "rounded-none border-2 border-[#4ade80] font-lcd text-2xl font-bold tracking-widest text-black shadow-[0_0_20px_rgba(74,222,128,0.5)]",
    buttonStyle: () => ({ background: "#4ade80" }),
    hudBox: "rounded-none border border-[#166534] bg-black",
    hudLabel: "font-lcd text-sm tracking-widest text-[#3f7a52]", hudValue: "font-lcd text-xl font-bold leading-none", hudDefault: "#bbf7d0",
    pad: "rounded-none border-2 border-[#4ade80]/70 bg-[#04140a] text-[#4ade80] shadow-[0_0_14px_rgba(74,222,128,0.3)]",
  },
  horror: {
    overlay: "bg-[#0a0f0a]/86",
    title: "font-type text-3xl tracking-[0.1em] text-[#c8d6b8] sm:text-4xl",
    titleStyle: () => ({ textShadow: "0 0 22px rgba(120,180,90,0.45)" }),
    sub: "font-type text-[#93a583]",
    button: "rounded-sm border border-[#7a9a5c] font-type text-base tracking-widest text-[#0a0f0a]",
    buttonStyle: () => ({ background: "#a3b86b" }),
    hudBox: "rounded-sm border border-[#33402a] bg-[#0d130c]",
    hudLabel: "font-type text-[#6b7d5c]", hudValue: "font-type text-xl", hudDefault: "#d6e2c4",
    pad: "rounded-sm border border-[#4a5c3a] bg-[#141c11] text-[#c8d6b8] shadow-[3px_3px_0_rgba(0,0,0,0.6)]",
  },
};

export function Overlay({ title, sub, actionLabel, onAction, accent, theme = "neon" }: {
  title: string; sub?: string; actionLabel: string; onAction: () => void; accent: string; theme?: GameTheme;
}) {
  const t = THEMES[theme];
  return (
    <div className={`game-overlay absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 overflow-y-auto px-5 py-2 text-center ${t.overlay}`}>
      <p className={t.title} style={t.titleStyle?.(accent)}>{title}</p>
      {sub && <p className={`w-full max-w-[420px] text-[13px] leading-snug sm:text-sm ${t.sub}`}>{sub}</p>}
      <button type="button" onClick={onAction}
        className={`mt-1 inline-flex min-h-[52px] shrink-0 touch-manipulation items-center gap-2 px-7 py-2.5 transition active:scale-95 ${t.button}`}
        style={t.buttonStyle?.(accent)}>
        {actionLabel.toLowerCase().includes("again") || actionLabel.toLowerCase().includes("restart")
          ? <RotateCcw size={17} /> : <Play size={17} />}
        {actionLabel}
      </button>
    </div>
  );
}

export function PadButton({ label, onPress, children, wide, theme = "neon" }: {
  label: string; onPress: () => void; children: ReactNode; wide?: boolean; theme?: GameTheme;
}) {
  const lastPointer = useRef(0);
  return (
    <button type="button" aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        lastPointer.current = performance.now();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
        onPress();
      }}
      onClick={() => {
        // Keyboard / assistive activation only; pointer presses already fired.
        if (performance.now() - lastPointer.current > 600) onPress();
      }}
      onContextMenu={(e) => e.preventDefault()}
      className={`pad-btn flex h-14 ${wide ? "flex-[1.6]" : "flex-1"} touch-none select-none items-center justify-center transition active:translate-y-0.5 active:shadow-none ${THEMES[theme].pad}`}>
      {children}
    </button>
  );
}

/* Press-and-hold pad button for steering / charging. */
export function HoldButton({ label, onHold, children, wide, theme = "neon" }: {
  label: string; onHold: (held: boolean) => void; children: ReactNode; wide?: boolean; theme?: GameTheme;
}) {
  const held = useRef(false);
  const release = () => { if (held.current) { held.current = false; onHold(false); } };
  return (
    <button type="button" aria-label={label}
      onPointerDown={(e) => {
        e.preventDefault();
        // Capture so sliding a thumb off the button doesn't drop the hold,
        // and a second finger can press another button at the same time.
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
        held.current = true; onHold(true);
      }}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
      className={`pad-btn flex h-14 ${wide ? "flex-[1.6]" : "flex-1"} touch-none select-none items-center justify-center transition active:translate-y-0.5 active:shadow-none ${THEMES[theme].pad}`}>
      {children}
    </button>
  );
}

export function Hud({ items, theme = "neon" }: {
  items: { label: string; value: string | number; color?: string }[]; theme?: GameTheme;
}) {
  const t = THEMES[theme];
  return (
    <div className="game-hud flex flex-wrap items-stretch justify-center gap-2">
      {items.map((it) => (
        <div key={it.label} className={`min-w-0 flex-1 basis-0 px-1 py-1.5 text-center sm:flex-none sm:basis-auto sm:px-5 ${t.hudBox}`}>
          <div className={`truncate whitespace-nowrap text-[10px] font-semibold tracking-[0.1em] ${t.hudLabel}`}>{it.label}</div>
          <div className={`${t.hudValue} whitespace-nowrap leading-tight`} style={{ color: it.color ?? t.hudDefault }}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}
