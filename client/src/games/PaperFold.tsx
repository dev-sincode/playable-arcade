import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, FoldVertical, ArrowBigUpDash } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360, CREASE = W / 2;

interface Plat { x: number; y: number; w: number }
interface Level { plats: Plat[]; start: { x: number; y: number }; goal: { x: number; y: number }; cranes: { x: number; y: number }[] }

/* Right-half platforms mirror onto the left when folded. Stand on a folded
   platform and unfold — the paper carries you to its real position. */
const LEVELS: Level[] = [
  {
    plats: [{ x: 0, y: 300, w: 190 }, { x: 400, y: 300, w: 240 }, { x: 430, y: 212, w: 110 }],
    start: { x: 60, y: 300 }, goal: { x: 592, y: 300 },
    cranes: [{ x: 485, y: 182 }, { x: 320, y: 150 }],
  },
  {
    plats: [{ x: 0, y: 300, w: 150 }, { x: 380, y: 252, w: 120 }, { x: 520, y: 178, w: 120 }],
    start: { x: 55, y: 300 }, goal: { x: 596, y: 178 },
    cranes: [{ x: 440, y: 216 }, { x: 580, y: 140 }],
  },
  {
    plats: [
      { x: 0, y: 300, w: 130 }, { x: 350, y: 300, w: 110 },
      { x: 470, y: 222, w: 90 }, { x: 556, y: 148, w: 84 },
    ],
    start: { x: 50, y: 300 }, goal: { x: 600, y: 148 },
    cranes: [{ x: 515, y: 188 }, { x: 405, y: 258 }],
  },
];

const mirrorX = (x: number) => W - x;
const platShown = (p: Plat, folded: boolean): Plat =>
  folded && p.x + p.w / 2 > CREASE ? { x: mirrorX(p.x + p.w), y: p.y, w: p.w } : p;

