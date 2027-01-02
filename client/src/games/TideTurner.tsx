import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, ChevronLeft, ChevronRight } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;

interface Plat { x: number; y: number; w: number; floats: boolean }
interface Level {
  plats: Plat[]; start: { x: number; y: number }; goal: { x: number; y: number };
  shells: { x: number; y: number }[]; waterBase: number; waterAmp: number; period: number;
}

/* The tide breathes on a timer: water rises and falls, floating platforms
   ride it up and down, and a mistimed jump means a swim. */
const LEVELS: Level[] = [
  {
    plats: [
      { x: 0, y: 282, w: 130, floats: false },
      { x: 182, y: 268, w: 92, floats: true },
      { x: 324, y: 238, w: 92, floats: true },
      { x: 468, y: 258, w: 172, floats: false },
    ],
    start: { x: 56, y: 282 }, goal: { x: 592, y: 258 },
    shells: [{ x: 228, y: 214 }, { x: 370, y: 184 }],
    waterBase: 324, waterAmp: 32, period: 9,
  },
  {
    plats: [
      { x: 0, y: 246, w: 112, floats: false },
      { x: 162, y: 298, w: 88, floats: true },
      { x: 300, y: 214, w: 88, floats: true },
      { x: 438, y: 284, w: 88, floats: true },
      { x: 548, y: 216, w: 92, floats: false },
    ],
    start: { x: 50, y: 246 }, goal: { x: 600, y: 216 },
    shells: [{ x: 206, y: 240 }, { x: 344, y: 160 }, { x: 482, y: 228 }],
    waterBase: 320, waterAmp: 40, period: 8,
  },
  {
    plats: [
      { x: 0, y: 296, w: 104, floats: false },
      { x: 152, y: 238, w: 84, floats: true },
      { x: 286, y: 176, w: 84, floats: false },
      { x: 418, y: 258, w: 84, floats: true },
      { x: 534, y: 188, w: 106, floats: true },
    ],
    start: { x: 48, y: 296 }, goal: { x: 598, y: 188 },
    shells: [{ x: 194, y: 184 }, { x: 328, y: 122 }, { x: 460, y: 204 }],
    waterBase: 322, waterAmp: 44, period: 7.2,
  },
];

