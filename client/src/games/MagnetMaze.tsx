import { useCallback, useEffect, useRef, useState } from "react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay } from "./ui";

const W = 640, H = 360;

type Mode = 0 | 1 | 2; // off, pull, push
const MODE_LABEL = ["OFF", "PULL", "PUSH"] as const;

interface Rect { x: number; y: number; w: number; h: number }
interface Level {
  walls: Rect[]; hazards: Rect[]; magnets: { x: number; y: number }[];
  bolts: { x: number; y: number }[];
  start: { x: number; y: number }; goal: { x: number; y: number };
}

/* You never steer the orb. Tap a magnet to cycle OFF → PULL → PUSH and let
   the fields drag the steel ball through the maze. */
const LEVELS: Level[] = [
  {
    walls: [{ x: 300, y: 0, w: 20, h: 240 }],
    hazards: [{ x: 120, y: 300, w: 130, h: 26 }],
    magnets: [{ x: 470, y: 300 }, { x: 556, y: 84 }, { x: 120, y: 70 }],
    bolts: [{ x: 310, y: 300 }, { x: 470, y: 180 }],
    start: { x: 70, y: 180 }, goal: { x: 556, y: 84 },
  },
  {
    walls: [
      { x: 190, y: 90, w: 20, h: 270 },
      { x: 400, y: 0, w: 20, h: 270 },
    ],
    hazards: [{ x: 440, y: 310, w: 150, h: 26 }],
    magnets: [{ x: 300, y: 52 }, { x: 530, y: 180 }, { x: 96, y: 310 }, { x: 300, y: 316 }],
    bolts: [{ x: 300, y: 180 }, { x: 530, y: 60 }],
    start: { x: 70, y: 70 }, goal: { x: 566, y: 300 },
  },
  {
    walls: [
      { x: 150, y: 0, w: 20, h: 230 },
      { x: 320, y: 130, w: 20, h: 230 },
      { x: 480, y: 0, w: 20, h: 230 },
    ],
    hazards: [
      { x: 190, y: 316, w: 110, h: 26 },
      { x: 520, y: 316, w: 100, h: 26 },
    ],
    magnets: [
      { x: 246, y: 300 }, { x: 410, y: 60 }, { x: 574, y: 180 }, { x: 76, y: 300 },
    ],
    bolts: [{ x: 246, y: 160 }, { x: 410, y: 250 }, { x: 574, y: 60 }],
    start: { x: 66, y: 70 }, goal: { x: 574, y: 286 },
  },
];

