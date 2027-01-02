import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, ChevronLeft, ChevronRight } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;
const FLOOR = 322, CEIL = 54;
const FLIP_EVERY = 10, GAME_TIME = 90;

interface Plat { x: number; y: number; w: number; phase: "day" | "night" }
const PLATS: Plat[] = [
  { x: 84, y: 252, w: 116, phase: "day" },
  { x: 262, y: 192, w: 116, phase: "day" },
  { x: 440, y: 252, w: 116, phase: "day" },
  { x: 168, y: 128, w: 116, phase: "night" },
  { x: 356, y: 108, w: 116, phase: "night" },
];
const FLOOR_SPIKES: [number, number][] = [[238, 308], [472, 542]];
const CEIL_SPIKES: [number, number][] = [[118, 188], [382, 452]];

/* Every 10 seconds day flips to night and the rules flip with it:
   gravity reverses, sun platforms turn ghostly while moon platforms
   solidify, and the deadly spikes swap sides. Grab the orbs, survive. */
export function NightShift({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ mode: "DAY", flipIn: "10", orbs: 0, lives: 3, score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false });
  const st = useRef({
    x: 320, cy: FLOOR - 20, vy: 0, grounded: true, face: 1,
    night: false, flipIn: FLIP_EVERY, timeLeft: GAME_TIME, elapsed: 0,
    orbs: 0, lives: 3, invuln: 0, blend: 0, // blend 0=day 1=night
    orb: { x: 320, y: 160 },
  });

  const scoreOf = useCallback(() => {
    const s = st.current;
    return s.orbs * 100 + Math.floor(s.elapsed) * 5;
  }, []);

  const placeOrb = useCallback(() => {
    const s = st.current;
    const spots = s.night
      ? [
          { x: 226, y: 168 }, { x: 414, y: 148 }, { x: 320, y: CEIL + 34 },
          { x: 120, y: CEIL + 34 }, { x: 540, y: CEIL + 34 }, { x: 320, y: 210 },
        ]
      : [
          { x: 142, y: 216 }, { x: 320, y: 156 }, { x: 498, y: 216 },
          { x: 90, y: FLOOR - 34 }, { x: 580, y: FLOOR - 34 }, { x: 320, y: 262 },
        ];
    let spot = spots[Math.floor(Math.random() * spots.length)] ?? spots[0]!;
    if (Math.hypot(spot.x - s.x, spot.y - s.cy) < 70) {
      spot = spots[(spots.indexOf(spot) + 3) % spots.length] ?? spot;
    }
    s.orb = { ...spot };
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.x = 320; s.cy = FLOOR - 20; s.vy = 0; s.grounded = true;
    s.night = false; s.flipIn = FLIP_EVERY; s.timeLeft = GAME_TIME; s.elapsed = 0;
    s.orbs = 0; s.lives = 3; s.invuln = 0; s.blend = 0;
    reported.current = false;
    placeOrb();
    setHud({ mode: "DAY", flipIn: "10", orbs: 0, lives: 3, score: 0 });
    setPhase("playing");
  }, [placeOrb]);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.grounded) {
      s.vy = (s.night ? 1 : -1) * 720;
      s.grounded = false;
      sfx.jump();
    }
  }, [start]);

  const finish = useCallback((survived: boolean) => {
    const s = st.current;
    const final = scoreOf() + (survived ? 400 : 0);
    setHud((h) => ({ ...h, score: final }));
    setPhase("over");
    if (survived) sfx.win(); else sfx.over();
    if (!reported.current && final > 0) {
      reported.current = true;
      onScore(final, `${s.orbs} orbs · ${Math.floor(s.elapsed)}s ${survived ? "· full shift survived" : "survived"}`);
    }
  }, [onScore, scoreOf]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const lerpColor = (a: [number, number, number], b: [number, number, number], f: number) =>
      `rgb(${a.map((v, i) => Math.round(v + ((b[i] ?? v) - v) * f)).join(",")})`;

    const drawSpikes = (ranges: [number, number][], baseY: number, up: boolean, deadly: boolean) => {
      for (const [x1, x2] of ranges) {
        for (let x = x1; x < x2; x += 17) {
          if (deadly) {
            ctx.fillStyle = "#e11d48";
            ctx.beginPath();
            ctx.moveTo(x, baseY);
            ctx.lineTo(x + 8.5, baseY + (up ? -30 : 30));
            ctx.lineTo(x + 17, baseY);
            ctx.closePath(); ctx.fill();
          } else if (up) {
            // harmless day flowers where the spikes sleep
            ctx.strokeStyle = "#3f9d4e"; ctx.lineWidth = 2.5;
            ctx.beginPath(); ctx.moveTo(x + 8, baseY); ctx.lineTo(x + 8, baseY - 13); ctx.stroke();
            ctx.fillStyle = "#f9a8d4";
            ctx.beginPath(); ctx.arc(x + 8, baseY - 17, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = "#fde047";
            ctx.beginPath(); ctx.arc(x + 8, baseY - 17, 2, 0, Math.PI * 2); ctx.fill();
          } else {
            // harmless night icicles
            ctx.fillStyle = "rgba(186,230,253,0.75)";
            ctx.beginPath();
            ctx.moveTo(x + 2, baseY); ctx.lineTo(x + 8.5, baseY + 20); ctx.lineTo(x + 15, baseY);
            ctx.closePath(); ctx.fill();
          }
        }
      }
    };

    const draw = () => {
      const s = st.current;
      const f = s.blend;
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, lerpColor([125, 211, 252], [13, 16, 48], f));
      sky.addColorStop(1, lerpColor([254, 243, 199], [49, 46, 129], f));
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // stars fade in
      ctx.fillStyle = `rgba(255,255,255,${f * 0.9})`;
      for (let i = 0; i < 46; i++) {
        const sx = (i * 137) % W, sy = 66 + ((i * 71) % 220);
        ctx.globalAlpha = f * (0.4 + ((i * 29) % 10) / 16);
        ctx.fillRect(sx, sy, 2, 2);
      }
      ctx.globalAlpha = 1;
      // sun / moon crossfade on an arc
      const sunX = 90 + f * 460, sunY = 96 - Math.sin(f * Math.PI) * 34;
      ctx.fillStyle = `rgba(251,191,36,${1 - f})`;
      ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `rgba(226,232,240,${f})`;
      ctx.beginPath(); ctx.arc(sunX, sunY, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lerpColor([125, 211, 252], [13, 16, 48], f);
      ctx.globalAlpha = f;
      ctx.beginPath(); ctx.arc(sunX + 11, sunY - 6, 20, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
      // flip warning pulse
      if (phaseRef.current === "playing" && s.flipIn <= 1.1) {
        ctx.strokeStyle = `rgba(255,255,255,${0.35 + Math.sin(performance.now() / 70) * 0.3})`;
        ctx.lineWidth = 6; ctx.strokeRect(3, 3, W - 6, H - 6);
        ctx.fillStyle = "#fff"; ctx.font = "900 21px 'Unbounded', sans-serif"; ctx.textAlign = "center";
        ctx.fillText(s.night ? "DAWN INCOMING" : "NIGHT INCOMING", W / 2, 96);
      }
      // ceiling + floor
      ctx.fillStyle = lerpColor([120, 84, 50], [30, 27, 75], f);
      ctx.fillRect(0, 0, W, CEIL);
      ctx.fillStyle = lerpColor([146, 104, 60], [38, 34, 92], f);
      ctx.fillRect(0, FLOOR, W, H - FLOOR);
      ctx.fillStyle = lerpColor([74, 160, 84], [99, 102, 241], f);
      ctx.fillRect(0, FLOOR, W, 6);
      ctx.fillRect(0, CEIL - 6, W, 6);
      drawSpikes(FLOOR_SPIKES, FLOOR, true, !s.night);
      drawSpikes(CEIL_SPIKES, CEIL, false, s.night);
      // platforms
      for (const p of PLATS) {
        const solid = (p.phase === "day") !== s.night;
        const isDay = p.phase === "day";
        ctx.globalAlpha = solid ? 1 : 0.3;
        ctx.fillStyle = isDay ? "#f59e0b" : "#a5b4fc";
        roundRect(ctx, p.x, p.y, p.w, 14, 7); ctx.fill();
        ctx.fillStyle = isDay ? "#fde68a" : "#e0e7ff";
        roundRect(ctx, p.x, p.y, p.w, 6, 3); ctx.fill();
        ctx.fillStyle = isDay ? "#92400e" : "#3730a3";
        ctx.font = "700 11px 'Chakra Petch', sans-serif"; ctx.textAlign = "center";
        ctx.fillText(isDay ? "☀ SUN" : "☾ MOON", p.x + p.w / 2, p.y + 26);
        if (!solid) {
          ctx.strokeStyle = isDay ? "#f59e0b" : "#a5b4fc"; ctx.lineWidth = 2; ctx.setLineDash([5, 5]);
          roundRect(ctx, p.x - 3, p.y - 3, p.w + 6, 20, 8); ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.globalAlpha = 1;
      }
      // orb
      const pulse = 1 + Math.sin(performance.now() / 220) * 0.16;
      const orbGrad = ctx.createRadialGradient(s.orb.x, s.orb.y, 2, s.orb.x, s.orb.y, 22 * pulse);
      orbGrad.addColorStop(0, "rgba(255,255,255,0.95)");
      orbGrad.addColorStop(0.4, s.night ? "rgba(165,180,252,0.85)" : "rgba(251,191,36,0.85)");
      orbGrad.addColorStop(1, "rgba(251,191,36,0)");
      ctx.fillStyle = orbGrad;
      ctx.beginPath(); ctx.arc(s.orb.x, s.orb.y, 22 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s.orb.x, s.orb.y, 7, 0, Math.PI * 2); ctx.fill();
      // player — flips upside down at night
      const blink = s.invuln > 0 && Math.floor(performance.now() / 110) % 2 === 0;
      ctx.globalAlpha = blink ? 0.35 : 1;
      ctx.save();
      ctx.translate(s.x, s.cy);
      ctx.scale(s.face, s.night ? -1 : 1);
      ctx.fillStyle = s.night ? "#818cf8" : "#f97316";
      roundRect(ctx, -12, -8, 24, 28, 9); ctx.fill();
      ctx.fillStyle = "#fff7ed";
      ctx.beginPath(); ctx.arc(2, -15, 10, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1e1b4b";
      ctx.beginPath(); ctx.arc(5.5, -16, 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = s.night ? "#312e81" : "#c2410c";
      ctx.beginPath(); ctx.arc(0, -21, 10, Math.PI, 0); ctx.fill();
      ctx.strokeStyle = s.night ? "#818cf8" : "#f97316"; ctx.lineWidth = 5.5; ctx.lineCap = "round";
      const run = s.grounded && (keys.current.left || keys.current.right) ? Math.sin(performance.now() / 85) * 7 : 2.5;
      ctx.beginPath(); ctx.moveTo(-5, 18); ctx.lineTo(-5 + run, 26); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(6, 18); ctx.lineTo(6 - run, 26); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
      // flip countdown bar
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      roundRect(ctx, W / 2 - 90, 14, 180, 10, 5); ctx.fill();
      ctx.fillStyle = s.flipIn <= 1.1 ? "#ef4444" : s.night ? "#a5b4fc" : "#fbbf24";
      roundRect(ctx, W / 2 - 90, 14, 180 * Math.max(0, s.flipIn / FLIP_EVERY), 10, 5); ctx.fill();
    };

    const hurt = () => {
      const s = st.current;
      s.lives -= 1; s.invuln = 2; sfx.boom();
      if (s.lives <= 0) { finish(false); return; }
      s.x = 320;
      s.cy = s.night ? CEIL + 22 : FLOOR - 22;
      s.vy = 0;
    };

    const step = (dt: number) => {
      const s = st.current;
      s.elapsed += dt;
      s.timeLeft -= dt;
      s.invuln = Math.max(0, s.invuln - dt);
      s.blend += ((s.night ? 1 : 0) - s.blend) * Math.min(1, dt * 3.4);
      s.flipIn -= dt;
      if (s.flipIn <= 0) {
        s.night = !s.night;
        s.flipIn = FLIP_EVERY;
        s.invuln = Math.max(s.invuln, 1.4);
        s.grounded = false;
        sfx.flip();
        placeOrb();
      }
      if (s.timeLeft <= 0) { finish(true); return; }

      const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      if (dir !== 0) s.face = dir;
      s.x = Math.max(18, Math.min(W - 18, s.x + dir * 248 * dt));
      const g = s.night ? -2050 : 2050;
      const prevCy = s.cy;
      s.vy += g * dt;
      s.cy += s.vy * dt;
      s.grounded = false;
      const half = 20;
      if (!s.night) {
        if (s.cy + half >= FLOOR && s.vy >= 0) { s.cy = FLOOR - half; s.vy = 0; s.grounded = true; }
        for (const p of PLATS) {
          if (p.phase !== "day") continue;
          if (s.vy >= 0 && s.x > p.x - 8 && s.x < p.x + p.w + 8 &&
            prevCy + half <= p.y + 4 && s.cy + half >= p.y) {
            s.cy = p.y - half; s.vy = 0; s.grounded = true;
          }
        }
        if (s.cy < CEIL + half) { s.cy = CEIL + half; s.vy = Math.max(0, s.vy); }
      } else {
        if (s.cy - half <= CEIL && s.vy <= 0) { s.cy = CEIL + half; s.vy = 0; s.grounded = true; }
        for (const p of PLATS) {
          if (p.phase !== "night") continue;
          const bottom = p.y + 14;
          if (s.vy <= 0 && s.x > p.x - 8 && s.x < p.x + p.w + 8 &&
            prevCy - half >= bottom - 4 && s.cy - half <= bottom) {
            s.cy = bottom + half; s.vy = 0; s.grounded = true;
          }
        }
        if (s.cy > FLOOR - half) { s.cy = FLOOR - half; s.vy = Math.min(0, s.vy); }
      }
      // deadly spikes for the current phase
      if (s.invuln <= 0) {
        if (!s.night && s.cy + half > FLOOR - 26 &&
          FLOOR_SPIKES.some(([a, b]) => s.x > a + 4 && s.x < b - 4)) { hurt(); return; }
        if (s.night && s.cy - half < CEIL + 26 &&
          CEIL_SPIKES.some(([a, b]) => s.x > a + 4 && s.x < b - 4)) { hurt(); return; }
      }
      if (Math.hypot(s.x - s.orb.x, s.cy - s.orb.y) < 34) {
        s.orbs += 1; sfx.star();
        placeOrb();
      }
      setHud({
        mode: s.night ? "☾ NIGHT" : "☀ DAY",
        flipIn: Math.ceil(s.flipIn).toString(),
        orbs: s.orbs, lives: s.lives, score: scoreOf(),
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
  }, [accent, finish, placeOrb, scoreOf]);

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
      <Hud theme="daynight" items={[
        { label: "PHASE", value: hud.mode, color: hud.mode.includes("NIGHT") ? "#a5b4fc" : "#fbbf24" },
        { label: "FLIP IN", value: `${hud.flipIn}s`, color: Number(hud.flipIn) <= 2 ? "#ef4444" : undefined },
        { label: "ORBS", value: hud.orbs },
        { label: "LIVES", value: "♥".repeat(Math.max(0, hud.lives)) || "—", color: "#f471b5" },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fbbf24" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-2xl border border-[#45457f] shadow-[0_12px_36px_rgba(0,0,0,0.5)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Night Shift game board"
          className="block h-auto w-full touch-none select-none" />
        {phase === "ready" && (
          <Overlay theme="daynight" accent={accent} title="NIGHT SHIFT"
            sub="Every 10 seconds day flips to night and the rules flip with it: gravity reverses, sun platforms go ghostly while moon platforms solidify, and the deadly spikes swap sides. Hold ◀ ▶ to move, tap JUMP to jump. Collect orbs and survive the 90-second shift."
            actionLabel="Insert coin · Clock in" onAction={start} />
        )}
        {phase === "over" && (
          <Overlay theme="daynight" accent={accent} title={hud.lives > 0 ? "SHIFT COMPLETE" : "SHIFT OVER"}
            sub={`You collected ${hud.orbs} orbs. Score ${hud.score}.`}
            actionLabel="Clock in again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="daynight" label="Move left" onHold={(h) => { keys.current.left = h; }}>
          <ChevronLeft size={26} />
        </HoldButton>
        <HoldButton theme="daynight" label="Move right" onHold={(h) => { keys.current.right = h; }}>
          <ChevronRight size={26} />
        </HoldButton>
        <PadButton theme="daynight" label="Jump" wide onPress={jump}>
          <span className="inline-flex items-center gap-2 font-display text-sm font-bold">
            <ArrowBigUpDash size={20} /> JUMP
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center text-sm text-[#9a97c3]">Hold ◀ ▶ to move · tap JUMP · keyboard: ← → + Space — at night you fall upward, so jump means down</p>
    </div>
  );
}