export function TideTurner({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "won">("ready");
  const [hud, setHud] = useState({ level: 1, shells: 0, tide: "—", score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false });
  const st = useRef({
    level: 0, x: 56, y: 282, vy: 0, grounded: true, standing: -1,
    t: 0, time: 0, splashes: 0, shells: new Set<string>(), face: 1, prevPlatY: 0,
  });

  const tideOffset = useCallback((lv: Level, t: number) =>
    Math.sin((t / lv.period) * Math.PI * 2) * lv.waterAmp, []);
  const platY = useCallback((lv: Level, p: Plat, t: number) =>
    p.floats ? p.y - tideOffset(lv, t) * 0.72 : p.y, [tideOffset]);

  const scoreOf = useCallback(() => {
    const s = st.current;
    return Math.max(0, s.level * 600 + s.shells.size * 150 - s.splashes * 75 - Math.floor(s.time) * 2);
  }, []);

  const loadLevel = useCallback((idx: number) => {
    const s = st.current;
    const lv = LEVELS[idx] ?? LEVELS[0]!;
    s.level = idx; s.x = lv.start.x; s.y = lv.start.y; s.vy = 0;
    s.grounded = true; s.standing = 0; s.t = 0;
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.time = 0; s.splashes = 0; s.shells = new Set();
    reported.current = false;
    loadLevel(0);
    setHud({ level: 1, shells: 0, tide: "—", score: 0 });
    setPhase("playing");
  }, [loadLevel]);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.grounded) { s.vy = -745; s.grounded = false; sfx.jump(); }
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      const waterY = lv.waterBase - tideOffset(lv, s.t);
      // ukiyo-e sky
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#f7e8c9"); sky.addColorStop(0.55, "#f3d9b8"); sky.addColorStop(1, "#e8f2ef");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#c0392b";
      ctx.beginPath(); ctx.arc(96, 70, 36, 0, Math.PI * 2); ctx.fill();
      // Mt Fuji
      ctx.fillStyle = "rgba(70,100,140,0.55)";
      ctx.beginPath();
      ctx.moveTo(300, 300); ctx.quadraticCurveTo(430, 130, 500, 118);
      ctx.quadraticCurveTo(570, 130, 660, 300); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.moveTo(462, 148); ctx.quadraticCurveTo(500, 118, 538, 148);
      ctx.quadraticCurveTo(518, 138, 500, 150); ctx.quadraticCurveTo(482, 138, 462, 148);
      ctx.closePath(); ctx.fill();
      // clouds as flat bands
      ctx.fillStyle = "rgba(255,251,240,0.85)";
      for (const [cx, cy, cw] of [[210, 64, 130], [470, 44, 160], [560, 96, 110]] as const) {
        roundRect(ctx, cx - cw / 2, cy, cw, 15, 8); ctx.fill();
        roundRect(ctx, cx - cw / 3, cy + 16, cw * 0.66, 11, 6); ctx.fill();
      }

      // goal flag (rides the last platform if it floats)
      const goalBaseY = platY(lv, lv.plats[lv.plats.length - 1]!, s.t);
      ctx.strokeStyle = "#5a4632"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(lv.goal.x, goalBaseY); ctx.lineTo(lv.goal.x, goalBaseY - 62); ctx.stroke();
      ctx.fillStyle = "#c0392b";
      ctx.beginPath();
      ctx.moveTo(lv.goal.x, goalBaseY - 62);
      ctx.quadraticCurveTo(lv.goal.x + 22, goalBaseY - 54 + Math.sin(performance.now() / 240) * 3, lv.goal.x + 40, goalBaseY - 46);
      ctx.quadraticCurveTo(lv.goal.x + 20, goalBaseY - 40, lv.goal.x, goalBaseY - 34);
      ctx.closePath(); ctx.fill();

      // platforms: rocks and wooden rafts
      for (const p of lv.plats) {
        const y = platY(lv, p, s.t);
        if (p.floats) {
          ctx.fillStyle = "#8a5a33";
          roundRect(ctx, p.x, y, p.w, 14, 5); ctx.fill();
          ctx.fillStyle = "#a9713f";
          for (let x = p.x + 6; x < p.x + p.w - 8; x += 18) ctx.fillRect(x, y + 2, 13, 10);
          ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 2;
          roundRect(ctx, p.x, y, p.w, 14, 5); ctx.stroke();
          // little mast + lantern
          ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(p.x + p.w - 12, y); ctx.lineTo(p.x + p.w - 12, y - 30); ctx.stroke();
          ctx.fillStyle = "#f59e0b";
          ctx.beginPath(); ctx.arc(p.x + p.w - 12, y - 34, 6, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = "#5d6d7e";
          ctx.beginPath();
          ctx.moveTo(p.x, y); ctx.lineTo(p.x + p.w, y);
          ctx.lineTo(p.x + p.w - 14, H); ctx.lineTo(p.x + 10, H);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#7d8fa3";
          ctx.beginPath();
          ctx.moveTo(p.x, y); ctx.lineTo(p.x + p.w * 0.55, y); ctx.lineTo(p.x + p.w * 0.4, H); ctx.lineTo(p.x + 10, H);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = "#eaf6f2";
          ctx.fillRect(p.x, y - 3, p.w, 5);
        }
      }

      // shells
      lv.shells.forEach((sh, i) => {
        if (s.shells.has(`${s.level}-${i}`)) return;
        const bob = Math.sin(performance.now() / 360 + i * 2.1) * 4;
        ctx.fillStyle = "#f9a8c9"; ctx.strokeStyle = "#c2607f"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sh.x, sh.y + bob, 13, Math.PI, 0);
        ctx.lineTo(sh.x, sh.y + bob + 8); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "rgba(194,96,127,0.7)";
        for (let k = -2; k <= 2; k++) {
          ctx.beginPath(); ctx.moveTo(sh.x, sh.y + bob + 7);
          ctx.lineTo(sh.x + k * 6, sh.y + bob - 11 + Math.abs(k) * 2.5); ctx.stroke();
        }
      });

      // water with seigaiha arcs
      ctx.fillStyle = "rgba(26,111,142,0.82)";
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      for (let x = 0; x <= W; x += 16) {
        ctx.lineTo(x, waterY + Math.sin(x / 42 + performance.now() / 480) * 4);
      }
      ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(234,246,242,0.5)"; ctx.lineWidth = 2;
      for (let row = 0; row < 3; row++) {
        for (let x = -20 + (row % 2) * 26; x < W + 20; x += 52) {
          ctx.beginPath();
          ctx.arc(x, waterY + 22 + row * 26, 24, Math.PI, 0);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= W; x += 16) {
        const y = waterY + Math.sin(x / 42 + performance.now() / 480) * 4;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // player — little sailor with a straw hat
      const bob = s.grounded ? Math.sin(performance.now() / 200) * 1.2 : 0;
      ctx.fillStyle = "#12456b";
      roundRect(ctx, s.x - 11, s.y - 34 + bob, 22, 30, 8); ctx.fill();
      ctx.fillStyle = "#f2c79b";
      ctx.beginPath(); ctx.arc(s.x, s.y - 42 + bob, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#e8c96a"; ctx.strokeStyle = "#b8933a"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(s.x, s.y - 49 + bob, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#2b2b2b";
      ctx.beginPath(); ctx.arc(s.x + 4 * s.face, s.y - 42 + bob, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#12456b"; ctx.lineWidth = 5; ctx.lineCap = "round";
      const run = s.grounded && (keys.current.left || keys.current.right) ? Math.sin(performance.now() / 90) * 7 : 3;
      ctx.beginPath(); ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x - 5 + run, s.y + 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x + 5 - run, s.y + 2); ctx.stroke();
    };

    const step = (dt: number) => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      s.t += dt; s.time += dt;
      const waterY = lv.waterBase - tideOffset(lv, s.t);
      // ride a floating platform
      const standingPlat = lv.plats[s.standing];
      if (s.grounded && standingPlat?.floats) {
        const newY = platY(lv, standingPlat, s.t);
        s.y += newY - s.prevPlatY;
        s.prevPlatY = newY;
      }
      const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (dir !== 0) s.face = dir;
      s.x = Math.max(16, Math.min(W - 16, s.x + dir * 232 * dt));
      const prevY = s.y;
      s.vy += 2050 * dt;
      s.y += s.vy * dt;
      const wasGrounded = s.grounded;
      s.grounded = false;
      lv.plats.forEach((p, i) => {
        const y = platY(lv, p, s.t);
        if (s.vy >= -40 && s.x > p.x - 6 && s.x < p.x + p.w + 6 &&
          prevY <= y + (wasGrounded ? 14 : 2) && s.y >= y - 2 && s.y < y + 26) {
          s.y = y; s.vy = 0; s.grounded = true; s.standing = i; s.prevPlatY = y;
        }
      });
      if (s.y > waterY + 8) {
        s.splashes += 1; sfx.splash();
        s.x = lv.start.x; s.y = lv.start.y; s.vy = 0; s.grounded = true; s.standing = 0;
      }
      lv.shells.forEach((sh, i) => {
        const key = `${s.level}-${i}`;
        if (!s.shells.has(key) && Math.hypot(s.x - sh.x, s.y - 24 - sh.y) < 36) {
          s.shells.add(key); sfx.star();
        }
      });
      const goalPlat = lv.plats[lv.plats.length - 1]!;
      const goalY = platY(lv, goalPlat, s.t);
      if (Math.abs(s.x - lv.goal.x) < 28 && Math.abs(s.y - goalY) < 16) {
        if (s.level >= LEVELS.length - 1) {
          const final = scoreOf() + 600;
          setHud({ level: LEVELS.length, shells: s.shells.size, tide: "—", score: final });
          setPhase("won"); sfx.win();
          if (!reported.current) {
            reported.current = true;
            onScore(final, `${s.shells.size} shells · ${s.splashes} splashes · ${Math.floor(s.time)}s`);
          }
          return;
        }
        sfx.door();
        loadLevel(s.level + 1);
      }
      const rising = Math.cos((s.t / lv.period) * Math.PI * 2) > 0;
      setHud({
        level: s.level + 1, shells: s.shells.size,
        tide: rising ? "RISING ↑" : "FALLING ↓",
        score: scoreOf(),
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, loadLevel, platY, scoreOf, tideOffset]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = true; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = true; e.preventDefault(); }
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); if (!e.repeat) jump(); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") keys.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d") keys.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [jump]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="tide" items={[
        { label: "SHORE", value: `${hud.level} / ${LEVELS.length}`, color: "#1a6f8e" },
        { label: "SHELLS", value: hud.shells },
        { label: "TIDE", value: hud.tide },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b8860b" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-2xl border-2 border-[#b7d8d2] shadow-[0_12px_32px_rgba(18,69,107,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Tide Turner game board"
          className="block h-auto w-full touch-none select-none" />
        {phase === "ready" && (
          <Overlay theme="tide" accent={accent} title="TIDE TURNER"
            sub="The tide rises and falls on a timer — rafts ride it up and down, and paths appear and sink with the water. Time every jump to the tide and reach the flag on all 3 shores."
            actionLabel="Insert coin · Sail" onAction={start} />
        )}
        {phase === "won" && (
          <Overlay theme="tide" accent={accent} title="SAFE HARBOUR"
            sub={`All 3 shores crossed with ${hud.shells} shells in your pocket. Score ${hud.score}.`}
            actionLabel="Sail again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="tide" label="Move left" onHold={(h) => { keys.current.left = h; }}>
          <ChevronLeft size={26} />
        </HoldButton>
        <HoldButton theme="tide" label="Move right" onHold={(h) => { keys.current.right = h; }}>
          <ChevronRight size={26} />
        </HoldButton>
        <PadButton theme="tide" label="Jump" wide onPress={jump}>
          <span className="inline-flex items-center gap-2 font-mincho text-base font-bold">
            <ArrowBigUpDash size={20} /> JUMP
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center text-sm text-[#7fa8a0]">Hold ◀ ▶ to move, tap JUMP — watch the tide gauge before you leap · ← → and Space on keyboard</p>
    </div>
  );
}
