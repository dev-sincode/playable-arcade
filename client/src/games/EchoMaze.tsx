import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Radar } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const COLS = 15, ROWS = 11, CELL = 40, W = COLS * CELL, H = ROWS * CELL;

interface Cell { n: boolean; e: boolean; s: boolean; w: boolean; seen: boolean }
interface Pulse { x: number; y: number; t: number }

function genMaze(): Cell[][] {
  const cells: Cell[][] = Array.from({ length: ROWS }, () =>
    Array.from({ length: COLS }, () => ({ n: true, e: true, s: true, w: true, seen: false })));
  const stack: [number, number][] = [[0, 0]];
  const start = cells[0]?.[0]; if (start) start.seen = true;
  while (stack.length) {
    const top = stack[stack.length - 1]; if (!top) break;
    const [cx, cy] = top;
    const dirs = [
      { dx: 0, dy: -1, a: "n" as const, b: "s" as const },
      { dx: 1, dy: 0, a: "e" as const, b: "w" as const },
      { dx: 0, dy: 1, a: "s" as const, b: "n" as const },
      { dx: -1, dy: 0, a: "w" as const, b: "e" as const },
    ].filter((d) => {
      const nx = cx + d.dx, ny = cy + d.dy;
      return nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && !cells[ny]?.[nx]?.seen;
    });
    if (!dirs.length) { stack.pop(); continue; }
    const d = dirs[Math.floor(Math.random() * dirs.length)]; if (!d) { stack.pop(); continue; }
    const cur = cells[cy]?.[cx], nxt = cells[cy + d.dy]?.[cx + d.dx];
    if (cur) cur[d.a] = false;
    if (nxt) { nxt[d.b] = false; nxt.seen = true; }
    stack.push([cx + d.dx, cy + d.dy]);
  }
  return cells;
}

