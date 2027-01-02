import { useCallback, useEffect, useRef, useState } from "react";
import { Wind } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay } from "./ui";

const W = 640, H = 360, PX = 138;

interface Gust { x: number; w: number; top: number; bottom: number }
interface Storm { x: number; y: number; r: number; seed: number }
interface Feather { x: number; y: number; taken: boolean }

/* No steering at all. Hold to spread your wings and catch the gusts;
   let go to dive. The wind decides everything else. */
export function WindRider({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ dist: 0, feathers: 0, score: 0, inGust: false });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const holding = useRef(false);
  // Wings stay spread while ANY hold source is down (sky finger, HOLD pad,
  // key), so releasing one thumb doesn't cancel the other.
  const holdSources = useRef(new Set<string>());
  const setHold = useCallback((source: string, held: boolean) => {
    if (held) holdSources.current.add(source); else holdSources.current.delete(source);
    holding.current = holdSources.current.size > 0;
  }, []);
  const st = useRef({
    y: 150, vy: 0, dist: 0, speed: 196, feathers: 0, inGust: false, wasGust: false,
    gusts: [] as Gust[], storms: [] as Storm[], items: [] as Feather[],
    gustIn: 0.6, stormIn: 2.4, featherIn: 1.4, t: 0,
    clouds: Array.from({ length: 9 }, (_, i) => ({ x: (i * 173) % W, y: 30 + ((i * 53) % 150), s: 0.7 + (i % 3) * 0.35 })),
  });

  const scoreOf = useCallback(() => {
    const s = st.current;
    return Math.floor(s.dist / 10) + s.feathers * 60;
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.y = 150; s.vy = 0; s.dist = 0; s.speed = 196; s.feathers = 0; s.t = 0;
    s.gusts = []; s.storms = []; s.items = [];
    s.gustIn = 0.5; s.stormIn = 2.6; s.featherIn = 1.2; s.inGust = false; s.wasGust = false;
    reported.current = false;
    setHud({ dist: 0, feathers: 0, score: 0, inGust: false });
    setPhase("playing");
  }, []);

  const crash = useCallback((why: string) => {
    const s = st.current;
    const final = scoreOf();
    setPhase("over");
    sfx.boom();
    if (!reported.current && final > 0) {
      reported.current = true;
      onScore(final, `${Math.floor(s.dist / 10)}m · ${s.feathers} feathers · ${why}`);
    }
  }, [onScore, scoreOf]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#7dd3fc"); sky.addColorStop(0.55, "#bae6fd"); sky.addColorStop(1, "#fef3c7");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      // sun
      ctx.fillStyle = "rgba(253,224,71,0.9)";
      ctx.beginPath(); ctx.arc(W - 84, 58, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(253,224,71,0.3)";
      ctx.beginPath(); ctx.arc(W - 84, 58, 46, 0, Math.PI * 2); ctx.fill();
      // drifting clouds
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      for (const c of s.clouds) {
        ctx.beginPath();
        ctx.ellipse(c.x, c.y, 38 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x + 24 * c.s, c.y + 4, 27 * c.s, 11 * c.s, 0, 0, Math.PI * 2);
        ctx.ellipse(c.x - 25 * c.s, c.y + 5, 23 * c.s, 10 * c.s, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // rolling hills
      for (const [base, amp, color, par] of [[318, 26, "#86c98a", 0.35], [338, 18, "#5da866", 0.6]] as const) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.moveTo(0, H);
        for (let x = 0; x <= W; x += 16) {
          ctx.lineTo(x, base - Math.abs(Math.sin((x + s.dist * par) / 130)) * amp);
        }
        ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
      }
      // gust columns
      for (const g of s.gusts) {
        const grad = ctx.createLinearGradient(g.x, 0, g.x + g.w, 0);
        grad.addColorStop(0, "rgba(255,255,255,0)");
        grad.addColorStop(0.5, "rgba(255,255,255,0.4)");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(g.x, g.top, g.w, g.bottom - g.top);
        ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2.5; ctx.lineCap = "round";
        for (let i = 0; i < 5; i++) {
          const sx = g.x + 14 + i * ((g.w - 28) / 4);
          const rise = ((performance.now() / 7 + i * 67) % (g.bottom - g.top));
          const sy = g.bottom - rise;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.quadraticCurveTo(sx + 9, sy - 16, sx + 2, sy - 32);
          ctx.stroke();
        }
        ctx.fillStyle = "rgba(21,94,138,0.75)";
        ctx.font = "700 11px 'Quicksand', sans-serif"; ctx.textAlign = "center";
        ctx.fillText("GUST ↑", g.x + g.w / 2, g.top + 16);
      }
      // feathers
      for (const f of s.items) {
        if (f.taken) continue;
        const bob = Math.sin(performance.now() / 300 + f.x / 40) * 4;
        ctx.save(); ctx.translate(f.x, f.y + bob); ctx.rotate(-0.6);
        ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#7fb6d9"; ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = "#b8860b";
        ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 17); ctx.stroke();
        ctx.restore();
      }
      // storm clouds
      for (const storm of s.storms) {
        ctx.fillStyle = "#475569";
        for (const [ox, oy, rr] of [[-0.7, 0.18, 0.72], [0, -0.22, 0.95], [0.72, 0.16, 0.7], [0.1, 0.34, 0.8]] as const) {
          ctx.beginPath(); ctx.arc(storm.x + ox * storm.r, storm.y + oy * storm.r, rr * storm.r, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = "#64748b";
        ctx.beginPath(); ctx.arc(storm.x - storm.r * 0.2, storm.y - storm.r * 0.34, storm.r * 0.55, 0, Math.PI * 2); ctx.fill();
        // lightning flicker
        if (Math.sin(performance.now() / 130 + storm.seed * 9) > 0.55) {
          ctx.fillStyle = "#fde047";
          ctx.beginPath();
          ctx.moveTo(storm.x + 2, storm.y + storm.r * 0.7);
          ctx.lineTo(storm.x - 8, storm.y + storm.r * 1.35);
          ctx.lineTo(storm.x + 1, storm.y + storm.r * 1.3);
          ctx.lineTo(storm.x - 4, storm.y + storm.r * 1.85);
          ctx.lineTo(storm.x + 11, storm.y + storm.r * 1.15);
          ctx.lineTo(storm.x + 3, storm.y + storm.r * 1.18);
          ctx.closePath(); ctx.fill();
        }
        // rain
        ctx.strokeStyle = "rgba(100,150,200,0.55)"; ctx.lineWidth = 2; ctx.lineCap = "round";
        for (let i = -2; i <= 2; i++) {
          const rx = storm.x + i * storm.r * 0.38;
          const fall = (performance.now() / 6 + i * 23) % 26;
          ctx.beginPath(); ctx.moveTo(rx, storm.y + storm.r * 0.75 + fall);
          ctx.lineTo(rx - 4, storm.y + storm.r * 0.75 + fall + 11); ctx.stroke();
        }
      }
      // paper plane + rider
      const tilt = Math.max(-0.42, Math.min(0.5, s.vy / 620));
      ctx.save(); ctx.translate(PX, s.y); ctx.rotate(tilt);
      if (s.inGust) {
        ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 3; ctx.lineCap = "round";
        for (let i = 0; i < 3; i++) {
          ctx.beginPath(); ctx.moveTo(-34 - i * 12, 10 + i * 7); ctx.lineTo(-52 - i * 12, 10 + i * 7); ctx.stroke();
        }
      }
      // wings spread when holding
      const wingLift = holding.current ? -15 : 5;
      ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(34, 0); ctx.lineTo(-26, wingLift); ctx.lineTo(-12, 3); ctx.lineTo(-26, 13);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath(); ctx.moveTo(34, 0); ctx.lineTo(-12, 3); ctx.lineTo(-4, 13); ctx.closePath(); ctx.fill();
      // rider
      ctx.fillStyle = "#e11d63";
      ctx.beginPath(); ctx.arc(-2, -9, 7.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#e11d63"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-8, -8);
      ctx.quadraticCurveTo(-24, -12 + Math.sin(performance.now() / 120) * 3, -34, -6);
      ctx.stroke();
      ctx.fillStyle = "#1d6fb8";
      ctx.beginPath(); ctx.arc(1, -11, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.t += dt;
      s.speed = Math.min(330, s.speed + dt * 3.2);
      s.dist += s.speed * dt;
      // spawn
      s.gustIn -= dt;
      if (s.gustIn <= 0) {
        const top = 24 + Math.random() * 60;
        s.gusts.push({ x: W + 40, w: 96 + Math.random() * 50, top, bottom: H - 34 });
        s.gustIn = 2.1 + Math.random() * 1.5;
      }
      s.stormIn -= dt;
      if (s.stormIn <= 0) {
        s.storms.push({ x: W + 70, y: 66 + Math.random() * 205, r: 27 + Math.random() * 15, seed: Math.random() * 10 });
        s.stormIn = Math.max(1.15, 2.3 - s.dist / 9000) + Math.random() * 0.9;
      }
      s.featherIn -= dt;
      if (s.featherIn <= 0) {
        s.items.push({ x: W + 40, y: 60 + Math.random() * 220, taken: false });
        s.featherIn = 1.7 + Math.random() * 1.6;
      }
      for (const g of s.gusts) g.x -= s.speed * dt;
      for (const storm of s.storms) storm.x -= s.speed * dt;
      for (const f of s.items) f.x -= s.speed * dt;
      for (const c of s.clouds) {
        c.x -= s.speed * 0.22 * dt;
        if (c.x < -80) { c.x = W + 80; c.y = 26 + Math.random() * 150; }
      }
      s.gusts = s.gusts.filter((g) => g.x + g.w > -30);
      s.storms = s.storms.filter((storm) => storm.x > -90);
      s.items = s.items.filter((f) => f.x > -40 && !f.taken);

      s.inGust = s.gusts.some((g) => PX > g.x && PX < g.x + g.w && s.y > g.top && s.y < g.bottom);
      if (s.inGust && !s.wasGust) sfx.gust();
      s.wasGust = s.inGust;

      // physics: wings + gust = climb; wings alone = gentle glide; dive = fall fast
      let gravity = holding.current ? 215 : 690;
      if (s.inGust) gravity = holding.current ? -880 : -260;
      s.vy += gravity * dt;
      s.vy *= Math.pow(0.32, dt); // air resistance
      s.vy = Math.max(-330, Math.min(430, s.vy));
      s.y += s.vy * dt;
      if (s.y < 24) { s.y = 24; s.vy = Math.max(0, s.vy); }

      for (const f of s.items) {
        if (!f.taken && Math.hypot(PX - f.x, s.y - f.y) < 32) {
          f.taken = true; s.feathers += 1; sfx.star();
        }
      }
      if (s.y > H - 42) { crash("came down in the hills"); return; }
      for (const storm of s.storms) {
        if (Math.hypot(PX - storm.x, s.y - storm.y) < storm.r * 0.92 + 10) {
          crash("flew into a storm");
          return;
        }
      }
      setHud({ dist: Math.floor(s.dist / 10), feathers: s.feathers, score: scoreOf(), inGust: s.inGust });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, crash, scoreOf]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") {
        e.preventDefault();
        if (phaseRef.current !== "playing") { if (!e.repeat) start(); return; }
        setHold("key", true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") setHold("key", false);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start, setHold]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="sky" items={[
        { label: "DISTANCE", value: `${hud.dist}m`, color: "#1d6fb8" },
        { label: "FEATHERS", value: hud.feathers },
        { label: "WIND", value: hud.inGust ? "GUST ↑" : "calm", color: hud.inGust ? "#16a34a" : undefined },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b8860b" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-[28px] border-2 border-[#bae6fd] shadow-[0_12px_32px_rgba(56,150,220,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Wind Rider game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => {
            e.preventDefault();
            // The overlay button is the only way to start/restart; a tap on
            // the sky never starts the game by accident.
            if (phaseRef.current !== "playing") return;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
            setHold(`canvas-${e.pointerId}`, true);
          }}
          onPointerUp={(e) => { setHold(`canvas-${e.pointerId}`, false); }}
          onPointerCancel={(e) => { setHold(`canvas-${e.pointerId}`, false); }} />
        {phase === "ready" && (
          <Overlay theme="sky" accent={accent} title="WIND RIDER"
            sub="No steering at all. Hold the button (or press and hold the sky) to spread your wings — inside a gust column that lifts you skyward. Let go to dive. Dodge the storm clouds, gather feathers, ride as far as the wind takes you."
            actionLabel="Insert coin · Ride" onAction={start} />
        )}
        {phase === "over" && (
          <Overlay theme="sky" accent={accent} title="DOWN YOU GO"
            sub={`You rode ${hud.dist}m and gathered ${hud.feathers} feathers. Score ${hud.score}.`}
            actionLabel="Ride again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px]">
        <HoldButton theme="sky" label="Hold to spread wings and catch gusts" wide
          onHold={(h) => { setHold("pad", h); }}>
          <span className="inline-flex items-center gap-2 font-soft text-base font-bold">
            <Wind size={20} /> HOLD — SPREAD WINGS
          </span>
        </HoldButton>
      </div>
      <p className="game-hint text-center font-soft text-sm font-semibold text-[#7fb6d9]">Hold the button or the sky to catch gusts · release to dive · keyboard: Space / ↑</p>
    </div>
  );
}
