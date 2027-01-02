import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Bug } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360, FLOOR = H - 52, CEIL = 52, PX = 96;
type Glitch = "none" | "gravity" | "swap" | "overdrive" | "tear" | "lag";
const GLITCH_LABEL: Record<Exclude<Glitch, "none">, string> = {
  gravity: "GRAVITY FLIPPED", swap: "CONTROLS SWAPPED", overdrive: "OVERDRIVE",
  tear: "SIGNAL TEAR", lag: "INPUT LAG",
};
interface Obstacle { x: number; w: number; h: number; ceil: boolean }

export function GlitchRunner({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, glitch: "STABLE" });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const st = useRef({
    y: FLOOR, vy: 0, jumps: 0, ducking: false, gDir: 1,
    obstacles: [] as Obstacle[], spawnIn: 1.1, speed: 295, dist: 0,
    glitch: "none" as Glitch, glitchT: 0, nextGlitch: 5,
    banner: "", bannerT: 0, queue: [] as { act: "jump" | "duckOn" | "duckOff"; at: number }[],
    clock: 0,
  });

  const start = useCallback(() => {
    const s = st.current;
    s.y = FLOOR; s.vy = 0; s.jumps = 0; s.ducking = false; s.gDir = 1;
    s.obstacles = []; s.spawnIn = 1.1; s.speed = 295; s.dist = 0;
    s.glitch = "none"; s.glitchT = 0; s.nextGlitch = 5;
    s.banner = ""; s.bannerT = 0; s.queue = []; s.clock = 0;
    reported.current = false;
    setHud({ score: 0, glitch: "STABLE" }); setPhase("playing");
  }, []);

  const doJump = useCallback(() => {
    const s = st.current;
    if (s.jumps < 2) {
      s.vy = (s.jumps === 0 ? -745 : -620) * s.gDir;
      s.jumps += 1; s.ducking = false; sfx.jump();
    }
  }, []);

  const press = useCallback((act: "jump" | "duckOn" | "duckOff") => {
    if (phaseRef.current !== "playing") { if (act === "jump") start(); return; }
    const s = st.current;
    let a = act;
    if (s.glitch === "swap") {
      a = act === "jump" ? "duckOn" : act === "duckOn" ? "jump" : "duckOff";
    }
    const run = (x: typeof a) => {
      if (x === "jump") doJump();
      else if (x === "duckOn") s.ducking = true;
      else s.ducking = false;
    };
    if (s.glitch === "lag") s.queue.push({ act: a, at: s.clock + 0.26 });
    else run(a);
  }, [start, doJump]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    const off = document.createElement("canvas");
    off.width = W; off.height = H;
    const octx = off.getContext("2d"); if (!octx) return;
    let raf = 0; let last = performance.now();

    const drawScene = (c: CanvasRenderingContext2D) => {
      const s = st.current;
      // chunky pixel scene on a near-black green CRT
      c.fillStyle = "#04140a"; c.fillRect(0, 0, W, H);
      c.fillStyle = "rgba(163,230,53,0.10)";
      for (let i = 0; i < 30; i++) c.fillRect((i * 113) % W, CEIL + ((i * 71) % (FLOOR - CEIL)), 4, 4);
      // circuit backdrop — right-angle pixel traces
      c.fillStyle = "rgba(163,230,53,0.28)";
      for (let i = 0; i < 7; i++) {
        const x = Math.round(((i * 128 - (s.dist * 0.3) % 896) + 896) % 896 - 64);
        const midY = Math.round(H / 2 + ((i * 47) % 60) - 30);
        c.fillRect(x, CEIL, 4, midY - CEIL);
        c.fillRect(x, midY, 56, 4);
        c.fillRect(x + 48, midY - 4, 12, 12);
      }
      // floor + ceiling — checker tiles, live side lit lime
      for (let tx = 0; tx < W; tx += 32) {
        const shift = Math.floor(s.dist / 32) % 2;
        c.fillStyle = (tx / 32 + shift) % 2 === 0 ? "#0a2412" : "#061a0d";
        c.fillRect(tx, FLOOR, 32, H - FLOOR);
        c.fillStyle = (tx / 32 + shift) % 2 === 0 ? "#061a0d" : "#0a2412";
        c.fillRect(tx, 0, 32, CEIL);
      }
      c.fillStyle = s.gDir === 1 ? "#a3e635" : "#365314";
      c.fillRect(0, FLOOR, W, 5);
      c.fillStyle = s.gDir === -1 ? "#a3e635" : "#365314";
      c.fillRect(0, CEIL - 5, W, 5);
      // obstacles — stepped pixel spikes
      for (const o of s.obstacles) {
        const steps = 5;
        for (let i = 0; i < steps; i++) {
          const sw = o.w * (1 - i / steps);
          const sx = o.x + (o.w - sw) / 2;
          const sh = o.h / steps;
          c.fillStyle = i === steps - 1 ? "#fda4af" : "#e11d48";
          if (o.ceil) c.fillRect(Math.round(sx), Math.round(CEIL + i * sh), Math.round(sw), Math.ceil(sh));
          else c.fillRect(Math.round(sx), Math.round(FLOOR - (i + 1) * sh), Math.round(sw), Math.ceil(sh));
        }
      }
      // runner — a blocky sprite that flips with gravity
      const grounded = s.gDir === 1 ? s.y >= FLOOR : s.y <= CEIL;
      const ph = s.ducking && grounded ? 30 : 46, pw = 34;
      const py = Math.round(s.gDir === 1 ? s.y - ph : s.y);
      c.fillStyle = "#a3e635"; c.fillRect(PX, py, pw, ph);
      c.fillStyle = "#65a30d"; c.fillRect(PX, py + ph - 8, pw, 8);
      c.fillStyle = "#d9f99d"; c.fillRect(PX, py, pw, 6);
      c.fillStyle = "#04140a";
      const eyeY = s.gDir === 1 ? py + 10 : py + ph - 20;
      c.fillRect(PX + 17, eyeY, 13, 10);
      c.fillStyle = "#ffffff"; c.fillRect(PX + 23, eyeY + 3, 5, 5);
      // pixel legs, two-frame run cycle
      const frame = grounded ? (Math.floor(s.dist / 26) % 2 === 0 ? 1 : -1) : 1;
      const footY = s.gDir === 1 ? s.y : s.y - 10;
      c.fillStyle = "#65a30d";
      c.fillRect(PX + 6 + frame * 5, footY, 9, 10);
      c.fillRect(PX + 20 - frame * 5, footY, 9, 10);
      // glitch banner
      if (s.bannerT > 0) {
        const a = Math.min(1, s.bannerT / 0.4);
        c.globalAlpha = a;
        c.font = "20px 'Press Start 2P', monospace";
        c.textAlign = "center";
        const jx = (Math.random() - 0.5) * 6;
        c.fillStyle = "#ff00ff";
        c.fillText(s.banner, W / 2 + jx - 3, 96);
        c.fillStyle = "#00ffff";
        c.fillText(s.banner, W / 2 + jx + 3, 96);
        c.fillStyle = "#ffffff";
        c.fillText(s.banner, W / 2 + jx, 94);
        c.globalAlpha = 1;
      }
    };

    const draw = () => {
      const s = st.current;
      drawScene(octx);
      ctx.fillStyle = "#07071a"; ctx.fillRect(0, 0, W, H);
      if (s.glitch === "tear" && phaseRef.current === "playing") {
        const slices = 9;
        for (let i = 0; i < slices; i++) {
          const y0 = (H / slices) * i;
          const offX = (Math.random() - 0.5) * 34;
          ctx.drawImage(off, 0, y0, W, H / slices, offX, y0, W, H / slices);
        }
        ctx.globalAlpha = 0.16; ctx.fillStyle = "#f0f";
        ctx.fillRect(0, Math.random() * H, W, 3);
        ctx.fillStyle = "#0ff";
        ctx.fillRect(0, Math.random() * H, W, 2);
        ctx.globalAlpha = 1;
      } else {
        ctx.drawImage(off, 0, 0);
        // idle CRT misbehaviour: a faint rolling bar + occasional stray block
        const barY = (performance.now() / 14) % (H + 80) - 40;
        ctx.globalAlpha = 0.07; ctx.fillStyle = "#a3e635";
        ctx.fillRect(0, barY, W, 26);
        ctx.globalAlpha = 1;
        if (Math.random() < 0.06) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = Math.random() < 0.5 ? "#f0f" : "#0ff";
          ctx.fillRect(Math.random() * W, Math.random() * H, 26 + Math.random() * 60, 4);
          ctx.globalAlpha = 1;
        }
      }
    };

    const triggerGlitch = () => {
      const s = st.current;
      const options: Exclude<Glitch, "none">[] = ["gravity", "swap", "overdrive", "tear", "lag"];
      const g = options[Math.floor(Math.random() * options.length)] ?? "tear";
      s.glitch = g;
      s.glitchT = g === "gravity" ? 0.01 : 5.5;
      if (g === "gravity") {
        s.gDir *= -1;
        s.jumps = 0;
        s.glitch = "none";
        s.banner = GLITCH_LABEL.gravity;
      } else {
        s.banner = GLITCH_LABEL[g];
      }
      s.bannerT = 1.6;
      s.nextGlitch = 5.5 + Math.random() * 2.5;
      sfx.glitch();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.clock += dt;
      // delayed inputs
      s.queue = s.queue.filter((q) => {
        if (q.at <= s.clock) {
          if (q.act === "jump") doJump();
          else s.ducking = q.act === "duckOn";
          return false;
        }
        return true;
      });
      if (s.bannerT > 0) s.bannerT -= dt;
      if (s.glitch !== "none") {
        s.glitchT -= dt;
        if (s.glitchT <= 0) { s.glitch = "none"; s.ducking = false; }
      } else {
        s.nextGlitch -= dt;
        if (s.nextGlitch <= 0) triggerGlitch();
      }
      const speedMul = s.glitch === "overdrive" ? 1.55 : 1;
      s.speed = Math.min(640, s.speed + dt * 8);
      const speed = s.speed * speedMul;
      s.dist += speed * dt;
      // physics toward current gravity surface
      const gravity = (s.ducking ? 3300 : 2050) * s.gDir;
      s.vy += gravity * dt;
      s.y += s.vy * dt;
      if (s.gDir === 1 && s.y >= FLOOR) { s.y = FLOOR; s.vy = 0; s.jumps = 0; }
      if (s.gDir === -1 && s.y <= CEIL) { s.y = CEIL; s.vy = 0; s.jumps = 0; }
      if (s.y > FLOOR) s.y = FLOOR;
      if (s.y < CEIL) s.y = CEIL;
      // spawn spikes on either surface
      s.spawnIn -= dt;
      if (s.spawnIn <= 0) {
        s.obstacles.push({
          x: W + 30, w: 26 + Math.random() * 24, h: 38 + Math.random() * 34,
          ceil: Math.random() < 0.42,
        });
        s.spawnIn = (0.9 + Math.random() * 0.75) * (330 / speed) + 0.34;
      }
      const grounded = s.gDir === 1 ? s.y >= FLOOR : s.y <= CEIL;
      const ph = s.ducking && grounded ? 30 : 46;
      const top = s.gDir === 1 ? s.y - ph : s.y;
      const bottom = s.gDir === 1 ? s.y : s.y + ph;
      for (const o of s.obstacles) {
        o.x -= speed * dt;
        const oy0 = o.ceil ? CEIL : FLOOR - o.h;
        const oy1 = o.ceil ? CEIL + o.h : FLOOR;
        const hit = PX + 29 > o.x + 6 && PX + 5 < o.x + o.w - 6 && bottom - 3 > oy0 + 5 && top + 3 < oy1 - 5;
        if (hit) {
          const score = Math.floor(s.dist / 12);
          setPhase("over"); sfx.over();
          if (!reported.current && score > 0) {
            reported.current = true;
            onScore(score, `${Math.floor(s.dist / 50)}m through the glitches`);
          }
          return;
        }
      }
      s.obstacles = s.obstacles.filter((o) => o.x > -70);
      setHud({
        score: Math.floor(s.dist / 12),
        glitch: s.glitch === "none" ? (s.gDir === -1 ? "UPSIDE DOWN" : "STABLE") : GLITCH_LABEL[s.glitch],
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
  }, [accent, onScore, doJump]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") { e.preventDefault(); if (!e.repeat) press("jump"); }
      if (e.key === "ArrowDown" || e.key === "s") { e.preventDefault(); press("duckOn"); }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "s") press("duckOff");
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [press]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="glitch" items={[
        { label: "SCORE", value: hud.score, color: "#a3e635" },
        { label: "STATUS", value: hud.glitch, color: hud.glitch === "STABLE" ? "#4ade80" : "#f0abfc" },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fde68a" },
      ]} />
      <div className="game-frame crt relative mx-auto w-full max-w-[640px] overflow-hidden rounded-[30px] border-4 border-[#1a2e1a] bg-black shadow-[0_0_36px_rgba(163,230,53,0.18)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Glitch Runner game board"
          className="pixelated block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); press("jump"); }} />
        {phase === "ready" && <Overlay theme="glitch" accent={accent} title="GLITCH RUNNER" sub="The game is broken on purpose. Every few seconds it glitches: gravity flips, jump and duck swap, speed surges, the screen tears, your inputs lag. Adapt or die." actionLabel="Insert coin · Run" onAction={start} />}
        {phase === "over" && <Overlay theme="glitch" accent={accent} title="CRASHED. LITERALLY" sub={`Score ${hud.score}. The glitch got you — it gets everyone.`} actionLabel="Run it back" onAction={start} />}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <PadButton theme="glitch" label="Jump" wide onPress={() => press("jump")}>
          <span className="inline-flex items-center gap-2 font-pixel text-[10px]"><ArrowBigUpDash size={20} /> JUMP ×2</span>
        </PadButton>
        {/* HoldButton captures the pointer, so sliding a thumb off DUCK
            (or a cancel) still releases exactly once. press() semantics
            are unchanged — including the swap glitch turning duckOn into
            a jump while duckOff still just clears ducking. */}
        <HoldButton theme="glitch" label="Duck" onHold={(held) => press(held ? "duckOn" : "duckOff")}>
          <span className="inline-flex items-center gap-2 font-pixel text-[10px]"><Bug size={18} /> DUCK ↓</span>
        </HoldButton>
      </div>
      <p className="game-hint text-center font-lcd text-lg text-[#65a30d]">Tap JUMP twice to double-jump, hold DUCK — until the game swaps them · Space / ↓ also work</p>
    </div>
  );
}