export function EchoMaze({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, time: 100, level: 1 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  // Board gesture: a tap pulses; each ~28px swipe segment queues one step.
  const gesture = useRef<{ x: number; y: number; swiped: boolean } | null>(null);
  const st = useRef({
    maze: genMaze(), cx: 0, cy: 0, px: CELL / 2, py: CELL / 2,
    tx: 0, ty: 0, moving: false, queue: [] as [number, number][],
    pulses: [] as Pulse[], pulseCd: 0, bump: null as null | { x1: number; y1: number; x2: number; y2: number; t: number },
    bumpCd: 0, score: 0, time: 100, level: 1, pulsesUsed: 0, flash: 0,
  });

  const newLevel = useCallback(() => {
    const s = st.current;
    s.maze = genMaze(); s.cx = 0; s.cy = 0; s.tx = 0; s.ty = 0;
    s.px = CELL / 2; s.py = CELL / 2; s.moving = false; s.queue = []; s.pulses = [];
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.score = 0; s.time = 100; s.level = 1; s.pulsesUsed = 0; s.pulseCd = 0;
    reported.current = false; newLevel();
    setHud({ score: 0, time: 100, level: 1 }); setPhase("playing");
  }, [newLevel]);

  const pulse = useCallback(() => {
    const s = st.current;
    if (phaseRef.current !== "playing") { start(); return; }
    if (s.pulseCd > 0) return;
    s.pulseCd = 0.75; s.pulsesUsed += 1;
    s.pulses.push({ x: s.px, y: s.py, t: 0 });
    sfx.sonar();
  }, [start]);

  const move = useCallback((dx: number, dy: number) => {
    if (phaseRef.current !== "playing") return;
    const s = st.current;
    if (s.queue.length < 3) s.queue.push([dx, dy]);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const wallAlpha = (mx: number, my: number) => {
      const s = st.current;
      let a = 0.045;
      const dp = Math.hypot(mx - s.px, my - s.py);
      if (dp < 78) a = Math.max(a, 0.55 * (1 - dp / 78));
      for (const p of s.pulses) {
        const d = Math.hypot(mx - p.x, my - p.y);
        const ring = p.t * 340;
        const wave = Math.max(0, 1 - Math.abs(d - ring) / 130);
        const fade = Math.max(0, 1 - p.t / 1.5);
        a = Math.max(a, wave * fade);
      }
      return a;
    };

    const draw = () => {
      const s = st.current;
      ctx.fillStyle = "#050505"; ctx.fillRect(0, 0, W, H);
      // faint floor grid
      ctx.fillStyle = "rgba(255,255,255,0.018)";
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
        if ((x + y) % 2 === 0) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      // exit beacon — a white ink diamond, always faintly visible
      const ex = (COLS - 0.5) * CELL, ey = (ROWS - 0.5) * CELL;
      const bp = 0.4 + Math.sin(performance.now() / 320) * 0.22;
      ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = bp; ctx.lineWidth = 2;
      const dr = 11 + Math.sin(performance.now() / 320) * 2.5;
      ctx.beginPath();
      ctx.moveTo(ex, ey - dr); ctx.lineTo(ex + dr, ey); ctx.lineTo(ex, ey + dr); ctx.lineTo(ex - dr, ey);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(ex - 2.5, ey - 2.5, 5, 5);
      ctx.globalAlpha = 1;
      // walls
      ctx.lineCap = "square";
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const c = s.maze[y]?.[x]; if (!c) continue;
        const x0 = x * CELL, y0 = y * CELL;
        const segs: [boolean, number, number, number, number][] = [
          [c.n, x0, y0, x0 + CELL, y0],
          [c.w, x0, y0, x0, y0 + CELL],
          [x === COLS - 1 && c.e, x0 + CELL, y0, x0 + CELL, y0 + CELL],
          [y === ROWS - 1 && c.s, x0, y0 + CELL, x0 + CELL, y0 + CELL],
        ];
        for (const [on, x1, y1, x2, y2] of segs) {
          if (!on) continue;
          const a = wallAlpha((x1 + x2) / 2, (y1 + y2) / 2);
          if (a < 0.03) continue;
          ctx.strokeStyle = "#f5f5f0"; ctx.globalAlpha = a;
          ctx.lineWidth = a > 0.55 ? 4.5 : 3;
          ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      // bumped wall flashes
      if (s.bump) {
        ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = Math.max(0, 1 - s.bump.t / 0.45);
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(s.bump.x1, s.bump.y1); ctx.lineTo(s.bump.x2, s.bump.y2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // sonar rings
      for (const p of s.pulses) {
        // sharp double ring, like a struck ink circle
        ctx.strokeStyle = "#ffffff";
        ctx.globalAlpha = Math.max(0, 0.75 * (1 - p.t / 1.5));
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.t * 340, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = Math.max(0, 0.3 * (1 - p.t / 1.5));
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, p.t * 340 - 14), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // player — a white ink dot with a black core, faint halo only
      const glow = ctx.createRadialGradient(s.px, s.py, 0, s.px, s.py, 78);
      glow.addColorStop(0, "rgba(255,255,255,0.14)"); glow.addColorStop(1, "transparent");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(s.px, s.py, 78, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath(); ctx.arc(s.px, s.py, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#050505";
      ctx.beginPath(); ctx.arc(s.px, s.py, 4.5, 0, Math.PI * 2); ctx.fill();
      if (s.flash > 0) {
        ctx.fillStyle = `rgba(255,255,255,${s.flash * 0.4})`; ctx.fillRect(0, 0, W, H);
      }
    };

    const tryStep = (dx: number, dy: number) => {
      const s = st.current;
      const c = s.maze[s.cy]?.[s.cx]; if (!c) return;
      const blocked = dx === 1 ? c.e : dx === -1 ? c.w : dy === 1 ? c.s : c.n;
      if (blocked) {
        if (s.bumpCd <= 0) {
          s.bumpCd = 0.3; sfx.thud();
          const x0 = s.cx * CELL, y0 = s.cy * CELL;
          s.bump = dx === 1 ? { x1: x0 + CELL, y1: y0, x2: x0 + CELL, y2: y0 + CELL, t: 0 }
            : dx === -1 ? { x1: x0, y1: y0, x2: x0, y2: y0 + CELL, t: 0 }
            : dy === 1 ? { x1: x0, y1: y0 + CELL, x2: x0 + CELL, y2: y0 + CELL, t: 0 }
            : { x1: x0, y1: y0, x2: x0 + CELL, y2: y0, t: 0 };
        }
        return;
      }
      s.tx = s.cx + dx; s.ty = s.cy + dy; s.moving = true; sfx.move();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time -= dt; s.pulseCd -= dt; s.bumpCd -= dt;
      if (s.bump) { s.bump.t += dt; if (s.bump.t > 0.45) s.bump = null; }
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 2);
      for (const p of s.pulses) p.t += dt;
      s.pulses = s.pulses.filter((p) => p.t < 1.5);
      if (s.time <= 0) {
        s.time = 0; setPhase("over"); sfx.over();
        if (!reported.current && s.score > 0) {
          reported.current = true;
          onScore(s.score, `Maze ${s.level} · ${s.pulsesUsed} pulses`);
        }
        setHud({ score: s.score, time: 0, level: s.level });
        return;
      }
      if (!s.moving) {
        const next = s.queue.shift();
        if (next) tryStep(next[0], next[1]);
      }
      if (s.moving) {
        const gx = (s.tx + 0.5) * CELL, gy = (s.ty + 0.5) * CELL;
        const dx = gx - s.px, dy = gy - s.py;
        const d = Math.hypot(dx, dy), travel = 215 * dt;
        if (d <= travel) {
          s.px = gx; s.py = gy; s.cx = s.tx; s.cy = s.ty; s.moving = false;
          if (s.cx === COLS - 1 && s.cy === ROWS - 1) {
            const gained = 300 + s.level * 100;
            s.score += gained; s.time += 14; s.level += 1; s.flash = 1;
            sfx.win(); newLevel();
          }
        } else { s.px += (dx / d) * travel; s.py += (dy / d) * travel; }
      }
      setHud({ score: s.score, time: Math.ceil(s.time), level: s.level });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, newLevel]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const map: Record<string, [number, number]> = {
        ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
        w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
      };
      const d = map[e.key];
      if (d) { e.preventDefault(); move(d[0], d[1]); }
      if (e.key === " ") { e.preventDefault(); if (!e.repeat) pulse(); }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [move, pulse]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="ink" items={[
        { label: "SCORE", value: hud.score },
        { label: "TIME", value: `${hud.time}s`, color: hud.time <= 15 ? "#ffffff" : undefined },
        { label: "MAZE", value: hud.level },
        { label: "BEST", value: Math.max(best, hud.score), color: "#a3a3a3" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[600px] overflow-hidden rounded-none border-2 border-white/70 bg-black">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Echo Maze game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => {
            e.preventDefault();
            if (phaseRef.current !== "playing") { pulse(); return; }
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
            gesture.current = { x: e.clientX, y: e.clientY, swiped: false };
          }}
          onPointerMove={(e) => {
            const g = gesture.current;
            if (!g || phaseRef.current !== "playing") return;
            const dx = e.clientX - g.x, dy = e.clientY - g.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
            if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx), 0); else move(0, Math.sign(dy));
            // Re-anchor so a longer drag queues further steps.
            gesture.current = { x: e.clientX, y: e.clientY, swiped: true };
          }}
          onPointerUp={(e) => {
            const g = gesture.current; gesture.current = null;
            if (!g || g.swiped || phaseRef.current !== "playing") return;
            if (Math.max(Math.abs(e.clientX - g.x), Math.abs(e.clientY - g.y)) < 14) pulse();
          }}
          onPointerCancel={() => { gesture.current = null; }} />
        {phase === "ready" && <Overlay theme="ink" accent={accent} title="ECHO MAZE" sub="The maze is invisible. Tap the board to send a sonar pulse that flashes the walls — then swipe to navigate by memory to the white diamond. Each maze cleared adds 14 seconds." actionLabel="Insert coin · Listen" onAction={start} />}
        {phase === "over" && <Overlay theme="ink" accent={accent} title="SILENCE" sub={`Score ${hud.score} — you reached maze ${hud.level}. The walls were there all along.`} actionLabel="Pulse again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto grid w-full max-w-[300px] grid-cols-3 gap-2">
        <span />
        <PadButton theme="ink" label="Move up" onPress={() => move(0, -1)}><ChevronUp size={26} /></PadButton>
        <span />
        <PadButton theme="ink" label="Move left" onPress={() => move(-1, 0)}><ChevronLeft size={26} /></PadButton>
        <PadButton theme="ink" label="Send sonar pulse" onPress={pulse}><Radar size={24} /></PadButton>
        <PadButton theme="ink" label="Move right" onPress={() => move(1, 0)}><ChevronRight size={26} /></PadButton>
        <span />
        <PadButton theme="ink" label="Move down" onPress={() => move(0, 1)}><ChevronDown size={26} /></PadButton>
        <span />
      </div>
      <p className="game-hint text-center text-xs tracking-wide text-[#8a8a8a]">Swipe to move · tap the board to pulse · pad / arrows work too · bumping a wall flashes it white</p>
    </div>
  );
}
