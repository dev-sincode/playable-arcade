import { useCallback, useEffect, useRef, useState } from "react";
import { roundRect, sfx, type GameProps } from "./shared";
import { Hud, Overlay } from "./ui";

const W = 640, H = 440, R = 15;
interface Shard { x: number; y: number; vy: number; rot: number }
interface Orb { x: number; y: number; vy: number }

export function MirrorTwin({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, orbs: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef<Set<string>>(new Set());
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // Touch drags are relative (anchored at twin A) so the thumb never covers
  // a twin; a drag starting in the right half steers the white twin, so its
  // x-delta is flipped into twin A's space. Mouse drags stay absolute.
  const drag = useRef<{ id: number; relative: boolean; flip: boolean; fingerX: number; fingerY: number; targetX: number; targetY: number } | null>(null);
  const st = useRef({
    ax: 160, ay: H - 90, shards: [] as Shard[], orbs: [] as Orb[],
    shardIn: 0.9, orbIn: 1.6, time: 0, orbCount: 0, flash: 0,
  });

  const start = useCallback(() => {
    const s = st.current;
    s.ax = 160; s.ay = H - 90; s.shards = []; s.orbs = [];
    s.shardIn = 0.9; s.orbIn = 1.4; s.time = 0; s.orbCount = 0; s.flash = 0;
    pointer.current = null; drag.current = null;
    reported.current = false;
    setHud({ score: 0, orbs: 0 }); setPhase("playing");
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawTwin = (x: number, y: number, ink: string, paper: string, flip: boolean) => {
      const bob = Math.sin(performance.now() / 220 + x) * 2;
      ctx.fillStyle = ink;
      roundRect(ctx, x - R, y - R + bob, R * 2, R * 2 + 6, 11); ctx.fill();
      ctx.fillStyle = paper;
      const ex = flip ? -4 : 4;
      ctx.beginPath(); ctx.arc(x - 5 + ex * 0.4, y - 3 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x + 5 + ex * 0.4, y - 3 + bob, 2.6, 0, Math.PI * 2); ctx.fill();
      // little antenna, tipped with the opposite ink
      ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y - R + bob); ctx.lineTo(x + ex, y - R - 9 + bob); ctx.stroke();
      ctx.fillStyle = paper; ctx.strokeStyle = ink; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(x + ex, y - R - 10 + bob, 3.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    };

    const draw = () => {
      const s = st.current;
      // two mirrored halves: white paper, black ink
      ctx.fillStyle = "#fafaf8"; ctx.fillRect(0, 0, W / 2, H);
      ctx.fillStyle = "#0d0d0d"; ctx.fillRect(W / 2, 0, W / 2, H);
      // faint ruled lines, opposite ink on each side
      for (let i = 0; i < 8; i++) {
        const y = ((i * 64 + s.time * 40) % (H + 64)) - 32;
        ctx.fillStyle = "rgba(17,17,17,0.08)";
        ctx.fillRect(24, y, W / 2 - 48, 2);
        ctx.fillStyle = "rgba(250,250,248,0.10)";
        ctx.fillRect(W / 2 + 24, y, W / 2 - 48, 2);
      }
      // mirror seam — a dashed fold line
      ctx.strokeStyle = "#8a8a8a"; ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H); ctx.stroke();
      ctx.setLineDash([]);
      // link between twins
      const bx = W - s.ax;
      ctx.strokeStyle = "#8a8a8a"; ctx.globalAlpha = 0.55; ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 7]);
      ctx.beginPath(); ctx.moveTo(s.ax, s.ay); ctx.lineTo(bx, s.ay); ctx.stroke();
      ctx.setLineDash([]); ctx.globalAlpha = 1;
      // orbs — ink rings that invert with the side they fall on
      for (const o of s.orbs) {
        const p = 9 + Math.sin(performance.now() / 200 + o.x) * 1.6;
        const ink = o.x < W / 2 ? "#111111" : "#fafaf8";
        ctx.strokeStyle = ink; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(o.x, o.y, p, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.beginPath(); ctx.arc(o.x, o.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      // shards — solid ink triangles, inverted per half
      for (const sh of s.shards) {
        ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.rot);
        const ink = sh.x < W / 2 ? "#111111" : "#fafaf8";
        const paper = sh.x < W / 2 ? "#fafaf8" : "#111111";
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(0, 16); ctx.lineTo(10, -10); ctx.lineTo(-10, -10);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = paper;
        ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(4, -6); ctx.lineTo(-4, -6); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      drawTwin(s.ax, s.ay, "#111111", "#fafaf8", false);
      drawTwin(bx, s.ay, "#fafaf8", "#111111", true);
      if (s.flash > 0) {
        ctx.fillStyle = `rgba(128,128,128,${s.flash * 0.45})`; ctx.fillRect(0, 0, W, H);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time += dt;
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 2.4);
      let mx = 0, my = 0;
      if (keys.current.has("left")) mx -= 1;
      if (keys.current.has("right")) mx += 1;
      if (keys.current.has("up")) my -= 1;
      if (keys.current.has("down")) my += 1;
      if (pointer.current) {
        // pointer may be in either half; map it onto twin A's space
        const px = pointer.current.x <= W / 2 ? pointer.current.x : W - pointer.current.x;
        const dx = px - s.ax, dy = pointer.current.y - s.ay;
        const d = Math.hypot(dx, dy);
        if (d > 10) { mx = dx / d; my = dy / d; }
      }
      const ml = Math.hypot(mx, my);
      if (ml > 0) {
        s.ax += (mx / ml) * 265 * dt;
        s.ay += (my / ml) * 265 * dt;
        s.ax = Math.min(W / 2 - R - 6, Math.max(R + 6, s.ax));
        s.ay = Math.min(H - R - 8, Math.max(R + 14, s.ay));
      }
      const bx = W - s.ax;
      // spawns — shards target both halves independently
      s.shardIn -= dt;
      if (s.shardIn <= 0) {
        const side = Math.random() < 0.5 ? 0 : W / 2;
        s.shards.push({
          x: side + 30 + Math.random() * (W / 2 - 60), y: -24,
          vy: 175 + Math.random() * 90 + s.time * 3.4, rot: (Math.random() - 0.5) * 0.7,
        });
        s.shardIn = Math.max(0.34, 0.95 - s.time * 0.011);
      }
      s.orbIn -= dt;
      if (s.orbIn <= 0) {
        const side = Math.random() < 0.5 ? 0 : W / 2;
        s.orbs.push({ x: side + 36 + Math.random() * (W / 2 - 72), y: -20, vy: 105 });
        s.orbIn = 1.7 + Math.random() * 1.1;
      }
      for (const sh of s.shards) sh.y += sh.vy * dt;
      for (const o of s.orbs) o.y += o.vy * dt;
      s.shards = s.shards.filter((sh) => sh.y < H + 30);
      s.orbs = s.orbs.filter((o) => {
        if (o.y > H + 24) return false;
        if (Math.hypot(o.x - s.ax, o.y - s.ay) < R + 12 || Math.hypot(o.x - bx, o.y - s.ay) < R + 12) {
          s.orbCount += 1; sfx.star();
          return false;
        }
        return true;
      });
      const score = Math.floor(s.time * 12) + s.orbCount * 50;
      for (const sh of s.shards) {
        const hitA = Math.hypot(sh.x - s.ax, sh.y - s.ay) < R + 9;
        const hitB = Math.hypot(sh.x - bx, sh.y - s.ay) < R + 9;
        if (hitA || hitB) {
          s.flash = 1; setPhase("over"); sfx.over();
          if (!reported.current && score > 0) {
            reported.current = true;
            onScore(score, `${s.orbCount} orbs · ${Math.floor(s.time)}s together`);
          }
          break;
        }
      }
      setHud({ score, orbs: s.orbCount });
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
      id: e.pointerId, relative, flip: p.x > W / 2,
      fingerX: p.x, fingerY: p.y, targetX: st.current.ax, targetY: st.current.ay,
    };
    // Relative targets are already in twin A's space (x < W/2), so step()'s
    // either-half mapping passes them through unchanged.
    pointer.current = relative ? { x: st.current.ax, y: st.current.ay } : p;
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const p = toGame(e);
    pointer.current = d.relative
      ? {
          x: Math.min(W / 2 - R - 6, Math.max(R + 6, d.targetX + (p.x - d.fingerX) * (d.flip ? -1 : 1))),
          y: Math.min(H - R - 8, Math.max(R + 14, d.targetY + (p.y - d.fingerY))),
        }
      : p;
  };
  const endDrag = (e: React.PointerEvent) => {
    if (drag.current && e.pointerId !== drag.current.id) return;
    drag.current = null; pointer.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="mono" items={[
        { label: "SCORE", value: hud.score },
        { label: "ORBS", value: hud.orbs },
        { label: "BEST", value: Math.max(best, hud.score), color: "#777777" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-none border-[3px] border-[#111] shadow-[6px_6px_0_rgba(0,0,0,0.55)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Mirror Twin game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onPointerCancel={endDrag} />
        {phase === "ready" && <Overlay theme="mono" accent={accent} title="MIRROR TWIN" sub="One input, two characters. Your white twin mirrors your every move — dodge the shards falling on both sides and grab orbs with either twin. If one falls, both fall." actionLabel="Insert coin · Sync up" onAction={start} />}
        {phase === "over" && <Overlay theme="mono" accent={accent} title="SHATTERED" sub={`Score ${hud.score} with ${hud.orbs} orbs. Two bodies, one brain — brutal.`} actionLabel="Mirror again" onAction={start} />}
      </div>
      <p className="game-hint text-center text-xs font-semibold tracking-wide text-[#a8a8c8]">Drag anywhere — both twins follow your thumb, mirrored · arrow / WASD keys also work</p>
    </div>
  );
}
