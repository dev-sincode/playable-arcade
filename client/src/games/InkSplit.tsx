import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Split } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360, BX = 118;
type Pattern = "double" | "center" | "top" | "bottom" | "wide";
interface Wall { x: number; pattern: Pattern; passed: boolean }
interface Drop { x: number; y: number }

const GAPS: Record<Pattern, { c: number; h: number }[]> = {
  double: [{ c: 108, h: 72 }, { c: 252, h: 72 }],
  center: [{ c: 180, h: 104 }],
  top: [{ c: 92, h: 118 }],
  bottom: [{ c: 268, h: 118 }],
  wide: [{ c: 180, h: 196 }],
};
const HINT: Record<Pattern, string> = {
  double: "SPLIT!", center: "MERGE!", top: "GO HIGH", bottom: "GO LOW", wide: "EITHER WAY",
};

export function InkSplit({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, size: 100, split: false });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef<Set<string>>(new Set());
  // y is the steering target; startY/blobY anchor a relative touch drag so
  // the blob doesn't jump to wherever the thumb landed. moved flips once
  // the finger travels past threshold (in game units) from startY — that
  // is what separates a steering drag from a tap-to-split.
  const drag = useRef<{
    id: number; relative: boolean; startY: number; y: number; blobY: number;
    threshold: number; moved: boolean; at: number;
  } | null>(null);
  const st = useRef({
    y: 180, vy: 0, size: 31, split: false, offset: 0,
    walls: [] as Wall[], drops: [] as Drop[], wallIn: 1.6, dropIn: 2,
    dist: 0, speed: 228, invuln: 0, dropsGot: 0, wallsPassed: 0, shake: 0,
  });

  const start = useCallback(() => {
    const s = st.current;
    s.y = 180; s.vy = 0; s.size = 31; s.split = false; s.offset = 0;
    s.walls = []; s.drops = []; s.wallIn = 1.7; s.dropIn = 1.2;
    s.dist = 0; s.speed = 228; s.invuln = 0; s.dropsGot = 0; s.wallsPassed = 0; s.shake = 0;
    drag.current = null;
    reported.current = false;
    setHud({ score: 0, size: 100, split: false }); setPhase("playing");
  }, []);

  const toggle = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    s.split = !s.split;
    if (s.split) { s.size -= 2; sfx.split(); } else sfx.mergeBack();
    setHud((h) => ({ ...h, split: s.split }));
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawBlob = (x: number, y: number, r: number, wob: number) => {
      // a blob of black ink, outlined like a doodle, with a paper-white eye
      ctx.beginPath();
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        const rr = r * (1 + Math.sin(a * 3 + wob) * 0.07);
        const px = x + Math.cos(a) * rr * 1.12, py = y + Math.sin(a) * rr * 0.92;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = "#232323"; ctx.fill();
      ctx.strokeStyle = "#000000"; ctx.lineWidth = 2.4; ctx.lineJoin = "round"; ctx.stroke();
      ctx.strokeStyle = "rgba(255,255,255,0.55)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.34, Math.PI * 0.9, Math.PI * 1.55); ctx.stroke();
      ctx.fillStyle = "#f7f3e8";
      ctx.beginPath(); ctx.arc(x + r * 0.34, y - r * 0.14, Math.max(3.4, r * 0.19), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#232323";
      ctx.beginPath(); ctx.arc(x + r * 0.42, y - r * 0.14, Math.max(1.8, r * 0.09), 0, Math.PI * 2); ctx.fill();
    };

    // a rectangle drawn freehand: corners overshoot, edges wobble
    const sketchRect = (x: number, y: number, w: number, h: number, seed: number) => {
      const j = (n: number) => Math.sin(seed * 7 + n * 13.7) * 2.2;
      ctx.beginPath();
      ctx.moveTo(x + j(1), y + j(2));
      ctx.quadraticCurveTo(x + w / 2, y + j(3), x + w + j(4), y + j(5));
      ctx.quadraticCurveTo(x + w + j(6), y + h / 2, x + w + j(7), y + h + j(8));
      ctx.quadraticCurveTo(x + w / 2, y + h + j(9), x + j(10), y + h + j(11));
      ctx.quadraticCurveTo(x + j(12), y + h / 2, x + j(1), y + j(2));
      ctx.closePath();
    };

    const draw = () => {
      const s = st.current;
      ctx.save();
      if (s.shake > 0) ctx.translate((Math.random() - 0.5) * s.shake * 10, (Math.random() - 0.5) * s.shake * 8);
      // notebook paper: cream, ruled lines scrolling past, red margin
      ctx.fillStyle = "#f7f3e8"; ctx.fillRect(-12, -12, W + 24, H + 24);
      ctx.strokeStyle = "rgba(96,140,200,0.35)"; ctx.lineWidth = 1.4;
      for (let y = 36; y < H; y += 36) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(220,90,90,0.45)";
      ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(46, H); ctx.stroke();
      // faint pencil doodles drifting by
      ctx.strokeStyle = "rgba(90,83,72,0.4)"; ctx.lineWidth = 1.8; ctx.lineCap = "round";
      for (let i = 0; i < 8; i++) {
        const x = ((i * 211 - (s.dist * 0.4) % 1688) + 1688) % 1688 - 40;
        const y = 48 + ((i * 97) % 260);
        if (i % 2 === 0) {
          ctx.beginPath();
          for (let k = 0; k <= 20; k++) {
            const a = (k / 20) * Math.PI * 4, rr = 2 + k * 0.55;
            const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.stroke();
        } else {
          ctx.beginPath();
          for (let k = 0; k <= 10; k++) {
            const a = (k / 10) * Math.PI * 2 - Math.PI / 2;
            const rr = k % 2 === 0 ? 11 : 4.5;
            const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath(); ctx.stroke();
        }
      }
      // floor / ceiling — wobbly ink strokes
      ctx.strokeStyle = "#232323"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(0, 7);
      ctx.quadraticCurveTo(W / 3, 3, (2 * W) / 3, 8); ctx.quadraticCurveTo(W, 5, W, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, H - 7);
      ctx.quadraticCurveTo(W / 3, H - 3, (2 * W) / 3, H - 8); ctx.quadraticCurveTo(W, H - 5, W, H - 7); ctx.stroke();
      // drops — amber ink, outlined by hand
      for (const d of s.drops) {
        const p = 1 + Math.sin(performance.now() / 220 + d.x) * 0.15;
        ctx.fillStyle = "#f5b921";
        ctx.beginPath();
        ctx.moveTo(d.x, d.y - 11 * p);
        ctx.quadraticCurveTo(d.x + 8 * p, d.y + 2, d.x, d.y + 9 * p);
        ctx.quadraticCurveTo(d.x - 8 * p, d.y + 2, d.x, d.y - 11 * p);
        ctx.fill();
        ctx.strokeStyle = "#8a5a00"; ctx.lineWidth = 1.8; ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.8)";
        ctx.beginPath(); ctx.arc(d.x - 2.5, d.y + 1, 2, 0, Math.PI * 2); ctx.fill();
      }
      // walls with gaps + hint
      for (const wall of s.walls) {
        const gaps = GAPS[wall.pattern];
        let cursor = 0;
        const spans: [number, number][] = [];
        for (const g of [...gaps].sort((a, b) => a.c - b.c)) {
          spans.push([cursor, g.c - g.h / 2]);
          cursor = g.c + g.h / 2;
        }
        spans.push([cursor, H]);
        for (const [y0, y1] of spans) {
          if (y1 - y0 < 2) continue;
          // hatched pencil wall, sketched twice like a doodler would
          ctx.fillStyle = "rgba(90,83,72,0.16)";
          sketchRect(wall.x, y0, 28, y1 - y0, wall.x + y0); ctx.fill();
          ctx.strokeStyle = "#2b2b2b"; ctx.lineWidth = 2.6; ctx.lineJoin = "round";
          sketchRect(wall.x, y0, 28, y1 - y0, wall.x + y0); ctx.stroke();
          ctx.strokeStyle = "rgba(43,43,43,0.45)"; ctx.lineWidth = 1.6;
          ctx.save();
          sketchRect(wall.x, y0, 28, y1 - y0, wall.x + y0); ctx.clip();
          for (let hy = y0 - 28; hy < y1; hy += 11) {
            ctx.beginPath(); ctx.moveTo(wall.x - 4, hy + 28); ctx.lineTo(wall.x + 32, hy); ctx.stroke();
          }
          ctx.restore();
        }
        for (const g of gaps) {
          ctx.fillStyle = "rgba(74,160,90,0.13)";
          ctx.fillRect(wall.x, g.c - g.h / 2, 28, g.h);
          ctx.strokeStyle = "#3d8b4f"; ctx.lineWidth = 3; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(wall.x - 5, g.c - g.h / 2 - 1);
          ctx.quadraticCurveTo(wall.x + 14, g.c - g.h / 2 - 4, wall.x + 33, g.c - g.h / 2 - 1); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(wall.x - 5, g.c + g.h / 2 + 1);
          ctx.quadraticCurveTo(wall.x + 14, g.c + g.h / 2 + 4, wall.x + 33, g.c + g.h / 2 + 1); ctx.stroke();
        }
        if (wall.x > BX + 60 && wall.x < W - 40) {
          ctx.fillStyle = "#b03a3a";
          ctx.font = "700 26px 'Caveat', cursive";
          ctx.textAlign = "center";
          ctx.fillText(HINT[wall.pattern], wall.x + 14, 34);
        }
      }
      // blob(s)
      const wob = performance.now() / 160;
      const blink = s.invuln > 0 && Math.floor(performance.now() / 100) % 2 === 0;
      if (!blink) {
        if (s.offset > 2) {
          // stretchy strand between halves
          ctx.strokeStyle = "#232323"; ctx.globalAlpha = 0.8;
          ctx.lineWidth = Math.max(2, s.size * 0.34 * (1 - s.offset / 90));
          ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(BX, s.y - s.offset); ctx.lineTo(BX, s.y + s.offset); ctx.stroke();
          ctx.globalAlpha = 1;
          drawBlob(BX, s.y - s.offset, s.size * 0.64, wob);
          drawBlob(BX, s.y + s.offset, s.size * 0.64, wob + 2);
        } else {
          drawBlob(BX, s.y, s.size, wob);
        }
      }
      ctx.restore();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.speed = Math.min(360, s.speed + dt * 3.2);
      s.dist += s.speed * dt;
      s.invuln = Math.max(0, s.invuln - dt);
      s.shake = Math.max(0, s.shake - dt * 3);
      // steering
      let ay = 0;
      if (keys.current.has("up")) ay -= 1500;
      if (keys.current.has("down")) ay += 1500;
      if (drag.current?.moved) {
        const target = drag.current.y;
        s.vy += (target - s.y) * 14 * dt;
        s.vy *= Math.pow(0.0018, dt); // strong damping toward finger
      }
      s.vy += ay * dt;
      s.vy *= Math.pow(0.02, dt);
      s.y += s.vy * dt;
      const margin = s.size * 0.7 + s.offset;
      s.y = Math.min(H - margin, Math.max(margin, s.y));
      // split animation
      const targetOffset = s.split ? 72 : 0;
      s.offset += (targetOffset - s.offset) * Math.min(1, dt * 9);
      if (Math.abs(s.offset - targetOffset) < 0.6) s.offset = targetOffset;
      // walls
      s.wallIn -= dt;
      if (s.wallIn <= 0) {
        const patterns: Pattern[] = ["double", "center", "top", "bottom", "wide", "double", "center"];
        const pattern = patterns[Math.floor(Math.random() * patterns.length)] ?? "wide";
        s.walls.push({ x: W + 40, pattern, passed: false });
        s.wallIn = (2.45 + Math.random() * 0.5) * (250 / s.speed);
      }
      s.dropIn -= dt;
      if (s.dropIn <= 0) {
        s.drops.push({ x: W + 30, y: 60 + Math.random() * (H - 120) });
        s.dropIn = 1.6 + Math.random() * 1.6;
      }
      for (const wall of s.walls) wall.x -= s.speed * dt;
      for (const d of s.drops) d.x -= s.speed * dt;
      s.walls = s.walls.filter((w) => w.x > -60);
      const blobYs = s.offset > 8
        ? [{ y: s.y - s.offset, r: s.size * 0.64 }, { y: s.y + s.offset, r: s.size * 0.64 }]
        : [{ y: s.y, r: s.size }];
      s.drops = s.drops.filter((d) => {
        if (d.x < -30) return false;
        if (blobYs.some((b) => Math.hypot(d.x - BX, d.y - b.y) < b.r + 12)) {
          s.dropsGot += 1; s.size = Math.min(37, s.size + 3); sfx.eat();
          return false;
        }
        return true;
      });
      // wall collision
      for (const wall of s.walls) {
        if (!wall.passed && wall.x + 28 < BX) { wall.passed = true; s.wallsPassed += 1; }
        if (s.invuln > 0) continue;
        if (wall.x > BX + s.size || wall.x + 28 < BX - s.size) continue;
        const gaps = GAPS[wall.pattern];
        for (const b of blobYs) {
          if (wall.x > BX + b.r * 0.8 || wall.x + 28 < BX - b.r * 0.8) continue;
          const inGap = gaps.some((g) => b.y - b.r * 0.82 > g.c - g.h / 2 && b.y + b.r * 0.82 < g.c + g.h / 2);
          if (!inGap) {
            s.size -= 8; s.invuln = 1.3; s.shake = 1; sfx.thud();
            break;
          }
        }
      }
      const score = Math.floor(s.dist / 14) + s.dropsGot * 25 + s.wallsPassed * 15;
      if (s.size < 15) {
        setPhase("over"); sfx.over();
        if (!reported.current && score > 0) {
          reported.current = true;
          onScore(score, `${s.wallsPassed} walls · ${s.dropsGot} ink drops`);
        }
      }
      setHud({ score, size: Math.max(0, Math.round(((s.size - 14) / 23) * 100)), split: s.split });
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
      if (e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); keys.current.add("up"); }
      if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); keys.current.add("down"); }
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) toggle(); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w") keys.current.delete("up");
      if (e.key === "ArrowDown" || e.key === "s") keys.current.delete("down");
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [toggle]);

  const toGameY = (e: React.PointerEvent) => {
    const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    return ((e.clientY - rect.top) / rect.height) * H;
  };

  const beginDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    if (drag.current) return; // a second thumb (e.g. on SPLIT) must not reset steering
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    const rect = (e.currentTarget as HTMLCanvasElement).getBoundingClientRect();
    const y = toGameY(e);
    drag.current = {
      id: e.pointerId, relative: e.pointerType === "touch",
      startY: y, y: st.current.y, blobY: st.current.y,
      // ~12 CSS px of travel, whatever the canvas scale — forgiving for
      // thumb jitter, quick enough that steering still feels immediate.
      threshold: (12 * H) / Math.max(1, rect.height),
      moved: false, at: performance.now(),
    };
  };
  const moveDrag = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const y = toGameY(e);
    if (Math.abs(y - d.startY) > d.threshold) d.moved = true;
    if (d.moved) {
      d.y = d.relative
        ? Math.min(H, Math.max(0, d.blobY + (y - d.startY)))
        : y;
    }
  };
  const endDrag = (e: React.PointerEvent, tap: boolean) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    // A quick, near-stationary press is a tap; a long hold that never
    // steered shouldn't split on release.
    if (tap && !d.moved && performance.now() - d.at < 600) toggle();
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="doodle" items={[
        { label: "SCORE", value: hud.score },
        { label: "INK", value: `${hud.size}%`, color: hud.size < 30 ? "#b03a3a" : undefined },
        { label: "FORM", value: hud.split ? "SPLIT" : "WHOLE" },
        { label: "BEST", value: Math.max(best, hud.score), color: "#8a5a00" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] rotate-[-0.4deg] overflow-hidden rounded-[6px] border-2 border-[#d8cfb8] bg-[#f7f3e8] shadow-[0_12px_28px_rgba(0,0,0,0.45)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Ink Split game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={beginDrag}
          onPointerMove={moveDrag}
          onPointerUp={(e) => endDrag(e, true)}
          onPointerLeave={(e) => endDrag(e, false)}
          onPointerCancel={(e) => endDrag(e, false)} />
        {phase === "ready" && <Overlay theme="doodle" accent={accent} title="INK SPLIT" sub="You're a blob. Some walls have two small gaps — split in two to slip through. Others have one big gap — merge back together. Splitting costs ink, amber drops restore it, and walls tear chunks off you." actionLabel="Insert coin · Splodge" onAction={start} />}
        {phase === "over" && <Overlay theme="doodle" accent={accent} title="ALL SPLIT UP" sub={`Score ${hud.score}. You ran out of ink — grab more drops next run.`} actionLabel="Splodge again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <PadButton theme="doodle" label="Steer up" onPress={() => { st.current.vy = -330; }}><ChevronUp size={26} /></PadButton>
        <PadButton theme="doodle" label="Split or merge" wide onPress={toggle}>
          <span className="inline-flex items-center gap-2 font-hand text-2xl font-bold">
            <Split size={19} /> {hud.split ? "MERGE" : "SPLIT"}
          </span>
        </PadButton>
        <PadButton theme="doodle" label="Steer down" onPress={() => { st.current.vy = 330; }}><ChevronDown size={26} /></PadButton>
      </div>
      <p className="game-hint text-center font-hand text-xl text-[#a89a7d]">Drag up / down to steer · quick tap or the SPLIT pad to split / merge · ↑ ↓ + Space also work</p>
    </div>
  );
}
