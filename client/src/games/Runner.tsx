import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360, GROUND = H - 56;

interface Obstacle { x: number; w: number; h: number; flying: boolean; passed: boolean }
interface State {
  y: number; vy: number; jumps: number; ducking: boolean;
  obstacles: Obstacle[]; spawnIn: number; speed: number; dist: number; stars: { x: number; y: number; s: number }[];
}

export function Runner({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [score, setScore] = useState(0);
  const reported = useRef(false);
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const st = useRef<State>({
    y: GROUND, vy: 0, jumps: 0, ducking: false, obstacles: [], spawnIn: 1.2, speed: 300, dist: 0,
    stars: Array.from({ length: 60 }, () => ({ x: Math.random() * W, y: Math.random() * (GROUND - 40), s: Math.random() * 1.8 + 0.4 })),
  });

  const start = useCallback(() => {
    const s = st.current;
    s.y = GROUND; s.vy = 0; s.jumps = 0; s.obstacles = []; s.spawnIn = 1.1; s.speed = 300; s.dist = 0;
    reported.current = false; setScore(0); setPhase("playing");
  }, []);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.jumps < 2) { s.vy = s.jumps === 0 ? -760 : -640; s.jumps += 1; s.ducking = false; sfx.jump(); }
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#0a0a2e"); grad.addColorStop(1, "#1a0b33");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // moon
      ctx.fillStyle = "#fde68a"; ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 30;
      ctx.beginPath(); ctx.arc(W - 90, 64, 30, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (const star of s.stars) { ctx.globalAlpha = 0.35 + star.s / 3; ctx.fillRect(star.x, star.y, star.s, star.s); }
      ctx.globalAlpha = 1;
      // distant skyline
      ctx.fillStyle = "#151540";
      for (let i = 0; i < 9; i++) {
        const bw = 84, bh = 60 + ((i * 47) % 90);
        const x = ((i * bw - (s.dist * 0.25) % (bw * 9)) + bw * 9) % (bw * 9) - bw;
        ctx.fillRect(x, GROUND - bh, bw - 8, bh);
      }
      // ground
      ctx.fillStyle = "#0d0d26"; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = accent; ctx.shadowColor = accent; ctx.shadowBlur = 12;
      ctx.fillRect(0, GROUND, W, 3); ctx.shadowBlur = 0;
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      for (let i = 0; i < 12; i++) {
        const x = ((i * 72 - (s.dist % 72)) + W) % W;
        ctx.fillRect(x, GROUND + 22, 34, 3);
      }
      // obstacles
      for (const o of s.obstacles) {
        const oy = o.flying ? GROUND - 74 : GROUND - o.h;
        ctx.fillStyle = o.flying ? "#f471b5" : "#fb7185";
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12;
        if (o.flying) {
          roundRect(ctx, o.x, oy, o.w, o.h, 12); ctx.fill();
          ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(o.x + 12, oy + 11, 4, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.beginPath();
          ctx.moveTo(o.x, GROUND); ctx.lineTo(o.x + o.w / 2, oy); ctx.lineTo(o.x + o.w, GROUND); ctx.closePath(); ctx.fill();
        }
        ctx.shadowBlur = 0;
      }
      // runner — little robot
      const ph = s.ducking && s.y >= GROUND ? 30 : 46, pw = 34;
      const px = 92, py = s.y - ph;
      ctx.fillStyle = accent; ctx.shadowColor = accent; ctx.shadowBlur = 16;
      roundRect(ctx, px, py, pw, ph, 10); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#07071a";
      roundRect(ctx, px + 16, py + 9, 14, 10, 4); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px + 25, py + 14, 3, 0, Math.PI * 2); ctx.fill();
      // legs
      ctx.strokeStyle = accent; ctx.lineWidth = 5; ctx.lineCap = "round";
      const run = s.y >= GROUND ? Math.sin(s.dist / 14) * 9 : 5;
      ctx.beginPath(); ctx.moveTo(px + 11, s.y - 2); ctx.lineTo(px + 11 + run, s.y + 8); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px + 23, s.y - 2); ctx.lineTo(px + 23 - run, s.y + 8); ctx.stroke();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.speed = Math.min(720, s.speed + dt * 9);
      s.dist += s.speed * dt;
      setScore(Math.floor(s.dist / 12));
      // physics
      const gravity = s.ducking && s.y < GROUND ? 3400 : 2100;
      s.vy += gravity * dt; s.y += s.vy * dt;
      if (s.y >= GROUND) { s.y = GROUND; s.vy = 0; s.jumps = 0; }
      // spawn
      s.spawnIn -= dt;
      if (s.spawnIn <= 0) {
        const flying = Math.random() < 0.3;
        s.obstacles.push({ x: W + 30, w: flying ? 44 : 26 + Math.random() * 22, h: flying ? 26 : 38 + Math.random() * 34, flying, passed: false });
        s.spawnIn = (0.85 + Math.random() * 0.8) * (340 / s.speed) + 0.35;
      }
      const ph = s.ducking && s.y >= GROUND ? 30 : 46;
      for (const o of s.obstacles) {
        o.x -= s.speed * dt;
        const oy = o.flying ? GROUND - 74 : GROUND - o.h;
        const hit = 92 + 30 > o.x + 5 && 92 + 4 < o.x + o.w - 5 && s.y - 2 > oy + 4 && s.y - ph + 4 < oy + o.h;
        if (hit) {
          const final = Math.floor(s.dist / 12);
          setPhase("over"); sfx.over();
          if (!reported.current && final > 0) { reported.current = true; onScore(final, `${Math.floor(s.dist / 50)}m run`); }
          return;
        }
      }
      s.obstacles = s.obstacles.filter((o) => o.x > -70);
      for (const star of s.stars) { star.x -= s.speed * 0.12 * dt; if (star.x < 0) { star.x = W; star.y = Math.random() * (GROUND - 40); } }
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
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); if (!e.repeat) jump(); }
      if (e.key === "ArrowDown" || e.key === "s") { st.current.ducking = true; e.preventDefault(); }
    };
    const up = (e: KeyboardEvent) => { if (e.key === "ArrowDown" || e.key === "s") st.current.ducking = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [jump]);

  return (
    <div className="flex flex-col gap-3">
      <Hud items={[
        { label: "SCORE", value: score, color: accent },
        { label: "DISTANCE", value: `${Math.floor(score * 12 / 50)}m` },
        { label: "BEST", value: Math.max(best, score), color: "#fbbf24" },
      ]} />
      <div className="scanlines relative mx-auto w-full max-w-[640px] overflow-hidden rounded-2xl border border-[#2c2c57]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Void Runner game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); jump(); }} />
        {phase === "ready" && <Overlay accent={accent} title="VOID RUNNER" sub="Tap, click or press Space to jump — tap again mid-air for a double jump. Duck under the pink drones with ↓." actionLabel="Insert coin · Run" onAction={start} />}
        {phase === "over" && <Overlay accent={accent} title="WRECKED" sub={`You scored ${score}. The void gets faster every second — how far can you get?`} actionLabel="Run again" onAction={start} />}
      </div>
      <div className="mx-auto flex w-full max-w-[640px] gap-2">
        <PadButton label="Jump" wide onPress={jump}><span className="inline-flex items-center gap-2 font-display text-sm font-bold"><ArrowBigUpDash size={20} /> JUMP ×2</span></PadButton>
        <button type="button" aria-label="Duck"
          onPointerDown={(e) => { e.preventDefault(); st.current.ducking = true; }}
          onPointerUp={() => { st.current.ducking = false; }}
          onPointerLeave={() => { st.current.ducking = false; }}
          className="flex h-14 flex-1 items-center justify-center rounded-2xl border border-[#2c2c57] bg-[#1b1b3d] font-display text-sm font-bold shadow-[0_4px_0_#0d0d26] transition active:translate-y-0.5 active:shadow-none">
          DUCK ↓
        </button>
      </div>
    </div>
  );
}
