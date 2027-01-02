import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Ghost } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;
const TRACK = 2750;
const SPEED = 258;
interface Sample { t: number; x: number; y: number }
interface GhostData { samples: Sample[]; time: number; level: number }

// ground segments [start, end, topY]; gaps between them are pits
const SEGMENTS: [number, number, number][] = [
  [-80, 520, 292], [620, 1020, 292], [1120, 1420, 252], [1520, 1900, 292],
  [2010, 2280, 258], [2380, TRACK + 160, 292],
];
const SPIKES = [820, 1260, 1680, 2140, 2540];
const STORE_KEY = "playable-arcade-time-ghost";

function groundAt(x: number): number | null {
  for (const [a, b, y] of SEGMENTS) if (x >= a && x <= b) return y;
  return null;
}
function loadGhost(): GhostData | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GhostData;
    if (!Array.isArray(parsed.samples) || typeof parsed.time !== "number") return null;
    return parsed;
  } catch { return null; }
}
function saveGhost(g: GhostData) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(g)); } catch { /* storage unavailable */ }
}

export function TimeGhost({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "finished">("ready");
  const [hud, setHud] = useState({ time: "0.00", ghost: "—", delta: "" });
  const [result, setResult] = useState("");
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const ghostRef = useRef<GhostData | null>(loadGhost());
  const st = useRef({
    x: 40, y: 292, vy: 0, jumps: 0, time: 0, penalty: 0,
    samples: [] as Sample[], sampleIn: 0, safeX: 40, falls: 0, finished: false,
  });

  const ghostScale = () => 1 + (ghostRef.current?.level ?? 0) * 0.045;

  const start = useCallback(() => {
    const s = st.current;
    s.x = 40; s.y = 292; s.vy = 0; s.jumps = 0; s.time = 0; s.penalty = 0;
    s.samples = []; s.sampleIn = 0; s.safeX = 40; s.falls = 0; s.finished = false;
    reported.current = false;
    setResult("");
    setHud({ time: "0.00", ghost: ghostRef.current ? `${(ghostRef.current.time / ghostScale()).toFixed(2)}s` : "none yet", delta: "" });
    setPhase("playing");
  }, []);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.jumps < 2) {
      s.vy = s.jumps === 0 ? -720 : -600;
      s.jumps += 1; sfx.jump();
    }
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const ghostPos = (t: number): { x: number; y: number } | null => {
      const g = ghostRef.current;
      if (!g || g.samples.length === 0) return null;
      const gt = t * ghostScale();
      const samples = g.samples;
      if (gt >= g.time) {
        const lastS = samples[samples.length - 1];
        return lastS ? { x: lastS.x, y: lastS.y } : null;
      }
      let lo = 0, hi = samples.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if ((samples[mid]?.t ?? 0) < gt) lo = mid + 1; else hi = mid;
      }
      const b = samples[lo];
      const a = samples[Math.max(0, lo - 1)];
      if (!a || !b) return b ? { x: b.x, y: b.y } : null;
      const span = Math.max(0.001, b.t - a.t);
      const f = Math.min(1, Math.max(0, (gt - a.t) / span));
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    };

    const drawRunner = (sx: number, y: number, color: string, alpha: number, dist: number, ghostly = false) => {
      const bob = Math.sin(dist / 22) * 2.5;
      ctx.globalAlpha = alpha;
      if (ghostly) {
        // translucent sheet-ghost with a wavy hem instead of legs
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(sx - 16, y - 6 + bob);
        ctx.lineTo(sx - 16, y - 30 + bob);
        ctx.quadraticCurveTo(sx - 16, y - 48 + bob, sx, y - 48 + bob);
        ctx.quadraticCurveTo(sx + 16, y - 48 + bob, sx + 16, y - 30 + bob);
        ctx.lineTo(sx + 16, y - 6 + bob);
        for (let i = 0; i < 4; i++) {
          const hx = sx + 16 - i * 8;
          ctx.quadraticCurveTo(hx - 4, y + 3 + bob + Math.sin(dist / 16 + i) * 2, hx - 8, y - 6 + bob);
        }
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = "#6d5ba8";
        ctx.beginPath(); ctx.arc(sx + 3, y - 32 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 11, y - 32 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(249,168,212,0.8)";
        ctx.beginPath(); ctx.arc(sx - 1, y - 26 + bob, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sx + 14, y - 26 + bob, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = color;
      roundRect(ctx, sx - 15, y - 44 + bob * 0.4, 32, 44, 14); ctx.fill();
      ctx.fillStyle = "#fff7ed";
      ctx.beginPath(); ctx.arc(sx + 4, y - 32 + bob * 0.4, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#4a3a75";
      ctx.beginPath(); ctx.arc(sx + 7.5, y - 33 + bob * 0.4, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(249,168,212,0.85)";
      ctx.beginPath(); ctx.arc(sx + 1, y - 27.5 + bob * 0.4, 3, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.lineCap = "round";
      const run = Math.sin(dist / 13) * 9;
      ctx.beginPath(); ctx.moveTo(sx - 5, y - 2); ctx.lineTo(sx - 5 + run, y + 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sx + 7, y - 2); ctx.lineTo(sx + 7 - run, y + 7); ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      const s = st.current;
      const camX = Math.max(0, Math.min(TRACK - W + 220, s.x - 150));
      // pastel dawn
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#e0f2fe"); grad.addColorStop(0.5, "#fdf4ff"); grad.addColorStop(1, "#fef3c7");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // soft sun + drifting clouds
      ctx.fillStyle = "rgba(253,224,171,0.9)";
      ctx.beginPath(); ctx.arc(W - 110 - camX * 0.05, 66, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.85)";
      for (let i = 0; i < 6; i++) {
        const sx = ((i * 260 - camX * 0.25) % (W + 260) + W + 260) % (W + 260) - 130;
        const sy = 44 + ((i * 41) % 70);
        ctx.beginPath();
        ctx.ellipse(sx, sy, 42, 15, 0, 0, Math.PI * 2);
        ctx.ellipse(sx + 26, sy + 4, 30, 12, 0, 0, Math.PI * 2);
        ctx.ellipse(sx - 28, sy + 5, 26, 11, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // distant lavender hills
      ctx.fillStyle = "rgba(196,181,253,0.45)";
      for (let i = 0; i < 10; i++) {
        const wx = i * 340;
        const sx = wx - camX * 0.45;
        if (sx < -160 || sx > W + 160) continue;
        ctx.beginPath();
        ctx.ellipse(sx, 318, 150, 92 + ((i * 53) % 50), 0, Math.PI, Math.PI * 2);
        ctx.fill();
      }
      // start + finish
      for (const [wx, label, color] of [[40, "START", "#34b37a"], [TRACK, "FINISH", "#d97706"]] as const) {
        const sx = wx - camX;
        if (sx < -60 || sx > W + 60) continue;
        ctx.strokeStyle = color; ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath(); ctx.moveTo(sx, 70); ctx.lineTo(sx, 292); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color;
        ctx.font = "700 15px 'Quicksand', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(label, sx, 60);
        // checkered flag at finish
        if (label === "FINISH") {
          for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#ffffff" : "#8b7fb8";
            ctx.fillRect(sx + c * 7, 70 + r * 7, 7, 7);
          }
        }
      }
      // ground segments
      for (const [a, b, y] of SEGMENTS) {
        const sx = a - camX;
        if (sx + (b - a) < 0 || sx > W) continue;
        ctx.fillStyle = "#cdeac0";
        roundRect(ctx, sx, y, b - a, H - y + 16, 14); ctx.fill();
        ctx.fillStyle = "#a8dba8";
        ctx.fillRect(sx, y + 26, b - a, H - y);
        ctx.fillStyle = "#ffffff";
        roundRect(ctx, sx, y - 3, b - a, 8, 4); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        for (let x = Math.ceil(a / 72) * 72; x < b; x += 72) {
          ctx.beginPath(); ctx.arc(x - camX + 10, y + 16, 3.4, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(x - camX + 26, y + 16, 2.6, 0, Math.PI * 2); ctx.fill();
        }
      }
      // spikes
      for (const wx of SPIKES) {
        const gy = groundAt(wx); if (gy === null) continue;
        const sx = wx - camX;
        if (sx < -50 || sx > W + 50) continue;
        ctx.fillStyle = "#f9a8a8";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(sx + i * 15, gy);
          ctx.quadraticCurveTo(sx + i * 15 + 3, gy - 20, sx + i * 15 + 7.5, gy - 30);
          ctx.quadraticCurveTo(sx + i * 15 + 12, gy - 20, sx + i * 15 + 15, gy);
          ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = "rgba(255,255,255,0.65)";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.arc(sx + i * 15 + 7.5, gy - 24, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      // progress bar
      ctx.fillStyle = "rgba(139,127,184,0.25)";
      roundRect(ctx, 70, 16, W - 140, 9, 5); ctx.fill();
      const prog = ctx.createLinearGradient(70, 0, W - 70, 0);
      prog.addColorStop(0, "#a78bfa"); prog.addColorStop(1, "#f9a8d4");
      ctx.fillStyle = prog;
      roundRect(ctx, 70, 16, Math.max(9, (W - 140) * Math.min(1, s.x / TRACK)), 9, 5); ctx.fill();
      const gp = ghostPos(s.time + s.penalty);
      if (gp && ghostRef.current) {
        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#c4b5fd"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(70 + (W - 140) * Math.min(1, gp.x / TRACK), 20.5, 5.5, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        drawRunner(gp.x - camX, gp.y, "rgba(255,255,255,0.92)", 0.62, gp.x, true);
      }
      drawRunner(s.x - camX, s.y, "#a78bfa", 1, s.x);
    };

    const finish = () => {
      const s = st.current;
      s.finished = true;
      const total = s.time + s.penalty;
      const g = ghostRef.current;
      const ghostTarget = g ? g.time / ghostScale() : null;
      let message: string;
      let level = g?.level ?? 0;
      if (!g) {
        message = `First run banked: ${total.toFixed(2)}s. Your ghost is saved — now beat yourself.`;
        ghostRef.current = { samples: s.samples, time: total, level: 0 };
        saveGhost(ghostRef.current);
      } else if (ghostTarget !== null && total < ghostTarget) {
        level = (g.level ?? 0) + 1;
        message = `You beat your ghost (${ghostTarget.toFixed(2)}s) with ${total.toFixed(2)}s! Ghost level ${level} unlocked — it now runs ${(level * 4.5).toFixed(1)}% faster.`;
        ghostRef.current = { samples: s.samples, time: total, level };
        saveGhost(ghostRef.current);
        sfx.win();
      } else {
        message = `Finished in ${total.toFixed(2)}s — your ghost's ${ghostTarget?.toFixed(2)}s still stands. Run it again.`;
      }
      const score = Math.max(100, Math.round(4200 - total * 175)) + level * 300;
      setResult(message);
      setPhase("finished");
      if (!reported.current) {
        reported.current = true;
        onScore(score, `${total.toFixed(2)}s · ghost level ${level}`);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time += dt;
      s.x += SPEED * dt;
      s.vy += 2050 * dt;
      s.y += s.vy * dt;
      const gy = groundAt(s.x);
      if (gy !== null && s.y >= gy) {
        s.y = gy; s.vy = 0; s.jumps = 0;
        if (groundAt(s.x - 46) !== null) s.safeX = s.x - 30;
      }
      // spikes / pits → back to last safe ground with a time penalty
      const onSpike = SPIKES.some((wx) => s.x > wx - 4 && s.x < wx + 46 && gy !== null && s.y > gy - 16);
      if (s.y > H + 26 || onSpike) {
        s.falls += 1;
        s.penalty += 1;
        s.x = Math.max(40, s.safeX);
        s.y = groundAt(s.x) ?? 292;
        s.vy = 0; s.jumps = 0;
        sfx.thud();
      }
      s.sampleIn -= dt;
      if (s.sampleIn <= 0) {
        s.samples.push({ t: s.time + s.penalty, x: s.x, y: s.y });
        s.sampleIn = 0.05;
      }
      const total = s.time + s.penalty;
      const gp = ghostPos(total);
      setHud({
        time: total.toFixed(2),
        ghost: ghostRef.current ? `${(ghostRef.current.time / ghostScale()).toFixed(2)}s` : "none yet",
        delta: gp ? (s.x >= gp.x ? `ahead by ${Math.round((s.x - gp.x) / SPEED * 100) / 100}s` : `behind by ${Math.round((gp.x - s.x) / SPEED * 100) / 100}s`) : "",
      });
      if (s.x >= TRACK && !s.finished) finish();
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") {
        e.preventDefault();
        if (!e.repeat) jump();
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [jump]);

  const hasGhost = ghostRef.current !== null;

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="ghost" items={[
        { label: "TIME", value: `${hud.time}s`, color: "#7c6bb3" },
        { label: "GHOST", value: hud.ghost, color: "#b39ddb" },
        { label: "BEST SCORE", value: best, color: "#d97706" },
      ]} />
      {hud.delta && phase === "playing" && (
        <p className="game-hint text-center text-sm font-semibold" style={{ color: hud.delta.startsWith("ahead") ? "#34b37a" : "#e11d63" }}>
          <Ghost size={15} className="mr-1 inline" /> You're {hud.delta}
        </p>
      )}
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-[28px] border-2 border-[#e9d5ff] shadow-[0_12px_32px_rgba(167,139,250,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Time Ghost game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); jump(); }} />
        {phase === "ready" && (
          <Overlay theme="ghost" accent={accent} title="TIME GHOST"
            sub={hasGhost
              ? `Your ghost from last time is waiting${(ghostRef.current?.level ?? 0) > 0 ? ` at level ${ghostRef.current?.level} — it runs faster than you did` : ""}. Race the track, beat yourself, unlock a faster ghost. Falls cost +1s.`
              : "Race the track once and your run is recorded. Next time you race your own ghost — beat it and the ghost gets faster. Falls and spikes cost +1s."}
            actionLabel={hasGhost ? "Insert coin · Race your ghost" : "Insert coin · Set a time"}
            onAction={start} />
        )}
        {phase === "finished" && <Overlay theme="ghost" accent={accent} title="FINISH" sub={result} actionLabel="Race again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px]">
        <PadButton theme="ghost" label="Jump" wide onPress={jump}>
          <span className="inline-flex items-center gap-2 font-soft text-base font-bold">
            <ArrowBigUpDash size={20} /> JUMP ×2
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center font-soft text-sm font-semibold text-[#b39ddb]">Tap the board or the JUMP button to jump — tap again mid-air to double-jump · Space on keyboard</p>
    </div>
  );
}