export function MagnetMaze({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "won">("ready");
  const [modes, setModes] = useState<Mode[]>(LEVELS[0]!.magnets.map(() => 0));
  const [hud, setHud] = useState({ level: 1, bolts: 0, score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const st = useRef({
    level: 0, x: 70, y: 180, vx: 0, vy: 0,
    modes: LEVELS[0]!.magnets.map(() => 0 as Mode),
    bolts: new Set<string>(), zaps: 0, time: 0,
  });

  const scoreOf = useCallback(() => {
    const s = st.current;
    return Math.max(0, s.level * 600 + s.bolts.size * 150 - s.zaps * 75 - Math.floor(s.time) * 2);
  }, []);

  const loadLevel = useCallback((idx: number) => {
    const s = st.current;
    const lv = LEVELS[idx] ?? LEVELS[0]!;
    s.level = idx; s.x = lv.start.x; s.y = lv.start.y; s.vx = 0; s.vy = 0;
    s.modes = lv.magnets.map(() => 0 as Mode);
    setModes([...s.modes]);
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.bolts = new Set(); s.zaps = 0; s.time = 0;
    reported.current = false;
    loadLevel(0);
    setHud({ level: 1, bolts: 0, score: 0 });
    setPhase("playing");
  }, [loadLevel]);

  const cycle = useCallback((i: number) => {
    if (phaseRef.current !== "playing") return;
    const s = st.current;
    const cur = s.modes[i];
    if (cur === undefined) return;
    s.modes[i] = ((cur + 1) % 3) as Mode;
    setModes([...s.modes]);
    sfx.magnet();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawMagnet = (x: number, y: number, mode: Mode, idx: number) => {
      const active = mode !== 0;
      if (active) {
        const pulse = (performance.now() / 900 + idx * 0.3) % 1;
        for (let i = 0; i < 3; i++) {
          const r = 26 + ((pulse + i / 3) % 1) * 64;
          ctx.strokeStyle = mode === 1
            ? `rgba(255,90,90,${0.5 * (1 - r / 100)})`
            : `rgba(90,180,255,${0.5 * (1 - r / 100)})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
        }
      }
      // horseshoe magnet
      ctx.lineWidth = 13; ctx.lineCap = "butt";
      ctx.strokeStyle = active ? "#e23b3b" : "#5a6b80";
      ctx.beginPath(); ctx.arc(x, y - 2, 17, Math.PI, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x - 17, y - 2); ctx.lineTo(x - 17, y + 16); ctx.stroke();
      ctx.strokeStyle = active ? "#3b82e2" : "#46566a";
      ctx.beginPath(); ctx.moveTo(x + 17, y - 2); ctx.lineTo(x + 17, y + 16); ctx.stroke();
      ctx.fillStyle = "#eaf6ff";
      ctx.fillRect(x - 23.5, y + 16, 13, 7);
      ctx.fillRect(x + 10.5, y + 16, 13, 7);
      ctx.fillStyle = active ? "#fff" : "#8fb8dd";
      ctx.font = "700 12px 'Chakra Petch', sans-serif"; ctx.textAlign = "center";
      ctx.fillText(`${idx + 1} · ${MODE_LABEL[mode]}`, x, y + 42);
    };

    const draw = () => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      ctx.fillStyle = "#0a2a52"; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(124,196,255,0.14)"; ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      ctx.strokeStyle = "rgba(124,196,255,0.5)"; ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, W - 12, H - 12);
      ctx.fillStyle = "rgba(191,227,255,0.75)";
      ctx.font = "700 12px 'Chakra Petch', sans-serif"; ctx.textAlign = "left";
      ctx.fillText(`FIG. ${s.level + 1} — MAGNETIC ORB CONTAINMENT`, 16, 26);

      // hazards: acid strips
      for (const hz of lv.hazards) {
        ctx.fillStyle = "rgba(163,230,53,0.28)";
        ctx.fillRect(hz.x, hz.y, hz.w, hz.h);
        ctx.strokeStyle = "#a3e635"; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        ctx.strokeRect(hz.x, hz.y, hz.w, hz.h);
        ctx.setLineDash([]);
        ctx.fillStyle = "#d9f99d"; ctx.font = "700 11px 'Chakra Petch', sans-serif"; ctx.textAlign = "center";
        ctx.fillText("⚠ ACID", hz.x + hz.w / 2, hz.y + hz.h / 2 + 4);
      }
      // walls as blueprint blocks
      for (const wrect of lv.walls) {
        ctx.fillStyle = "#12457e";
        ctx.fillRect(wrect.x, wrect.y, wrect.w, wrect.h);
        ctx.strokeStyle = "#7cc4ff"; ctx.lineWidth = 2;
        ctx.strokeRect(wrect.x, wrect.y, wrect.w, wrect.h);
        ctx.strokeStyle = "rgba(124,196,255,0.4)"; ctx.lineWidth = 1;
        for (let y = wrect.y + 14; y < wrect.y + wrect.h; y += 22) {
          ctx.beginPath(); ctx.moveTo(wrect.x, y); ctx.lineTo(wrect.x + wrect.w, y - 10); ctx.stroke();
        }
      }
      // goal
      const pulse = 1 + Math.sin(performance.now() / 300) * 0.08;
      ctx.strokeStyle = "#4ade80"; ctx.lineWidth = 3; ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(lv.goal.x, lv.goal.y, 26 * pulse, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#4ade80"; ctx.font = "700 12px 'Chakra Petch', sans-serif"; ctx.textAlign = "center";
      ctx.fillText("GOAL", lv.goal.x, lv.goal.y - 36);
      // bolts
      lv.bolts.forEach((b, i) => {
        if (s.bolts.has(`${s.level}-${i}`)) return;
        ctx.fillStyle = "#fbbf24"; ctx.strokeStyle = "#92400e"; ctx.lineWidth = 2;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.4;
          const px = b.x + Math.cos(a) * 11, py = b.y + Math.sin(a) * 11;
          if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#0a2a52";
        ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
      });
      lv.magnets.forEach((m, i) => drawMagnet(m.x, m.y, s.modes[i] ?? 0, i));
      // field lines from active magnets to orb
      lv.magnets.forEach((m, i) => {
        const mode = s.modes[i] ?? 0;
        if (mode === 0) return;
        ctx.strokeStyle = mode === 1 ? "rgba(255,90,90,0.45)" : "rgba(90,180,255,0.45)";
        ctx.lineWidth = 2; ctx.setLineDash([3, 7]);
        ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(s.x, s.y); ctx.stroke();
        ctx.setLineDash([]);
      });
      // steel orb
      const grad = ctx.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, 15);
      grad.addColorStop(0, "#ffffff"); grad.addColorStop(0.5, "#b8c6d6"); grad.addColorStop(1, "#5a6b80");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(s.x, s.y, 14, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#eaf6ff"; ctx.lineWidth = 1.5; ctx.stroke();
    };

    const step = (dt: number) => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      s.time += dt;
      // magnetic forces
      lv.magnets.forEach((m, i) => {
        const mode = s.modes[i] ?? 0;
        if (mode === 0) return;
        const dx = m.x - s.x, dy = m.y - s.y;
        const dist = Math.max(38, Math.hypot(dx, dy));
        const strength = (mode === 1 ? 1 : -1) * 260000 / (dist * dist) * 60;
        const capped = Math.max(-1500, Math.min(1500, strength));
        s.vx += (dx / dist) * capped * dt;
        s.vy += (dy / dist) * capped * dt;
      });
      const damp = Math.pow(0.55, dt);
      s.vx *= damp; s.vy *= damp;
      const speed = Math.hypot(s.vx, s.vy);
      if (speed > 430) { s.vx *= 430 / speed; s.vy *= 430 / speed; }
      s.x += s.vx * dt; s.y += s.vy * dt;
      // bounds
      if (s.x < 22) { s.x = 22; s.vx = Math.abs(s.vx) * 0.55; }
      if (s.x > W - 22) { s.x = W - 22; s.vx = -Math.abs(s.vx) * 0.55; }
      if (s.y < 22) { s.y = 22; s.vy = Math.abs(s.vy) * 0.55; }
      if (s.y > H - 22) { s.y = H - 22; s.vy = -Math.abs(s.vy) * 0.55; }
      // wall collision (circle vs rect, push out along smallest axis)
      for (const wrect of lv.walls) {
        const cx = Math.max(wrect.x, Math.min(wrect.x + wrect.w, s.x));
        const cy = Math.max(wrect.y, Math.min(wrect.y + wrect.h, s.y));
        const dx = s.x - cx, dy = s.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14 * 14) {
          if (d2 > 0.01) {
            const d = Math.sqrt(d2);
            s.x = cx + (dx / d) * 14; s.y = cy + (dy / d) * 14;
            const dot = s.vx * (dx / d) + s.vy * (dy / d);
            if (dot < 0) { s.vx -= 1.55 * dot * (dx / d); s.vy -= 1.55 * dot * (dy / d); }
          } else {
            s.x = wrect.x - 15; s.vx = -Math.abs(s.vx) * 0.5;
          }
        }
      }
      for (const hz of lv.hazards) {
        if (s.x > hz.x && s.x < hz.x + hz.w && s.y > hz.y && s.y < hz.y + hz.h) {
          s.zaps += 1; sfx.boom();
          s.x = lv.start.x; s.y = lv.start.y; s.vx = 0; s.vy = 0;
          s.modes = lv.magnets.map(() => 0 as Mode);
          setModes([...s.modes]);
        }
      }
      lv.bolts.forEach((b, i) => {
        const key = `${s.level}-${i}`;
        if (!s.bolts.has(key) && Math.hypot(s.x - b.x, s.y - b.y) < 28) {
          s.bolts.add(key); sfx.star();
        }
      });
      if (Math.hypot(s.x - lv.goal.x, s.y - lv.goal.y) < 30) {
        if (s.level >= LEVELS.length - 1) {
          const final = scoreOf() + 600;
          setHud({ level: LEVELS.length, bolts: s.bolts.size, score: final });
          setPhase("won"); sfx.win();
          if (!reported.current) {
            reported.current = true;
            onScore(final, `${s.bolts.size} bolts · ${s.zaps} acid dips · ${Math.floor(s.time)}s`);
          }
          return;
        }
        sfx.door();
        loadLevel(s.level + 1);
      }
      setHud({ level: s.level + 1, bolts: s.bolts.size, score: scoreOf() });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, loadLevel, scoreOf]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 9) cycle(n - 1);
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [cycle]);

  const onCanvasTap = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const py = ((e.clientY - rect.top) / rect.height) * H;
    const lv = LEVELS[st.current.level] ?? LEVELS[0]!;
    // Forgiving hit radius for fingers (nearest magnet wins, so a bigger
    // radius can't pick the wrong one); mouse keeps the tighter radius.
    let bestIdx = -1; let bestDist = e.pointerType === "touch" ? 88 : 64;
    lv.magnets.forEach((m, i) => {
      const d = Math.hypot(px - m.x, py - m.y);
      if (d < bestDist) { bestDist = d; bestIdx = i; }
    });
    if (bestIdx >= 0) cycle(bestIdx);
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="blueprint" items={[
        { label: "FIG.", value: `${hud.level} / ${LEVELS.length}`, color: "#7cc4ff" },
        { label: "BOLTS", value: hud.bolts },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fbbf24" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-none border-2 border-[#2f6db3] shadow-[0_12px_32px_rgba(4,30,70,0.6)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Magnet Maze game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); onCanvasTap(e); }} />
        {phase === "ready" && (
          <Overlay theme="blueprint" accent={accent} title="MAGNET MAZE"
            sub="You can't move the steel orb directly. Tap a magnet (or its button, or keys 1–4) to cycle it OFF → PULL → PUSH, and let the fields drag the orb to the goal. Mind the acid."
            actionLabel="Insert coin · Energise" onAction={start} />
        )}
        {phase === "won" && (
          <Overlay theme="blueprint" accent={accent} title="CONTAINMENT COMPLETE"
            sub={`All 3 figures solved, ${hud.bolts} bolts collected. Score ${hud.score}.`}
            actionLabel="Energise again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] flex-wrap gap-2">
        {modes.map((mode, i) => (
          <button key={i} type="button" onClick={() => cycle(i)}
            aria-label={`Magnet ${i + 1}, currently ${MODE_LABEL[mode]}. Tap to change.`}
            className={`pad-btn flex h-14 min-w-[calc(50%-4px)] flex-1 touch-manipulation select-none items-center justify-center gap-2 rounded-none border text-sm font-bold tracking-widest transition active:translate-y-0.5 sm:min-w-0 ${
              mode === 1
                ? "border-[#ff5a5a] bg-[#5a1420] text-[#ffb3b3]"
                : mode === 2
                  ? "border-[#5ab4ff] bg-[#0e2c52] text-[#b3dcff]"
                  : "border-[#7cc4ff]/70 bg-[#0e3565] text-[#bfe3ff]"
            }`}>
            MAGNET {i + 1} · {MODE_LABEL[mode]}
          </button>
        ))}
      </div>
      <p className="game-hint text-center text-sm text-[#8fb8dd]">Tap a magnet on the board or its button below to cycle OFF → PULL → PUSH — red pulls, blue pushes · keys 1–4 on keyboard</p>
    </div>
  );
}
