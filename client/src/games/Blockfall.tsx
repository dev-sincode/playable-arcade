import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ChevronDown, ChevronLeft, ChevronRight, Pause, Play, RotateCw } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const COLS = 10, ROWS = 20, CELL = 24, W = COLS * CELL, H = ROWS * CELL;

const SHAPES: { cells: [number, number][]; color: string }[] = [
  { cells: [[0, 1], [1, 1], [2, 1], [3, 1]], color: "#2a9d8f" },
  { cells: [[0, 0], [0, 1], [1, 1], [2, 1]], color: "#457b9d" },
  { cells: [[2, 0], [0, 1], [1, 1], [2, 1]], color: "#e76f51" },
  { cells: [[1, 0], [2, 0], [1, 1], [2, 1]], color: "#e9c46a" },
  { cells: [[1, 0], [2, 0], [0, 1], [1, 1]], color: "#6a994e" },
  { cells: [[1, 0], [0, 1], [1, 1], [2, 1]], color: "#7f6a93" },
  { cells: [[0, 0], [1, 0], [1, 1], [2, 1]], color: "#bc4749" },
];

type Grid = (string | null)[][];
const emptyGrid = (): Grid => Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null));

interface Piece { shape: number; cells: [number, number][]; x: number; y: number }

export function Blockfall({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const nextRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "paused" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, lines: 0, level: 1 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  // Board gesture: horizontal drag steps the piece column by column, a tap
  // rotates, and a downward flick (with no sideways step) hard-drops.
  const gesture = useRef<{ x: number; y: number; lastX: number; stepped: boolean } | null>(null);
  const st = useRef({
    grid: emptyGrid(), piece: null as Piece | null, next: Math.floor(Math.random() * 7),
    score: 0, lines: 0, level: 1, acc: 0, softDrop: false,
  });

  const collides = useCallback((cells: [number, number][], px: number, py: number) => {
    const g = st.current.grid;
    return cells.some(([cx, cy]) => {
      const x = px + cx, y = py + cy;
      return x < 0 || x >= COLS || y >= ROWS || (y >= 0 && g[y]?.[x] != null);
    });
  }, []);

  const spawn = useCallback((): boolean => {
    const s = st.current;
    const shape = s.next;
    s.next = Math.floor(Math.random() * 7);
    const def = SHAPES[shape];
    if (!def) return false;
    const piece: Piece = { shape, cells: def.cells.map((c) => [...c] as [number, number]), x: 3, y: -1 };
    s.piece = piece;
    return !collides(piece.cells, piece.x, piece.y);
  }, [collides]);

  const lock = useCallback(() => {
    const s = st.current;
    const p = s.piece; if (!p) return;
    const color = SHAPES[p.shape]?.color ?? accent;
    for (const [cx, cy] of p.cells) {
      const x = p.x + cx, y = p.y + cy;
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) {
        const row = s.grid[y]; if (row) row[x] = color;
      }
    }
    const kept = s.grid.filter((row) => row.some((c) => c == null));
    const cleared = ROWS - kept.length;
    while (kept.length < ROWS) kept.unshift(Array.from({ length: COLS }, () => null));
    s.grid = kept;
    if (cleared > 0) {
      s.lines += cleared;
      s.score += [0, 100, 300, 500, 800][cleared]! * s.level;
      s.level = Math.floor(s.lines / 10) + 1;
      sfx.clear();
    } else sfx.lock();
    setHud({ score: s.score, lines: s.lines, level: s.level });
    if (!spawn()) {
      setPhase("over"); sfx.over();
      if (!reported.current && s.score > 0) { reported.current = true; onScore(s.score, `${s.lines} lines · level ${s.level}`); }
    }
  }, [accent, onScore, spawn]);

  const move = useCallback((dx: number) => {
    const s = st.current; const p = s.piece;
    if (!p || phaseRef.current !== "playing") return;
    if (!collides(p.cells, p.x + dx, p.y)) { p.x += dx; sfx.move(); }
  }, [collides]);

  const rotate = useCallback(() => {
    const s = st.current; const p = s.piece;
    if (!p || phaseRef.current !== "playing") return;
    const rotated = p.cells.map(([x, y]) => [2 - y, x] as [number, number]);
    for (const kick of [0, -1, 1, -2, 2]) {
      if (!collides(rotated, p.x + kick, p.y)) { p.cells = rotated; p.x += kick; sfx.rotate(); return; }
    }
  }, [collides]);

  const stepDown = useCallback(() => {
    const s = st.current; const p = s.piece;
    if (!p) return;
    if (!collides(p.cells, p.x, p.y + 1)) p.y += 1;
    else lock();
  }, [collides, lock]);

  const hardDrop = useCallback(() => {
    const s = st.current; const p = s.piece;
    if (!p || phaseRef.current !== "playing") return;
    let dist = 0;
    while (!collides(p.cells, p.x, p.y + 1)) { p.y += 1; dist += 1; }
    s.score += dist * 2;
    setHud({ score: s.score, lines: s.lines, level: s.level });
    lock();
  }, [collides, lock]);

  const start = useCallback(() => {
    const s = st.current;
    s.grid = emptyGrid(); s.score = 0; s.lines = 0; s.level = 1; s.acc = 0;
    s.next = Math.floor(Math.random() * 7);
    spawn(); reported.current = false;
    setHud({ score: 0, lines: 0, level: 1 }); setPhase("playing");
  }, [spawn]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const cell = (c: CanvasRenderingContext2D, x: number, y: number, color: string, size = CELL, ghost = false) => {
      // flat matte block; the ghost piece is just an outline
      if (ghost) {
        c.strokeStyle = color; c.globalAlpha = 0.55; c.lineWidth = 1.6;
        roundRect(c, x * size + 2.5, y * size + 2.5, size - 5, size - 5, 3); c.stroke();
        c.globalAlpha = 1;
        return;
      }
      c.fillStyle = color;
      roundRect(c, x * size + 1, y * size + 1, size - 2, size - 2, 3); c.fill();
    };

    const draw = () => {
      const s = st.current;
      ctx.fillStyle = "#fafaf8"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "#ececea"; ctx.lineWidth = 1;
      for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(x * CELL, 0); ctx.lineTo(x * CELL, H); ctx.stroke(); }
      for (let y = 1; y < ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL); ctx.lineTo(W, y * CELL); ctx.stroke(); }
      s.grid.forEach((row, y) => row.forEach((c, x) => { if (c) cell(ctx, x, y, c); }));
      const p = s.piece;
      if (p && phaseRef.current !== "over") {
        const color = SHAPES[p.shape]?.color ?? accent;
        let gy = p.y;
        while (!collides(p.cells, p.x, gy + 1)) gy += 1;
        if (gy !== p.y) for (const [cx, cy] of p.cells) if (gy + cy >= 0) cell(ctx, p.x + cx, gy + cy, color, CELL, true);
        for (const [cx, cy] of p.cells) if (p.y + cy >= 0) cell(ctx, p.x + cx, p.y + cy, color);
      }
      // next piece preview
      const nc = nextRef.current?.getContext("2d");
      if (nc) {
        nc.fillStyle = "#ffffff"; nc.fillRect(0, 0, 96, 72);
        const def = SHAPES[s.next];
        if (def) for (const [cx, cy] of def.cells) cell(nc, cx + 0.5, cy + 0.6, def.color, 20);
      }
    };

    const loop = (now: number) => {
      // Clamp dt so returning from a hidden tab doesn't drop the piece
      // many rows (or end the run) in one frame.
      const dt = Math.min(50, now - last); last = now;
      const s = st.current;
      if (phaseRef.current === "playing") {
        const interval = s.softDrop ? 36 : Math.max(90, 720 - (s.level - 1) * 65);
        s.acc += dt;
        while (s.acc >= interval && phaseRef.current === "playing") { s.acc -= interval; stepDown(); }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, collides, stepDown]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (phaseRef.current !== "playing") {
        if (e.key === " " && phaseRef.current !== "paused") { e.preventDefault(); start(); }
        return;
      }
      switch (e.key) {
        case "ArrowLeft": case "a": move(-1); e.preventDefault(); break;
        case "ArrowRight": case "d": move(1); e.preventDefault(); break;
        case "ArrowDown": case "s": st.current.softDrop = true; e.preventDefault(); break;
        case "ArrowUp": case "w": case "x": rotate(); e.preventDefault(); break;
        case " ": hardDrop(); e.preventDefault(); break;
      }
    };
    const up = (e: KeyboardEvent) => { if (e.key === "ArrowDown" || e.key === "s") st.current.softDrop = false; };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [hardDrop, move, rotate, start]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="flat" items={[
        { label: "SCORE", value: hud.score, color: "#111827" },
        { label: "LINES", value: hud.lines },
        { label: "LEVEL", value: hud.level },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b45309" },
      ]} />
      <div className="mx-auto flex items-start justify-center gap-2 sm:gap-3">
        <div className="game-frame relative overflow-hidden rounded-lg border border-[#e5e7eb] bg-[#fafaf8]">
          <canvas ref={canvasRef} width={W} height={H} aria-label="Blockfall game board"
            className="block h-auto w-[min(252px,calc(100vw-120px))] touch-none select-none sm:w-[240px]"
            onPointerDown={(e) => {
              if (phaseRef.current !== "playing") return;
              try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
              gesture.current = { x: e.clientX, y: e.clientY, lastX: e.clientX, stepped: false };
            }}
            onPointerMove={(e) => {
              const g = gesture.current;
              if (!g || phaseRef.current !== "playing") return;
              // One column per ~22px of sideways drag.
              while (Math.abs(e.clientX - g.lastX) >= 22) {
                const dir = Math.sign(e.clientX - g.lastX);
                move(dir);
                g.lastX += dir * 22;
                g.stepped = true;
              }
            }}
            onPointerUp={(e) => {
              const g = gesture.current; gesture.current = null;
              if (!g || phaseRef.current !== "playing") return;
              const dx = e.clientX - g.x, dy = e.clientY - g.y;
              if (!g.stepped && dy > 40 && dy > Math.abs(dx)) hardDrop();
              else if (!g.stepped && Math.max(Math.abs(dx), Math.abs(dy)) < 12) rotate();
            }}
            onPointerCancel={() => { gesture.current = null; }} />
          {phase === "ready" && <Overlay theme="flat" accent={accent} title="BLOCKFALL" sub="Stack the falling blocks and clear full lines. Four at once is the big one." actionLabel="Insert coin · Play" onAction={start} />}
          {phase === "paused" && <Overlay theme="flat" accent={accent} title="PAUSED" actionLabel="Resume" onAction={() => setPhase("playing")} />}
          {phase === "over" && <Overlay theme="flat" accent={accent} title="TOPPED OUT" sub={`Score ${hud.score} · ${hud.lines} lines · level ${hud.level}.`} actionLabel="Play again" onAction={start} />}
        </div>
        <div className="flex flex-col gap-2">
          <div className="rounded-lg border border-[#e5e7eb] bg-white p-2 text-center">
            <div className="pb-1 text-[10px] font-semibold tracking-[0.18em] text-[#9ca3af]">NEXT</div>
            <canvas ref={nextRef} width={96} height={72} aria-label="Next block preview" className="block h-auto w-[68px] sm:w-[96px]" />
          </div>
          {phase === "playing"
            ? <button type="button" onClick={() => setPhase("paused")} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-2 py-2 text-sm font-semibold text-[#1f2937] sm:px-3"><Pause size={15} /> Pause</button>
            : phase === "paused"
              ? <button type="button" onClick={() => setPhase("playing")} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#e5e7eb] bg-white px-2 py-2 text-sm font-semibold text-[#1f2937] sm:px-3"><Play size={15} /> Resume</button>
              : null}
        </div>
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[440px] gap-2">
        <PadButton theme="flat" label="Move left" onPress={() => move(-1)}><ChevronLeft size={26} /></PadButton>
        <PadButton theme="flat" label="Move right" onPress={() => move(1)}><ChevronRight size={26} /></PadButton>
        <PadButton theme="flat" label="Rotate block" onPress={rotate}><RotateCw size={24} /></PadButton>
        <HoldButton theme="flat" label="Soft drop" onHold={(held) => { st.current.softDrop = held; }}>
          <ChevronDown size={26} />
        </HoldButton>
        <PadButton theme="flat" label="Hard drop" onPress={hardDrop}><ArrowDownToLine size={24} /></PadButton>
      </div>
      <p className="game-hint text-center text-xs text-[#9ca3af]">Drag ← → move · tap rotate · flick ↓ drop · pad or arrow keys work too</p>
    </div>
  );
}
