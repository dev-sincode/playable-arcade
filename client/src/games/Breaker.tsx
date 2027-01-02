import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay } from "./ui";

const W = 480, H = 560;
const ROW_COLORS = ["#ff004d", "#ff7a00", "#ffec27", "#00e436", "#29adff", "#7e2553", "#ff77a8", "#00c8c8"];
const ROW_DARK = ["#a3002f", "#a34e00", "#a39800", "#008751", "#1d6fa5", "#4d1733", "#a34d6e", "#007a7a"];

type Phase = "ready" | "playing" | "paused" | "over" | "won";

interface State {
  paddleX: number; ballX: number; ballY: number; vx: number; vy: number;
  bricks: boolean[]; cols: number; rows: number; score: number; lives: number; level: number;
  keys: Set<string>;
}

function makeBricks(cols: number, rows: number) { return Array.from({ length: cols * rows }, () => true); }

export function Breaker({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [hud, setHud] = useState({ score: 0, lives: 3, level: 1 });
  const reported = useRef(false);
  const st = useRef<State>({
    paddleX: W / 2, ballX: W / 2, ballY: H - 70, vx: 0, vy: 0,
    bricks: makeBricks(8, 6), cols: 8, rows: 6, score: 0, lives: 3, level: 1, keys: new Set(),
  });
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const resetBall = useCallback((s: State) => {
    const speed = 330 + (s.level - 1) * 45;
    const angle = -Math.PI / 2 + (Math.random() * 0.7 - 0.35);
    s.ballX = s.paddleX; s.ballY = H - 64;
    s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.score = 0; s.lives = 3; s.level = 1; s.rows = 6; s.bricks = makeBricks(s.cols, s.rows);
    s.paddleX = W / 2; resetBall(s);
    reported.current = false;
    setHud({ score: 0, lives: 3, level: 1 });
    setPhase("playing");
  }, [resetBall]);

  const finish = useCallback((won: boolean) => {
    const s = st.current;
    setPhase(won ? "won" : "over");
    if (!reported.current && s.score > 0) {
      reported.current = true;
      onScore(s.score, won ? `Cleared level ${s.level}` : `Reached level ${s.level}`);
    }
    if (won) sfx.win(); else sfx.over();
  }, [onScore]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      // pixel-art cabinet: flat black, chunky squares, hard bevels, no glow
      ctx.fillStyle = "#000000"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#1d2b53";
      for (let i = 0; i < 42; i++) ctx.fillRect((i * 97) % W, (i * 61) % H, 3, 3);
      ctx.fillStyle = "#5f574f";
      ctx.fillRect(0, 0, W, 6); ctx.fillRect(0, 0, 6, H); ctx.fillRect(W - 6, 0, 6, H);
      const bw = (W - 32) / s.cols, bh = 24;
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
        if (!s.bricks[r * s.cols + c]) continue;
        const x = Math.round(16 + c * bw + 2), y = 56 + r * (bh + 6);
        const wdt = Math.round(bw - 4);
        ctx.fillStyle = ROW_DARK[r % ROW_DARK.length] ?? "#333";
        ctx.fillRect(x, y, wdt, bh);
        ctx.fillStyle = ROW_COLORS[r % ROW_COLORS.length] ?? accent;
        ctx.fillRect(x, y, wdt - 4, bh - 4);
        ctx.fillStyle = "rgba(255,241,232,0.85)";
        ctx.fillRect(x + 3, y + 3, wdt - 16, 4);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(x + wdt - 14, y + bh - 9, 6, 3);
      }
      // paddle — segmented silver-and-red pixel bar
      const pw = 96;
      const px = Math.round(s.paddleX - pw / 2);
      ctx.fillStyle = "#000"; ctx.fillRect(px - 3, H - 45, pw + 6, 20);
      ctx.fillStyle = "#c2c3c7"; ctx.fillRect(px, H - 42, pw, 14);
      ctx.fillStyle = "#fff1e8"; ctx.fillRect(px, H - 42, pw, 4);
      ctx.fillStyle = "#ff004d";
      ctx.fillRect(px, H - 42, 12, 14); ctx.fillRect(px + pw - 12, H - 42, 12, 14);
      ctx.fillStyle = "#5f574f";
      for (let i = 1; i < 6; i++) ctx.fillRect(px + i * 16, H - 42, 2, 14);
      // ball — a square pixel with a darker corner
      const bx = Math.round(s.ballX) - 7, by = Math.round(s.ballY) - 7;
      ctx.fillStyle = "#ffec27"; ctx.fillRect(bx, by, 14, 14);
      ctx.fillStyle = "#fff1e8"; ctx.fillRect(bx, by, 9, 9);
      ctx.fillStyle = "#ff7a00"; ctx.fillRect(bx + 9, by + 9, 5, 5);
    };

    const step = (dt: number) => {
      const s = st.current;
      const pw = 96;
      if (s.keys.has("ArrowLeft")) s.paddleX -= 520 * dt;
      if (s.keys.has("ArrowRight")) s.paddleX += 520 * dt;
      s.paddleX = Math.max(pw / 2, Math.min(W - pw / 2, s.paddleX));

      s.ballX += s.vx * dt; s.ballY += s.vy * dt;
      if (s.ballX < 8) { s.ballX = 8; s.vx = Math.abs(s.vx); sfx.bounce(); }
      if (s.ballX > W - 8) { s.ballX = W - 8; s.vx = -Math.abs(s.vx); sfx.bounce(); }
      if (s.ballY < 8) { s.ballY = 8; s.vy = Math.abs(s.vy); sfx.bounce(); }

      // paddle bounce — angle depends on where it lands
      if (s.vy > 0 && s.ballY + 8 >= H - 42 && s.ballY < H - 24 && Math.abs(s.ballX - s.paddleX) <= pw / 2 + 6) {
        const rel = (s.ballX - s.paddleX) / (pw / 2);
        const speed = Math.min(620, Math.hypot(s.vx, s.vy) * 1.015);
        const angle = -Math.PI / 2 + rel * 1.05;
        s.vx = Math.cos(angle) * speed; s.vy = Math.sin(angle) * speed;
        s.ballY = H - 50; sfx.bounce();
      }

      // bricks
      const bw = (W - 32) / s.cols, bh = 24;
      outer: for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
        if (!s.bricks[r * s.cols + c]) continue;
        const x = 16 + c * bw + 2, y = 56 + r * (bh + 6);
        if (s.ballX + 8 > x && s.ballX - 8 < x + bw - 4 && s.ballY + 8 > y && s.ballY - 8 < y + bh) {
          s.bricks[r * s.cols + c] = false;
          s.score += (s.rows - r) * 10;
          const overlapTop = s.ballY + 8 - y, overlapBottom = y + bh - (s.ballY - 8);
          const overlapLeft = s.ballX + 8 - x, overlapRight = x + bw - 4 - (s.ballX - 8);
          if (Math.min(overlapLeft, overlapRight) < Math.min(overlapTop, overlapBottom)) s.vx = -s.vx;
          else s.vy = -s.vy;
          sfx.brick();
          setHud({ score: s.score, lives: s.lives, level: s.level });
          break outer;
        }
      }

      if (s.bricks.every((b) => !b)) {
        if (s.level >= 3) { finish(true); return; }
        s.level += 1; s.rows = Math.min(8, s.rows + 1); s.bricks = makeBricks(s.cols, s.rows);
        resetBall(s); setHud({ score: s.score, lives: s.lives, level: s.level }); sfx.clear();
      }

      if (s.ballY > H + 16) {
        s.lives -= 1;
        setHud({ score: s.score, lives: s.lives, level: s.level });
        if (s.lives <= 0) { finish(false); return; }
        sfx.over(); resetBall(s);
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, finish, resetBall]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { st.current.keys.add(e.key); e.preventDefault(); }
      if (e.key === " " && phaseRef.current !== "playing") { e.preventDefault(); start(); }
    };
    const up = (e: KeyboardEvent) => st.current.keys.delete(e.key);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start]);

  // Touch/pen drags are relative: remember where the finger grabbed
  // relative to the paddle and keep that offset, so the paddle doesn't
  // jump under (and get hidden by) the finger. Mouse keeps the classic
  // absolute hover mapping.
  const dragOffset = useRef<number | null>(null);
  const toGameX = (clientX: number): number | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;
    return ((clientX - rect.left) / rect.width) * W;
  };
  const setPaddle = (x: number) => {
    st.current.paddleX = Math.max(48, Math.min(W - 48, x));
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="pixel" items={[
        { label: "SCORE", value: hud.score, color: "#00e436" },
        { label: "LIVES", value: "■".repeat(Math.max(0, hud.lives)) || "—", color: "#ff004d" },
        { label: "LEVEL", value: hud.level },
        { label: "BEST", value: Math.max(best, hud.score), color: "#ffec27" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[480px] overflow-hidden rounded-none border-4 border-[#5f574f] shadow-[6px_6px_0_#000]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Neon Breaker game board"
          className="pixelated block h-auto w-full touch-none select-none"
          onPointerDown={(e) => {
            const gx = toGameX(e.clientX);
            if (gx == null) return;
            if (e.pointerType === "mouse") { setPaddle(gx); return; }
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* unsupported */ }
            dragOffset.current = st.current.paddleX - gx;
          }}
          onPointerMove={(e) => {
            const gx = toGameX(e.clientX);
            if (gx == null) return;
            if (e.pointerType === "mouse") { setPaddle(gx); return; }
            if (dragOffset.current != null) setPaddle(gx + dragOffset.current);
          }}
          onPointerUp={() => { dragOffset.current = null; }}
          onPointerCancel={() => { dragOffset.current = null; }} />
        {phase === "ready" && <Overlay theme="pixel" accent={accent} title="NEON BREAKER" sub="Slide to move the paddle. Clear every brick across 3 levels — don't let the ball past you." actionLabel="Insert coin · Play" onAction={start} />}
        {phase === "paused" && <Overlay theme="pixel" accent={accent} title="PAUSED" actionLabel="Resume" onAction={() => setPhase("playing")} />}
        {phase === "over" && <Overlay theme="pixel" accent={accent} title="GAME OVER" sub={`You scored ${hud.score} and reached level ${hud.level}.`} actionLabel="Play again" onAction={start} />}
        {phase === "won" && <Overlay theme="pixel" accent={accent} title="YOU WIN!" sub={`All 3 levels cleared with ${hud.score} points. The cabinet salutes you.`} actionLabel="Play again" onAction={start} />}
      </div>
      <div className="flex items-center justify-center gap-2">
        {phase === "playing" ? (
          <button type="button" onClick={() => setPhase("paused")} className="inline-flex items-center gap-2 rounded-none border-[3px] border-black bg-[#ffec27] px-5 py-2 font-pixel text-[10px] text-black shadow-[4px_4px_0_#000]"><Pause size={15} /> Pause</button>
        ) : phase === "paused" ? (
          <button type="button" onClick={() => setPhase("playing")} className="inline-flex items-center gap-2 rounded-none border-[3px] border-black bg-[#ffec27] px-5 py-2 font-pixel text-[10px] text-black shadow-[4px_4px_0_#000]"><Play size={15} /> Resume</button>
        ) : null}
        <p className="game-hint font-pixel text-[9px] leading-relaxed text-[#83769c]">DRAG TO SLIDE · MOUSE / ← → KEYS</p>
      </div>
    </div>
  );
}