export function PaperFold({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "won">("ready");
  const [hud, setHud] = useState({ level: 1, cranes: 0, folded: false, score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false });
  const st = useRef({
    level: 0, x: 60, y: 300, vy: 0, grounded: true, standing: -1,
    folded: false, flash: 0, time: 0, falls: 0, cranes: new Set<string>(), face: 1,
  });

  const loadLevel = useCallback((idx: number) => {
    const s = st.current;
    const lv = LEVELS[idx] ?? LEVELS[0]!;
    s.level = idx; s.x = lv.start.x; s.y = lv.start.y; s.vy = 0;
    s.folded = false; s.grounded = true; s.standing = 0;
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.time = 0; s.falls = 0; s.cranes = new Set();
    reported.current = false;
    loadLevel(0);
    setHud({ level: 1, cranes: 0, folded: false, score: 0 });
    setPhase("playing");
  }, [loadLevel]);

  const scoreOf = useCallback(() => {
    const s = st.current;
    return Math.max(0, s.level * 500 + s.cranes.size * 150 - s.falls * 50 - Math.floor(s.time) * 2);
  }, []);

  const fold = useCallback(() => {
    if (phaseRef.current !== "playing") return;
    const s = st.current;
    const lv = LEVELS[s.level] ?? LEVELS[0]!;
    const standingPlat = lv.plats[s.standing];
    // Riding the paper: if you stand on a right-half platform, the fold
    // (or unfold) carries you to its mirrored spot.
    if (s.grounded && standingPlat && standingPlat.x + standingPlat.w / 2 > CREASE) {
      s.x = mirrorX(s.x);
    }
    s.folded = !s.folded;
    s.flash = 1;
    sfx.fold();
  }, []);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.grounded) { s.vy = -745; s.grounded = false; sfx.jump(); }
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawCrane = (x: number, y: number, scale: number, body: string, wing: string) => {
      ctx.save(); ctx.translate(x, y); ctx.scale(scale * st.current.face, scale);
      ctx.fillStyle = wing;
      ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(-22, -26); ctx.lineTo(-2, -20); ctx.closePath(); ctx.fill();
      ctx.fillStyle = body;
      ctx.beginPath(); ctx.moveTo(-16, 0); ctx.lineTo(6, -14); ctx.lineTo(20, -4); ctx.lineTo(4, 2); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(14, -6); ctx.lineTo(26, -18); ctx.lineTo(20, -2); ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    const draw = () => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      ctx.fillStyle = "#f6efdd"; ctx.fillRect(0, 0, W, H);
      // faint graph paper
      ctx.strokeStyle = "rgba(160,140,95,0.16)"; ctx.lineWidth = 1;
      for (let x = 0; x <= W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y <= H; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // red sun + distant folded mountains
      ctx.fillStyle = "#c0392b";
      ctx.beginPath(); ctx.arc(528, 74, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(90,120,110,0.35)";
      for (const [mx, mh] of [[90, 90], [250, 130], [470, 80]] as const) {
        ctx.beginPath(); ctx.moveTo(mx - 90, 322); ctx.lineTo(mx, 322 - mh); ctx.lineTo(mx + 90, 322); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.35)";
        ctx.beginPath(); ctx.moveTo(mx, 322 - mh); ctx.lineTo(mx + 90, 322); ctx.lineTo(mx, 322); ctx.closePath(); ctx.fill();
        ctx.fillStyle = "rgba(90,120,110,0.35)";
      }
      // folded-over right half shading
      if (s.folded) {
        ctx.fillStyle = "rgba(192,57,43,0.07)"; ctx.fillRect(0, 0, CREASE, H);
        ctx.fillStyle = "rgba(90,70,50,0.10)"; ctx.fillRect(CREASE, 0, CREASE, H);
        ctx.fillStyle = "#8c2f1b"; ctx.font = "700 13px 'Shippori Mincho', serif"; ctx.textAlign = "center";
        ctx.fillText("folded over — stand on it, then unfold to ride", CREASE / 2, 30);
      }
      // crease
      ctx.strokeStyle = "#c0392b"; ctx.lineWidth = 2; ctx.setLineDash([8, 7]);
      ctx.beginPath(); ctx.moveTo(CREASE, 8); ctx.lineTo(CREASE, H - 8); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#c0392b"; ctx.font = "700 11px 'Shippori Mincho', serif"; ctx.textAlign = "center";
      ctx.fillText("CREASE", CREASE, H - 12);

      // goal shrine gate (mirrors with the paper too)
      const gx = s.folded ? mirrorX(lv.goal.x) : lv.goal.x;
      ctx.strokeStyle = "#c0392b"; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(gx - 22, lv.goal.y); ctx.lineTo(gx - 22, lv.goal.y - 58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx + 22, lv.goal.y); ctx.lineTo(gx + 22, lv.goal.y - 58); ctx.stroke();
      ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(gx - 34, lv.goal.y - 62); ctx.quadraticCurveTo(gx, lv.goal.y - 52, gx + 34, lv.goal.y - 62); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(gx - 26, lv.goal.y - 42); ctx.lineTo(gx + 26, lv.goal.y - 42); ctx.stroke();

      // platforms as folded paper strips
      lv.plats.forEach((p) => {
        const shown = platShown(p, s.folded);
        const isFoldedCopy = s.folded && p.x + p.w / 2 > CREASE;
        ctx.fillStyle = isFoldedCopy ? "#fdf3e3" : "#fffdf4";
        ctx.strokeStyle = isFoldedCopy ? "#c0392b" : "#8a7a5c"; ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(shown.x, shown.y); ctx.lineTo(shown.x + shown.w, shown.y);
        ctx.lineTo(shown.x + shown.w - 10, shown.y + 18); ctx.lineTo(shown.x + 10, shown.y + 18);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(160,140,95,0.25)";
        ctx.beginPath();
        ctx.moveTo(shown.x + shown.w / 2, shown.y); ctx.lineTo(shown.x + shown.w, shown.y);
        ctx.lineTo(shown.x + shown.w - 10, shown.y + 18); ctx.lineTo(shown.x + shown.w / 2, shown.y + 18);
        ctx.closePath(); ctx.fill();
      });

      // collectible cranes
      lv.cranes.forEach((c, i) => {
        if (s.cranes.has(`${s.level}-${i}`)) return;
        const cx = s.folded && c.x > CREASE ? mirrorX(c.x) : c.x;
        const bob = Math.sin(performance.now() / 380 + i * 2) * 4;
        drawCrane(cx, c.y + bob, 0.85, "#e8a13a", "#c0392b");
      });

      // player — a little paper fox-bird
      drawCrane(s.x, s.y - 14, 1.15, "#fffdf4", "#d8c9a3");
      ctx.fillStyle = "#2b2b2b";
      ctx.beginPath(); ctx.arc(s.x + 14 * s.face, s.y - 22, 2.2, 0, Math.PI * 2); ctx.fill();

      if (s.flash > 0) {
        ctx.fillStyle = `rgba(255,252,240,${s.flash * 0.55})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      const lv = LEVELS[s.level] ?? LEVELS[0]!;
      s.time += dt;
      s.flash = Math.max(0, s.flash - dt * 3.2);
      const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (dir !== 0) s.face = dir;
      s.x = Math.max(16, Math.min(W - 16, s.x + dir * 235 * dt));
      const prevY = s.y;
      s.vy += 2050 * dt;
      s.y += s.vy * dt;
      s.grounded = false;
      lv.plats.forEach((p, i) => {
        const shown = platShown(p, s.folded);
        if (s.vy >= 0 && s.x > shown.x - 6 && s.x < shown.x + shown.w + 6 && prevY <= shown.y + 2 && s.y >= shown.y) {
          s.y = shown.y; s.vy = 0; s.grounded = true; s.standing = i;
        }
      });
      if (s.y > H + 40) {
        s.falls += 1; sfx.splash();
        s.x = lv.start.x; s.y = lv.start.y; s.vy = 0; s.folded = false;
      }
      lv.cranes.forEach((c, i) => {
        const key = `${s.level}-${i}`;
        if (s.cranes.has(key)) return;
        const cx = s.folded && c.x > CREASE ? mirrorX(c.x) : c.x;
        if (Math.hypot(s.x - cx, s.y - 16 - c.y) < 34) {
          s.cranes.add(key); sfx.star();
        }
      });
      const gx = s.folded ? mirrorX(lv.goal.x) : lv.goal.x;
      if (!s.folded && Math.abs(s.x - gx) < 26 && Math.abs(s.y - lv.goal.y) < 12) {
        if (s.level >= LEVELS.length - 1) {
          const final = scoreOf() + 500;
          setHud({ level: LEVELS.length, cranes: s.cranes.size, folded: false, score: final });
          setPhase("won"); sfx.win();
          if (!reported.current) {
            reported.current = true;
            onScore(final, `${s.cranes.size} cranes · ${Math.floor(s.time)}s · ${s.falls} falls`);
          }
          return;
        }
        sfx.door();
        loadLevel(s.level + 1);
      }
      setHud({ level: s.level + 1, cranes: s.cranes.size, folded: s.folded, score: scoreOf() });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      else st.current.flash = Math.max(0, st.current.flash - dt * 3.2);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, loadLevel, scoreOf]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = true; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = true; e.preventDefault(); }
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); if (!e.repeat) jump(); }
      if ((e.key === "f" || e.key === "F") && !e.repeat) fold();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a") keys.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d") keys.current.right = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [jump, fold]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="paper" items={[
        { label: "LEVEL", value: `${hud.level} / ${LEVELS.length}`, color: "#c0392b" },
        { label: "CRANES", value: hud.cranes },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b8860b" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-md border-2 border-[#d8c9a3] shadow-[0_12px_32px_rgba(90,70,40,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Paper Fold game board"
          className="block h-auto w-full touch-none select-none" />
        {phase === "ready" && (
          <Overlay theme="paper" accent={accent} title="PAPER FOLD"
            sub="The shrine is out of reach — so fold the page. Folding mirrors the right half onto the left. Stand on a folded platform, then unfold, and the paper carries you across. Reach the red gate in all 3 levels."
            actionLabel="Insert coin · Fold" onAction={start} />
        )}
        {phase === "won" && (
          <Overlay theme="paper" accent={accent} title="PAGE COMPLETE"
            sub={`All 3 levels crossed with ${hud.cranes} paper cranes collected. Score ${hud.score}.`}
            actionLabel="Fold again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="paper" label="Move left" onHold={(h) => { keys.current.left = h; }}>
          <ChevronLeft size={26} />
        </HoldButton>
        <HoldButton theme="paper" label="Move right" onHold={(h) => { keys.current.right = h; }}>
          <ChevronRight size={26} />
        </HoldButton>
        <PadButton theme="paper" label="Fold or unfold the page" wide onPress={fold}>
          <span className="inline-flex items-center gap-1.5 font-mincho text-sm font-bold">
            <FoldVertical size={18} /> {hud.folded ? "UNFOLD" : "FOLD"}
          </span>
        </PadButton>
        <PadButton theme="paper" label="Jump" onPress={jump}>
          <span className="inline-flex items-center gap-1 font-mincho text-sm font-bold">
            <ArrowBigUpDash size={17} /> JUMP
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center text-sm text-[#a08c5f]">Hold ◀ ▶ to move, tap FOLD to fold the page, tap JUMP · ← →, F and Space on keyboard</p>
    </div>
  );
}
