import { useCallback, useEffect, useRef, useState } from "react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay } from "./ui";

const W = 640, H = 440;
interface Fly { x: number; y: number; vx: number; vy: number; ph: number }
interface Shade { x: number; y: number; speed: number; ph: number }

export function LanternKeeper({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, flies: 0, light: 100 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef<Set<string>>(new Set());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // Touch drags are relative (anchored at the keeper) so the thumb never
  // covers the character; mouse drags stay absolute, as before.
  const drag = useRef<{ id: number; relative: boolean; fingerX: number; fingerY: number; targetX: number; targetY: number } | null>(null);
  const st = useRef({
    x: W / 2, y: H / 2, light: 155, time: 0, flies: 0, invuln: 0,
    fireflies: [] as Fly[], shades: [] as Shade[], shadeIn: 4,
    trees: Array.from({ length: 26 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 14 + Math.random() * 26 })),
    grass: Array.from({ length: 90 }, () => ({ x: Math.random() * W, y: Math.random() * H })),
  });

  const spawnFly = useCallback(() => {
    const s = st.current;
    s.fireflies.push({
      x: 36 + Math.random() * (W - 72), y: 36 + Math.random() * (H - 72),
      vx: (Math.random() - 0.5) * 36, vy: (Math.random() - 0.5) * 36,
      ph: Math.random() * Math.PI * 2,
    });
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.x = W / 2; s.y = H / 2; s.light = 155; s.time = 0; s.flies = 0;
    s.invuln = 0; s.fireflies = []; s.shades = []; s.shadeIn = 4;
    for (let i = 0; i < 5; i++) spawnFly();
    pointer.current = null; drag.current = null;
    reported.current = false;
    setHud({ score: 0, flies: 0, light: 100 }); setPhase("playing");
  }, [spawnFly]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    // irregular wash blob — the same wobble every frame, like dried paint
    const wash = (x: number, y: number, r: number, seed: number) => {
      ctx.beginPath();
      for (let i = 0; i <= 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const rr = r * (1 + Math.sin(a * 3 + seed) * 0.14 + Math.cos(a * 5 + seed * 2) * 0.07);
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.88;
        if (i === 0) ctx.moveTo(px, py);
        else {
          const pa = ((i - 0.5) / 12) * Math.PI * 2;
          ctx.quadraticCurveTo(x + Math.cos(pa) * rr * 1.08, y + Math.sin(pa) * rr * 0.95, px, py);
        }
      }
      ctx.closePath();
    };

    const draw = () => {
      const s = st.current;
      const now = performance.now();
      // storybook forest: layered indigo-teal washes on textured paper
      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, "#1d2b4f"); bg.addColorStop(0.55, "#173a3a"); bg.addColorStop(1, "#12291f");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,244,214,0.05)";
      for (let i = 0; i < 70; i++) ctx.fillRect((i * 137) % W, (i * 89) % H, 2.2, 1.4);
      // distant tree washes
      s.trees.forEach((t, i) => {
        ctx.fillStyle = i % 3 === 0 ? "rgba(46,94,72,0.55)" : "rgba(28,64,54,0.65)";
        wash(t.x, t.y, t.r, i * 1.7); ctx.fill();
        ctx.fillStyle = "rgba(94,140,96,0.35)";
        wash(t.x - t.r * 0.3, t.y - t.r * 0.35, t.r * 0.55, i * 2.3); ctx.fill();
        ctx.strokeStyle = "rgba(58,38,24,0.7)"; ctx.lineWidth = 3; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(t.x, t.y + t.r * 0.4);
        ctx.quadraticCurveTo(t.x + 3, t.y + t.r * 0.8, t.x - 2, t.y + t.r * 1.15); ctx.stroke();
      });
      // brush-stroke grass
      ctx.strokeStyle = "rgba(140,190,120,0.5)"; ctx.lineWidth = 1.6; ctx.lineCap = "round";
      for (const g of s.grass) {
        ctx.beginPath(); ctx.moveTo(g.x, g.y);
        ctx.quadraticCurveTo(g.x + 1, g.y - 5, g.x + 3, g.y - 8); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(g.x + 4, g.y);
        ctx.quadraticCurveTo(g.x + 6, g.y - 4, g.x + 8, g.y - 6); ctx.stroke();
      }
      // fireflies — soft dabs of warm paint
      for (const f of s.fireflies) {
        const tw = 0.55 + Math.sin(now / 240 + f.ph) * 0.45;
        const halo = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, 15);
        halo.addColorStop(0, `rgba(253,230,138,${0.75 * tw})`);
        halo.addColorStop(1, "rgba(253,230,138,0)");
        ctx.fillStyle = halo;
        ctx.beginPath(); ctx.arc(f.x, f.y, 15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#fff7d6"; ctx.globalAlpha = tw;
        ctx.beginPath(); ctx.arc(f.x, f.y, 3, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
      }
      // keeper — rust cloak, cream face, paper lantern
      const blink = s.invuln > 0 && Math.floor(now / 110) % 2 === 0;
      if (!blink) {
        ctx.fillStyle = "rgba(20,14,30,0.4)";
        ctx.beginPath(); ctx.ellipse(s.x, s.y + 16, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#b4532a";
        wash(s.x, s.y + 2, 15, 4.2); ctx.fill();
        ctx.fillStyle = "rgba(217,119,64,0.8)";
        wash(s.x - 4, s.y - 3, 10, 1.1); ctx.fill();
        ctx.fillStyle = "#f6dfba";
        ctx.beginPath(); ctx.arc(s.x, s.y - 14, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#7c3a1e";
        ctx.beginPath(); ctx.arc(s.x, s.y - 17, 8.4, Math.PI * 1.02, Math.PI * 2.02); ctx.fill();
        ctx.fillStyle = "#3a2410";
        ctx.beginPath(); ctx.arc(s.x - 2.8, s.y - 13.5, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s.x + 2.8, s.y - 13.5, 1.3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "rgba(244,140,110,0.65)";
        ctx.beginPath(); ctx.arc(s.x - 5.5, s.y - 10.5, 2.2, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(s.x + 5.5, s.y - 10.5, 2.2, 0, Math.PI * 2); ctx.fill();
        // lantern on a stick
        const lx = s.x + 19, ly = s.y + 3 + Math.sin(now / 300) * 2;
        ctx.strokeStyle = "#5a3a22"; ctx.lineWidth = 2.4; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(s.x + 8, s.y - 2);
        ctx.quadraticCurveTo(s.x + 16, s.y - 12, lx, ly - 10); ctx.stroke();
        const lamp = ctx.createRadialGradient(lx, ly, 0, lx, ly, 17);
        lamp.addColorStop(0, "rgba(254,243,199,0.95)");
        lamp.addColorStop(0.55, "rgba(251,191,36,0.75)");
        lamp.addColorStop(1, "rgba(245,158,11,0)");
        ctx.fillStyle = lamp;
        ctx.beginPath(); ctx.arc(lx, ly, 17, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(122,58,30,0.8)"; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.ellipse(lx, ly, 6.5, 8.5, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(lx - 6.5, ly); ctx.lineTo(lx + 6.5, ly); ctx.stroke();
      }
      // darkness — deep indigo wash with a soft, uneven edge
      const flicker = Math.sin(now / 90) * 2.5 + Math.sin(now / 37) * 1.5;
      const r = Math.max(10, s.light + flicker);
      const dark = ctx.createRadialGradient(s.x, s.y, r * 0.38, s.x, s.y, r * 1.12);
      dark.addColorStop(0, "rgba(16,12,38,0)");
      dark.addColorStop(0.68, "rgba(16,12,38,0.5)");
      dark.addColorStop(1, "rgba(12,9,32,0.97)");
      ctx.fillStyle = dark; ctx.fillRect(0, 0, W, H);
      // warm pool of lantern light
      const warm = ctx.createRadialGradient(s.x + 10, s.y, 0, s.x + 10, s.y, r);
      warm.addColorStop(0, "rgba(251,191,36,0.24)");
      warm.addColorStop(0.6, "rgba(245,158,11,0.09)");
      warm.addColorStop(1, "rgba(245,158,11,0)");
      ctx.fillStyle = warm; ctx.fillRect(0, 0, W, H);
      // shades — ink-wash ghosts, pale eyes in the dark
      for (const sh of s.shades) {
        const d = Math.hypot(sh.x - s.x, sh.y - s.y);
        const bodyA = Math.max(0, Math.min(0.9, 1.25 - d / (r * 1.15)));
        if (bodyA > 0.03) {
          ctx.fillStyle = "#14102a"; ctx.globalAlpha = bodyA;
          wash(sh.x, sh.y, 19 + Math.sin(now / 260 + sh.ph) * 2, sh.ph * 3); ctx.fill();
          ctx.fillStyle = "rgba(80,70,130,0.35)";
          wash(sh.x - 5, sh.y - 7, 11, sh.ph * 5); ctx.fill();
          ctx.globalAlpha = 1;
        }
        const a = Math.atan2(s.y - sh.y, s.x - sh.x);
        const ex = Math.cos(a) * 4, ey = Math.sin(a) * 4;
        ctx.fillStyle = "#fda4af";
        ctx.beginPath(); ctx.arc(sh.x - 5 + ex, sh.y - 6 + ey, 2.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sh.x + 5 + ex, sh.y - 6 + ey, 2.6, 0, Math.PI * 2); ctx.fill();
      }
      // low-light warning — a trembling painted border
      if (s.light < 72 && phaseRef.current === "playing") {
        ctx.strokeStyle = `rgba(244,114,130,${0.4 + Math.sin(now / 180) * 0.25})`;
        ctx.lineWidth = 4; ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(6, 8); ctx.quadraticCurveTo(W / 2, 2, W - 6, 8);
        ctx.quadraticCurveTo(W - 2, H / 2, W - 6, H - 8);
        ctx.quadraticCurveTo(W / 2, H - 2, 6, H - 8);
        ctx.quadraticCurveTo(2, H / 2, 6, 8);
        ctx.stroke();
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time += dt;
      s.invuln = Math.max(0, s.invuln - dt);
      s.light -= dt * (3.1 + s.time * 0.012);
      // movement: keys or drag-toward-pointer
      let mx = 0, my = 0;
      if (keys.current.has("left")) mx -= 1;
      if (keys.current.has("right")) mx += 1;
      if (keys.current.has("up")) my -= 1;
      if (keys.current.has("down")) my += 1;
      if (pointer.current) {
        const dx = pointer.current.x - s.x, dy = pointer.current.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > 12) { mx = dx / d; my = dy / d; }
      }
      const ml = Math.hypot(mx, my);
      if (ml > 0) {
        s.x += (mx / ml) * 218 * dt; s.y += (my / ml) * 218 * dt;
        s.x = Math.min(W - 20, Math.max(20, s.x));
        s.y = Math.min(H - 20, Math.max(20, s.y));
      }
      // fireflies wander + collect
      for (const f of s.fireflies) {
        f.ph += dt * 2;
        f.x += (f.vx + Math.sin(f.ph) * 22) * dt;
        f.y += (f.vy + Math.cos(f.ph * 1.3) * 22) * dt;
        if (f.x < 24 || f.x > W - 24) f.vx *= -1;
        if (f.y < 24 || f.y > H - 24) f.vy *= -1;
        f.x = Math.min(W - 20, Math.max(20, f.x));
        f.y = Math.min(H - 20, Math.max(20, f.y));
      }
      s.fireflies = s.fireflies.filter((f) => {
        if (Math.hypot(f.x - s.x, f.y - s.y) < 30) {
          s.flies += 1; s.light = Math.min(195, s.light + 27);
          sfx.eat(); spawnFly();
          return false;
        }
        return true;
      });
      // shades creep in, recoil from strong light
      s.shadeIn -= dt;
      if (s.shadeIn <= 0 && s.shades.length < 7) {
        const edge = Math.floor(Math.random() * 4);
        const pos = edge === 0 ? { x: -24, y: Math.random() * H }
          : edge === 1 ? { x: W + 24, y: Math.random() * H }
          : edge === 2 ? { x: Math.random() * W, y: -24 }
          : { x: Math.random() * W, y: H + 24 };
        s.shades.push({ ...pos, speed: 34 + Math.random() * 22, ph: Math.random() * 6 });
        s.shadeIn = Math.max(2.4, 5.5 - s.time * 0.03);
      }
      for (const sh of s.shades) {
        const dx = s.x - sh.x, dy = s.y - sh.y;
        const d = Math.hypot(dx, dy) || 1;
        const boldness = s.light < 80 ? 1.55 : 1;
        const dir = d < s.light * 0.78 ? -0.85 : 1; // light pushes them back
        sh.x += (dx / d) * sh.speed * boldness * dir * dt;
        sh.y += (dy / d) * sh.speed * boldness * dir * dt;
        if (d < 27 && s.invuln <= 0) {
          s.light -= 34; s.invuln = 1.6; sfx.thud();
          sh.x -= (dx / d) * 90; sh.y -= (dy / d) * 90;
        }
      }
      const score = Math.floor(s.time * 10) + s.flies * 50;
      if (s.light <= 30) {
        setPhase("over"); sfx.over();
        if (!reported.current && score > 0) {
          reported.current = true;
          onScore(score, `${s.flies} fireflies · ${Math.floor(s.time)}s lit`);
        }
      }
      setHud({ score, flies: s.flies, light: Math.max(0, Math.round(((s.light - 30) / 165) * 100)) });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, spawnFly]);

  useEffect(() => {
    const map: Record<string, string> = {
      ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
      w: "up", s: "down", a: "left", d: "right",
    };
    const down = (e: KeyboardEvent) => {
      const k = map[e.key];
      if (k) { e.preventDefault(); keys.current.add(k); }
      if (e.key === " " && phaseRef.current !== "playing") { e.preventDefault(); start(); }
    };
    const up = (e: KeyboardEvent) => { const k = map[e.key]; if (k) keys.current.delete(k); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start]);

  const toGame = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    return { x: ((e.clientX - rect.left) / rect.width) * W, y: ((e.clientY - rect.top) / rect.height) * H };
  };

  const beginDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    if (phaseRef.current !== "playing" || drag.current) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    const p = toGame(e);
    const relative = e.pointerType === "touch";
    drag.current = {
      id: e.pointerId, relative, fingerX: p.x, fingerY: p.y,
      targetX: st.current.x, targetY: st.current.y,
    };
    pointer.current = relative ? { x: st.current.x, y: st.current.y } : p;
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const p = toGame(e);
    pointer.current = d.relative
      ? {
          x: Math.min(W - 20, Math.max(20, d.targetX + (p.x - d.fingerX))),
          y: Math.min(H - 20, Math.max(20, d.targetY + (p.y - d.fingerY))),
        }
      : p;
  };
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current && e.pointerId !== drag.current.id) return;
    drag.current = null; pointer.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="watercolour" items={[
        { label: "SCORE", value: hud.score },
        { label: "FIREFLIES", value: hud.flies, color: "#fcd34d" },
        { label: "LIGHT", value: `${hud.light}%`, color: hud.light < 25 ? "#fda4af" : undefined },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fcd34d" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-[26px] border-2 border-[#7c5a36]/70 shadow-[0_10px_34px_rgba(0,0,0,0.5)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Lantern Keeper game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerCancel={endDrag} />
        {phase === "ready" && <Overlay theme="watercolour" accent={accent} title="LANTERN KEEPER" sub="Your light is always shrinking. Catch fireflies to feed the flame — and watch for red eyes in the dark. Shades recoil from strong light but lunge when it fades, and every touch steals your glow." actionLabel="Insert coin · Light up" onAction={start} />}
        {phase === "over" && <Overlay theme="watercolour" accent={accent} title="THE DARK WINS" sub={`Score ${hud.score} — ${hud.flies} fireflies kept you lit. The shades are patient.`} actionLabel="Relight the lantern" onAction={start} />}
      </div>
      <p className="game-hint text-center font-hand text-xl text-[#c9b48a]">Drag anywhere — the keeper follows your thumb&apos;s movement · arrow / WASD keys also work</p>
    </div>
  );
}
