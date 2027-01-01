import type { CSSProperties, ReactNode } from "react";
import { Play, RotateCcw } from "lucide-react";

/* Each cabinet keeps the same lobby, but its in-game chrome (overlay, HUD,
   pad buttons) is dressed in that game's own visual style. */
export type GameTheme =
  | "neon" | "pixel" | "flat" | "nokia" | "pastel" | "ink" | "minimal"
  | "watercolour" | "mono" | "doodle" | "glitch" | "synthwave" | "ghost";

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
};

export function Overlay({ title, sub, actionLabel, onAction, accent, theme = "neon" }: {
  title: string; sub?: string; actionLabel: string; onAction: () => void; accent: string; theme?: GameTheme;
}) {
  const t = THEMES[theme];
  return (
    <div className={`absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 overflow-y-auto px-5 py-2 text-center ${t.overlay}`}>
      <p className={t.title} style={t.titleStyle?.(accent)}>{title}</p>
      {sub && <p className={`w-full max-w-[420px] text-[13px] leading-snug sm:text-sm ${t.sub}`}>{sub}</p>}
      <button type="button" onClick={onAction}
        className={`mt-1 inline-flex shrink-0 items-center gap-2 px-6 py-2 transition active:scale-95 ${t.button}`}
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
  return (
    <button type="button" aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); onPress(); }}
      className={`flex h-14 ${wide ? "flex-[1.6]" : "flex-1"} items-center justify-center transition active:translate-y-0.5 active:shadow-none ${THEMES[theme].pad}`}>
      {children}
    </button>
  );
}

export function Hud({ items, theme = "neon" }: {
  items: { label: string; value: string | number; color?: string }[]; theme?: GameTheme;
}) {
  const t = THEMES[theme];
  return (
    <div className="flex items-stretch justify-center gap-2">
      {items.map((it) => (
        <div key={it.label} className={`min-w-0 flex-1 px-2 py-1.5 text-center sm:flex-none sm:px-5 ${t.hudBox}`}>
          <div className={`whitespace-nowrap text-[10px] font-semibold tracking-[0.14em] ${t.hudLabel}`}>{it.label}</div>
          <div className={`${t.hudValue} whitespace-nowrap leading-tight`} style={{ color: it.color ?? t.hudDefault }}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}
