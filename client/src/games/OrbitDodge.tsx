import { useCallback, useEffect, useRef, useState } from "react";
import { Anchor } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay } from "./ui";

const W = 640, H = 440;
interface Well { x: number; y: number; r: number; hue: string }
interface Debris { x: number; y: number; vx: number; vy: number; r: number; rot: number; vr: number }
interface Star { x: number; y: number }

const WELLS: Well[] = [
  { x: 150, y: 120, r: 27, hue: "#7dd3fc" },
  { x: 490, y: 110, r: 23, hue: "#f9a8d4" },
  { x: 320, y: 330, r: 31, hue: "#c4b5fd" },
];

export function OrbitDodge({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, stars: 0, hull: 3 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const st = useRef({
    x: 320, y: 210, vx: 190, vy: 0, angle: 0,
    stars: [] as Star[], debris: [] as Debris[], trail: [] as { x: number; y: number }[],
    tether: null as null | { well: Well; ang: number; rad: number; speed: number; dir: number },
    holding: false, hull: 3, invuln: 0, time: 0, starCount: 0, spawnIn: 2.5,
    bg: Array.from({ length: 80 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + 0.4 })),
  });

  const spawnStar = useCallback(() => {
    const s = st.current;
    for (let i = 0; i < 30; i++) {
      const x = 40 + Math.random() * (W - 80), y = 40 + Math.random() * (H - 80);
      if (WELLS.every((w) => Math.hypot(x - w.x, y - w.y) > w.r + 55) &&
          Math.hypot(x - s.x, y - s.y) > 70) { s.stars.push({ x, y }); return; }
    }
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.x = 320; s.y = 205; s.vx = 195; s.vy = 0; s.tether = null; s.holding = false;
    s.debris = []; s.stars = []; s.trail = []; s.hull = 3; s.invuln = 1;
    s.time = 0; s.starCount = 0; s.spawnIn = 2.2;
    spawnStar(); spawnStar(); spawnStar();
    reported.current = false;
    setHud({ score: 0, stars: 0, hull: 3 }); setPhase("playing");
  }, [spawnStar]);

  const grab = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    s.holding = true;
    if (s.tether) return;
    let nearest: Well | null = null, nd = 265;
    for (const w of WELLS) {
      const d = Math.hypot(s.x - w.x, s.y - w.y);
      if (d < nd) { nd = d; nearest = w; }
    }
    if (!nearest) return;
    const rx = s.x - nearest.x, ry = s.y - nearest.y;
    const cross = rx * s.vy - ry * s.vx;
    const speed = Math.max(170, Math.hypot(s.vx, s.vy));
    s.tether = {
      well: nearest, ang: Math.atan2(ry, rx),
      rad: Math.min(215, Math.max(nearest.r + 42, nd)),
      speed, dir: cross >= 0 ? 1 : -1,
    };
    sfx.rotate();
  }, [start]);

  const release = useCallback(() => {
    const s = st.current;
    s.holding = false;
    if (!s.tether) return;
    const t = s.tether;
    // tangent direction of travel
    const tx = -Math.sin(t.ang) * t.dir, ty = Math.cos(t.ang) * t.dir;
    s.vx = tx * t.speed * 1.12; s.vy = ty * t.speed * 1.12;
    s.tether = null;
    sfx.fling();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      ctx.fillStyle = "#0b1020"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (const b of s.bg) { ctx.globalAlpha = 0.25 + b.s / 3; ctx.fillRect(b.x, b.y, b.s, b.s); }
      ctx.globalAlpha = 1;
      // wells — flat discs with thin orbit rings, nothing else
      for (const w of WELLS) {
        for (let i = 1; i <= 3; i++) {
          ctx.strokeStyle = w.hue; ctx.globalAlpha = 0.22 - i * 0.05; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.arc(w.x, w.y, w.r + i * 36, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = w.hue;
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(w.x, w.y, w.r + 6, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.arc(w.x - w.r * 0.34, w.y - w.r * 0.34, w.r * 0.16, 0, Math.PI * 2); ctx.fill();
      }
      // tether line + orbit guide
      if (s.tether) {
        const t = s.tether;
        ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = 0.4; ctx.lineWidth = 1;
        ctx.setLineDash([5, 6]);
        ctx.beginPath(); ctx.arc(t.well.x, t.well.y, t.rad, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 0.85; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(t.well.x, t.well.y); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // stars — small four-point sparkles, drawn with two thin lines
      for (const star of s.stars) {
        const p = 9 + Math.sin(performance.now() / 260 + star.x) * 1.6;
        ctx.strokeStyle = "#fde68a"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(star.x - p, star.y); ctx.lineTo(star.x + p, star.y);
        ctx.moveTo(star.x, star.y - p); ctx.lineTo(star.x, star.y + p);
        ctx.stroke();
        ctx.fillStyle = "#fffbeb";
        ctx.beginPath(); ctx.arc(star.x, star.y, 2.4, 0, Math.PI * 2); ctx.fill();
      }
      // debris
      for (const d of s.debris) {
        ctx.save(); ctx.translate(d.x, d.y); ctx.rotate(d.rot);
        ctx.fillStyle = "rgba(148,163,184,0.14)"; ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const r = d.r * (0.75 + ((i * 37) % 10) / 28);
          const px = Math.cos(a) * r, py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      // trail — one fading line, like a plotted trajectory
      if (s.trail.length > 1) {
        ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.2;
        ctx.beginPath();
        s.trail.forEach((p, i) => { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // ship
      const blink = s.invuln > 0 && Math.floor(performance.now() / 110) % 2 === 0;
      if (!blink) {
        ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.angle);
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.8; ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(15, 0); ctx.lineTo(-10, 9); ctx.lineTo(-6, 0); ctx.lineTo(-10, -9);
        ctx.closePath(); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(2, 0, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    };

    const hurt = () => {
      const s = st.current;
      s.hull -= 1; s.invuln = 1.8; s.tether = null; s.holding = false;
      sfx.thud();
      if (s.hull <= 0) {
        setPhase("over"); sfx.over();
        const score = s.starCount * 100 + Math.floor(s.time * 5);
        if (!reported.current && score > 0) {
          reported.current = true;
          onScore(score, `${s.starCount} stars · ${Math.floor(s.time)}s`);
        }
      } else {
        s.x = 320; s.y = 205; s.vx = 195; s.vy = 0;
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time += dt; s.invuln = Math.max(0, s.invuln - dt);
      if (s.tether) {
        const t = s.tether;
        t.speed = Math.min(430, t.speed * (1 + dt * 0.22)); // slingshot charge
        t.ang += (t.speed / t.rad) * t.dir * dt;
        s.x = t.well.x + Math.cos(t.ang) * t.rad;
        s.y = t.well.y + Math.sin(t.ang) * t.rad;
        s.angle = Math.atan2(Math.cos(t.ang) * t.dir, -Math.sin(t.ang) * t.dir);
      } else {
        for (const w of WELLS) {
          const dx = w.x - s.x, dy = w.y - s.y;
          const d2 = dx * dx + dy * dy;
          const d = Math.sqrt(d2) || 1;
          const a = Math.min(520, 2_300_000 / Math.max(d2, 3600));
          s.vx += (dx / d) * a * dt; s.vy += (dy / d) * a * dt;
        }
        const sp = Math.hypot(s.vx, s.vy);
        if (sp > 520) { s.vx = (s.vx / sp) * 520; s.vy = (s.vy / sp) * 520; }
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (s.x < 16) { s.x = 16; s.vx = Math.abs(s.vx) * 0.82; }
        if (s.x > W - 16) { s.x = W - 16; s.vx = -Math.abs(s.vx) * 0.82; }
        if (s.y < 16) { s.y = 16; s.vy = Math.abs(s.vy) * 0.82; }
        if (s.y > H - 16) { s.y = H - 16; s.vy = -Math.abs(s.vy) * 0.82; }
        s.angle = Math.atan2(s.vy, s.vx);
      }
      s.trail.push({ x: s.x, y: s.y });
      if (s.trail.length > 26) s.trail.shift();
      // stars
      s.stars = s.stars.filter((star) => {
        if (Math.hypot(star.x - s.x, star.y - s.y) < 24) {
          s.starCount += 1; sfx.star(); spawnStar();
          return false;
        }
        return true;
      });
      // debris spawn + drift
      s.spawnIn -= dt;
      if (s.spawnIn <= 0 && s.debris.length < 9) {
        const edge = Math.floor(Math.random() * 4);
        const pos = edge === 0 ? { x: -20, y: Math.random() * H }
          : edge === 1 ? { x: W + 20, y: Math.random() * H }
          : edge === 2 ? { x: Math.random() * W, y: -20 }
          : { x: Math.random() * W, y: H + 20 };
        const tx = 120 + Math.random() * (W - 240), ty = 80 + Math.random() * (H - 160);
        const d = Math.hypot(tx - pos.x, ty - pos.y) || 1;
        const sp = 42 + Math.random() * 46 + s.time * 0.55;
        s.debris.push({
          x: pos.x, y: pos.y, vx: ((tx - pos.x) / d) * sp, vy: ((ty - pos.y) / d) * sp,
          r: 11 + Math.random() * 8, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 2,
        });
        s.spawnIn = Math.max(1.1, 2.6 - s.time * 0.02);
      }
      for (const d of s.debris) { d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt; }
      s.debris = s.debris.filter((d) => d.x > -50 && d.x < W + 50 && d.y > -50 && d.y < H + 50);
      // collisions
      if (s.invuln <= 0) {
        for (const w of WELLS) {
          if (Math.hypot(s.x - w.x, s.y - w.y) < w.r + 9) { hurt(); break; }
        }
        if (phaseRef.current === "playing" && s.invuln <= 0) {
          for (const d of s.debris) {
            if (Math.hypot(s.x - d.x, s.y - d.y) < d.r + 10) { hurt(); break; }
          }
        }
      }
      setHud({ score: s.starCount * 100 + Math.floor(s.time * 5), stars: s.starCount, hull: Math.max(0, s.hull) });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, spawnStar]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) grab(); }
    };
    const up = (e: KeyboardEvent) => { if (e.key === " ") release(); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [grab, release]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="minimal" items={[
        { label: "SCORE", value: hud.score },
        { label: "STARS", value: hud.stars, color: "#fde68a" },
        { label: "HULL", value: "○".repeat(hud.hull) || "—", color: "#f9a8d4" },
        { label: "BEST", value: Math.max(best, hud.score), color: "#94a3b8" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-[28px] border border-white/15 bg-[#0b1020]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Orbit Dodge game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => {
            e.preventDefault();
            // Capture so a thumb sliding off the board mid-swing doesn't
            // drop the tether; up/cancel still release exactly once.
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
            grab();
          }}
          onPointerUp={release} onPointerLeave={release} onPointerCancel={release} />
        {phase === "ready" && <Overlay theme="minimal" accent={accent} title="ORBIT DODGE" sub="You can't steer — you slingshot. Hold to tether to the nearest gravity well and swing around it, release to fling off. Collect stars, dodge the debris, don't kiss a planet." actionLabel="Insert coin · Launch" onAction={start} />}
        {phase === "over" && <Overlay theme="minimal" accent={accent} title="HULL BREACH" sub={`Score ${hud.score} with ${hud.stars} stars collected. Gravity always wins eventually.`} actionLabel="Launch again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px]">
        <HoldButton theme="minimal" label="Hold to tether, release to slingshot" wide
          onHold={(held) => { if (held) grab(); else release(); }}>
          <span className="inline-flex items-center gap-2 px-2 text-center text-sm font-medium tracking-[0.18em]">
            <Anchor size={20} /> HOLD TO TETHER · RELEASE TO SLINGSHOT
          </span>
        </HoldButton>
      </div>
      <p className="game-hint text-center text-xs font-light tracking-wide text-[#64748b]">Hold the button or the board, release to slingshot — longer swings charge a faster fling · Space also works</p>
    </div>
  );
}
