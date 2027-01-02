import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Pause, Play } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const COLS = 18, ROWS = 18, CELL = 26, W = COLS * CELL, H = ROWS * CELL;
type Pt = { x: number; y: number };

export function Snake({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "paused" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, length: 3 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const touchStart = useRef<Pt | null>(null);
  const st = useRef({
    snake: [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }] as Pt[],
    dir: { x: 1, y: 0 }, queue: [] as Pt[], food: { x: 13, y: 9 } as Pt,
    score: 0, tickMs: 150, acc: 0,
  });

  const placeFood = useCallback(() => {
    const s = st.current;
    for (;;) {
      const p = { x: Math.floor(Math.random() * COLS), y: Math.floor(Math.random() * ROWS) };
      if (!s.snake.some((seg) => seg.x === p.x && seg.y === p.y)) { s.food = p; return; }
    }
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.snake = [{ x: 8, y: 9 }, { x: 7, y: 9 }, { x: 6, y: 9 }];
    s.dir = { x: 1, y: 0 }; s.queue = []; s.score = 0; s.tickMs = 150; s.acc = 0;
    placeFood(); reported.current = false;
    setHud({ score: 0, length: 3 }); setPhase("playing");
  }, [placeFood]);

  const turn = useCallback((x: number, y: number) => {
    const s = st.current;
    const last = s.queue[s.queue.length - 1] ?? s.dir;
    if (last.x === -x && last.y === -y) return;
    if (last.x === x && last.y === y) return;
    if (s.queue.length < 3) s.queue.push({ x, y });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      // old phone LCD: pale green glass, one ink colour, square pixels
      ctx.fillStyle = "#c7f0d8"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(67,82,61,0.10)";
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++)
        if ((x + y) % 2 === 0) ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      ctx.strokeStyle = "rgba(67,82,61,0.55)"; ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, W - 3, H - 3);
      // food — a blinking pixel cross, like the original
      const fx = s.food.x * CELL, fy = s.food.y * CELL;
      if (Math.floor(performance.now() / 320) % 2 === 0) {
        ctx.fillStyle = "#22301f";
        ctx.fillRect(fx + 9, fy + 3, 8, 20);
        ctx.fillRect(fx + 3, fy + 9, 20, 8);
        ctx.fillStyle = "#c7f0d8";
        ctx.fillRect(fx + 11, fy + 11, 4, 4);
      }
      // snake — solid ink blocks, head a touch larger
      s.snake.forEach((seg, i) => {
        ctx.fillStyle = "#22301f";
        const pad = i === 0 ? 1 : 2.5;
        ctx.fillRect(seg.x * CELL + pad, seg.y * CELL + pad, CELL - pad * 2, CELL - pad * 2);
        if (i > 0) {
          ctx.fillStyle = "rgba(199,240,216,0.5)";
          ctx.fillRect(seg.x * CELL + 6, seg.y * CELL + 6, 4, 4);
        }
      });
      const head = s.snake[0];
      if (head) {
        ctx.fillStyle = "#c7f0d8";
        const ex = s.dir.x * 3, ey = s.dir.y * 3;
        ctx.fillRect(head.x * CELL + 6 + ex, head.y * CELL + 7 + ey, 5, 5);
        ctx.fillRect(head.x * CELL + 15 + ex, head.y * CELL + 7 + ey, 5, 5);
      }
    };

    const tick = () => {
      const s = st.current;
      const next = s.queue.shift();
      if (next) s.dir = next;
      const head = s.snake[0]; if (!head) return;
      const nh = { x: head.x + s.dir.x, y: head.y + s.dir.y };
      const eats = nh.x === s.food.x && nh.y === s.food.y;
      const body = eats ? s.snake : s.snake.slice(0, -1);
      if (nh.x < 0 || nh.y < 0 || nh.x >= COLS || nh.y >= ROWS || body.some((seg) => seg.x === nh.x && seg.y === nh.y)) {
        setPhase("over"); sfx.over();
        if (!reported.current && s.score > 0) { reported.current = true; onScore(s.score, `Length ${s.snake.length}`); }
        return;
      }
      s.snake.unshift(nh);
      if (eats) {
        s.score += 10; s.tickMs = Math.max(72, s.tickMs - 3); placeFood(); sfx.eat();
      } else s.snake.pop();
      setHud({ score: s.score, length: s.snake.length });
    };

    const loop = (now: number) => {
      // Clamp dt so returning from a hidden tab doesn't fast-forward the
      // snake into a wall.
      const dt = Math.min(50, now - last); last = now;
      const s = st.current;
      if (phaseRef.current === "playing") {
        s.acc += dt;
        while (s.acc >= s.tickMs && phaseRef.current === "playing") { s.acc -= s.tickMs; tick(); }
      }
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, placeFood]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const map: Record<string, Pt> = {
        ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
        w: { x: 0, y: -1 }, s: { x: 0, y: 1 }, a: { x: -1, y: 0 }, d: { x: 1, y: 0 },
      };
      const d = map[e.key];
      if (d) { e.preventDefault(); if (phaseRef.current === "playing") turn(d.x, d.y); }
      if (e.key === " " && phaseRef.current !== "playing" && phaseRef.current !== "paused") { e.preventDefault(); start(); }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [start, turn]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="nokia" items={[
        { label: "SCORE", value: hud.score },
        { label: "LENGTH", value: hud.length },
        { label: "BEST", value: Math.max(best, hud.score) },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[468px] overflow-hidden rounded-[28px] border-[6px] border-[#2e3a2c] bg-[#c7f0d8] shadow-[inset_0_0_24px_rgba(67,82,61,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Snake Circuit game board"
          className="pixelated block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { touchStart.current = { x: e.clientX, y: e.clientY }; }}
          onPointerMove={(e) => {
            // Turn as soon as a swipe is clear (18px), then re-anchor so one
            // continuous drag can queue a second turn (e.g. right then up).
            const t = touchStart.current;
            if (!t || phaseRef.current !== "playing") return;
            const dx = e.clientX - t.x, dy = e.clientY - t.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
            if (Math.abs(dx) > Math.abs(dy)) turn(Math.sign(dx), 0); else turn(0, Math.sign(dy));
            touchStart.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => { touchStart.current = null; }}
          onPointerCancel={() => { touchStart.current = null; }} />
        {phase === "ready" && <Overlay theme="nokia" accent={accent} title="SNAKE CIRCUIT" sub="Eat the blinking crosses to grow. Every bite makes you faster — walls and your own tail end the run." actionLabel="Insert coin · Play" onAction={start} />}
        {phase === "paused" && <Overlay theme="nokia" accent={accent} title="PAUSED" actionLabel="Resume" onAction={() => setPhase("playing")} />}
        {phase === "over" && <Overlay theme="nokia" accent={accent} title="CRASHED" sub={`Score ${hud.score} at length ${hud.length}.`} actionLabel="Play again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto grid w-full max-w-[300px] grid-cols-3 gap-2">
        <span />
        <PadButton theme="nokia" label="Move up" onPress={() => turn(0, -1)}><ChevronUp size={26} /></PadButton>
        <span />
        <PadButton theme="nokia" label="Move left" onPress={() => turn(-1, 0)}><ChevronLeft size={26} /></PadButton>
        {phase === "playing"
          ? <PadButton theme="nokia" label="Pause" onPress={() => setPhase("paused")}><Pause size={22} /></PadButton>
          : <PadButton theme="nokia" label="Resume or start" onPress={() => (phase === "paused" ? setPhase("playing") : start())}><Play size={22} /></PadButton>}
        <PadButton theme="nokia" label="Move right" onPress={() => turn(1, 0)}><ChevronRight size={26} /></PadButton>
        <span />
        <PadButton theme="nokia" label="Move down" onPress={() => turn(0, 1)}><ChevronDown size={26} /></PadButton>
        <span />
      </div>
      <p className="game-hint text-center font-lcd text-lg text-[#8fae9b]">Swipe, pad, or arrow / WASD keys</p>
    </div>
  );
}
