import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Crosshair } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay } from "./ui";

const W = 640, H = 360, SHIP_Y = 306;

interface Bullet { x: number; y: number; vx: number; vy: number; hostile: boolean }
interface Enemy { x: number; y: number; hp: number; kind: "drone" | "weaver" | "carrier"; t: number; fireIn: number }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; color: string }

/* The shooting cabinet: a wireframe vector shmup. Move, hold fire,
   clear the waves, don't get hit. */
export function VectorStrike({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ wave: 1, kills: 0, lives: 3, score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false, fire: false });
  const pointerX = useRef<number | null>(null);
  // Touch/pen drag is relative in X: offset = finger X − ship X at drag
  // start, so the ship keeps its distance from the fingertip instead of
  // hiding under it. Mouse stays absolute (offset 0).
  const drag = useRef<{ id: number; offset: number } | null>(null);
  const st = useRef({
    x: W / 2, lives: 3, invuln: 0, score: 0, kills: 0, wave: 1,
    bullets: [] as Bullet[], enemies: [] as Enemy[], particles: [] as Particle[],
    spawnIn: 0.4, fireIn: 0, waveKills: 0, t: 0,
    stars: Array.from({ length: 70 }, (_, i) => ({ x: (i * 89) % W, y: (i * 57) % H, s: 0.6 + (i % 3) * 0.7 })),
  });

  const start = useCallback(() => {
    const s = st.current;
    s.x = W / 2; s.lives = 3; s.invuln = 0; s.score = 0; s.kills = 0; s.wave = 1;
    s.bullets = []; s.enemies = []; s.particles = [];
    s.spawnIn = 0.4; s.fireIn = 0; s.waveKills = 0; s.t = 0;
    reported.current = false;
    setHud({ wave: 1, kills: 0, lives: 3, score: 0 });
    setPhase("playing");
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const wire = (points: [number, number][], color: string, width = 2) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = "round";
      ctx.shadowColor = color; ctx.shadowBlur = 9;
      ctx.beginPath();
      points.forEach(([px, py], i) => { if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
      ctx.closePath(); ctx.stroke();
      ctx.shadowBlur = 0;
    };

    const draw = () => {
      const s = st.current;
      ctx.fillStyle = "#020604"; ctx.fillRect(0, 0, W, H);
      // starfield streaks
      ctx.strokeStyle = "rgba(134,239,172,0.55)"; ctx.lineWidth = 1.4;
      for (const star of s.stars) {
        ctx.beginPath(); ctx.moveTo(star.x, star.y); ctx.lineTo(star.x, star.y + 5 + star.s * 5); ctx.stroke();
      }
      // vector horizon grid
      ctx.strokeStyle = "rgba(74,222,128,0.28)"; ctx.lineWidth = 1.2;
      for (let i = 0; i <= 12; i++) {
        const x = (i / 12) * W;
        ctx.beginPath(); ctx.moveTo(W / 2 + (x - W / 2) * 0.32, H - 42); ctx.lineTo(x, H); ctx.stroke();
      }
      for (let i = 0; i < 4; i++) {
        const y = H - 42 + i * i * 4.4 + ((s.t * 46) % 13);
        if (y > H) continue;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      // enemies
      for (const e of s.enemies) {
        if (e.kind === "drone") {
          wire([[e.x, e.y + 17], [e.x - 17, e.y - 11], [e.x, e.y - 4], [e.x + 17, e.y - 11]], "#f0abfc");
          wire([[e.x, e.y + 8], [e.x - 7, e.y - 5], [e.x + 7, e.y - 5]], "#e879f9", 1.4);
        } else if (e.kind === "weaver") {
          const flap = Math.sin(e.t * 9) * 7;
          wire(
            [[e.x, e.y + 15], [e.x - 24, e.y - 8 - flap], [e.x - 8, e.y - 2], [e.x, e.y - 13],
             [e.x + 8, e.y - 2], [e.x + 24, e.y - 8 - flap]],
            "#fbbf24",
          );
        } else {
          wire(
            [[e.x - 30, e.y - 16], [e.x + 30, e.y - 16], [e.x + 38, e.y + 10], [e.x + 16, e.y + 22],
             [e.x - 16, e.y + 22], [e.x - 38, e.y + 10]],
            "#fb7185", 2.6,
          );
          wire([[e.x - 16, e.y - 16], [e.x, e.y + 8], [e.x + 16, e.y - 16]], "#fda4af", 1.5);
          // hp pips
          ctx.fillStyle = "#fb7185";
          for (let i = 0; i < e.hp; i++) ctx.fillRect(e.x - 18 + i * 10, e.y - 30, 7, 4);
        }
      }
      // bullets
      for (const b of s.bullets) {
        ctx.strokeStyle = b.hostile ? "#fb7185" : "#a7f3d0";
        ctx.lineWidth = 3; ctx.lineCap = "round";
        ctx.shadowColor = ctx.strokeStyle; ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - b.vx * 0.028, b.y - b.vy * 0.028);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      // particles
      for (const p of s.particles) {
        ctx.globalAlpha = Math.max(0, p.life * 2.2);
        ctx.strokeStyle = p.color; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // ship
      const blink = s.invuln > 0 && Math.floor(performance.now() / 100) % 2 === 0;
      if (!blink) {
        const bob = Math.sin(performance.now() / 240) * 2;
        const y = SHIP_Y + bob;
        // engine flame
        const flame = 13 + Math.random() * 11;
        wire([[s.x - 7, y + 17], [s.x, y + 17 + flame], [s.x + 7, y + 17]], "#fbbf24", 2);
        wire([[s.x, y - 26], [s.x - 24, y + 18], [s.x - 8, y + 11], [s.x + 8, y + 11], [s.x + 24, y + 18]], "#4ade80", 2.6);
        wire([[s.x, y - 26], [s.x, y + 11]], "#86efac", 1.5);
        wire([[s.x - 24, y + 18], [s.x - 8, y + 11]], "#22d3ee", 2);
        wire([[s.x + 24, y + 18], [s.x + 8, y + 11]], "#22d3ee", 2);
        ctx.fillStyle = "#ecfdf5";
        ctx.beginPath(); ctx.arc(s.x, y - 9, 3.4, 0, Math.PI * 2); ctx.fill();
      }
      // wave banner
      if (phaseRef.current === "playing" && s.t < 1.6) {
        ctx.fillStyle = "rgba(74,222,128,0.95)";
        ctx.font = "700 34px 'VT323', monospace"; ctx.textAlign = "center";
        ctx.fillText(`— WAVE ${s.wave} —`, W / 2, 92);
      }
    };

    const explode = (x: number, y: number, color: string, n = 16) => {
      const s = st.current;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 60 + Math.random() * 230;
        s.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.55, color });
      }
    };

    const gameOver = () => {
      const s = st.current;
      setPhase("over");
      sfx.boom();
      if (!reported.current && s.score > 0) {
        reported.current = true;
        onScore(s.score, `wave ${s.wave} · ${s.kills} kills`);
      }
    };

    const hurt = () => {
      const s = st.current;
      s.lives -= 1; s.invuln = 1.8;
      explode(s.x, SHIP_Y, "#4ade80", 24);
      sfx.boom();
      if (s.lives <= 0) gameOver();
    };

    const step = (dt: number) => {
      const s = st.current;
      s.t += dt;
      s.invuln = Math.max(0, s.invuln - dt);
      for (const star of s.stars) {
        star.y += (52 + star.s * 66) * dt;
        if (star.y > H + 12) { star.y = -12; star.x = Math.random() * W; }
      }
      // movement
      if (pointerX.current !== null) {
        const dx = pointerX.current - s.x;
        s.x += Math.max(-560 * dt, Math.min(560 * dt, dx * Math.min(1, dt * 14)));
      } else {
        const dir = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
        s.x += dir * 372 * dt;
      }
      s.x = Math.max(30, Math.min(W - 30, s.x));
      // fire
      s.fireIn -= dt;
      if ((keys.current.fire || pointerX.current !== null) && s.fireIn <= 0) {
        s.bullets.push({ x: s.x - 13, y: SHIP_Y - 12, vx: 0, vy: -560, hostile: false });
        s.bullets.push({ x: s.x + 13, y: SHIP_Y - 12, vx: 0, vy: -560, hostile: false });
        s.fireIn = 0.16;
        sfx.shoot();
      }
      // spawn
      s.spawnIn -= dt;
      if (s.spawnIn <= 0) {
        const roll = Math.random();
        const kind: Enemy["kind"] = s.wave >= 2 && roll > 0.86 ? "carrier" : roll > 0.52 ? "weaver" : "drone";
        s.enemies.push({
          x: 44 + Math.random() * (W - 88), y: -34,
          hp: kind === "carrier" ? 7 + s.wave : kind === "weaver" ? 2 : 1,
          kind, t: Math.random() * 6, fireIn: 1.2 + Math.random() * 1.8,
        });
        s.spawnIn = Math.max(0.42, 1.05 - s.wave * 0.09) * (0.7 + Math.random() * 0.6);
      }
      // enemies
      for (const e of s.enemies) {
        e.t += dt;
        const fall = e.kind === "carrier" ? 44 : e.kind === "weaver" ? 96 + s.wave * 5 : 82 + s.wave * 6;
        e.y += fall * dt;
        if (e.kind === "weaver") e.x += Math.sin(e.t * 3.4) * 128 * dt;
        if (e.kind === "drone") e.x += Math.sin(e.t * 1.7) * 34 * dt;
        e.x = Math.max(30, Math.min(W - 30, e.x));
        e.fireIn -= dt;
        if (e.fireIn <= 0 && e.y > 10 && e.y < SHIP_Y - 90) {
          const dx = s.x - e.x, dy = SHIP_Y - e.y;
          const len = Math.hypot(dx, dy) || 1;
          const sp = 196 + s.wave * 12;
          s.bullets.push({ x: e.x, y: e.y + 14, vx: (dx / len) * sp, vy: (dy / len) * sp, hostile: true });
          e.fireIn = Math.max(1.1, 2.6 - s.wave * 0.16) * (0.75 + Math.random() * 0.6);
        }
      }
      // bullets
      for (const b of s.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
      s.bullets = s.bullets.filter((b) => b.y > -30 && b.y < H + 30 && b.x > -30 && b.x < W + 30);
      // collisions: player bullets vs enemies
      const deadBullets = new Set<Bullet>();
      const deadEnemies = new Set<Enemy>();
      for (const b of s.bullets) {
        if (b.hostile) continue;
        for (const e of s.enemies) {
          if (deadEnemies.has(e)) continue;
          const r = e.kind === "carrier" ? 36 : 21;
          if (Math.hypot(b.x - e.x, b.y - e.y) < r) {
            deadBullets.add(b);
            e.hp -= 1;
            if (e.hp <= 0) {
              deadEnemies.add(e);
              s.kills += 1; s.waveKills += 1;
              s.score += e.kind === "carrier" ? 300 : e.kind === "weaver" ? 150 : 100;
              explode(e.x, e.y, e.kind === "carrier" ? "#fb7185" : e.kind === "weaver" ? "#fbbf24" : "#f0abfc");
              sfx.boom();
            } else {
              explode(b.x, b.y, "#fda4af", 4);
            }
            break;
          }
        }
      }
      s.bullets = s.bullets.filter((b) => !deadBullets.has(b));
      s.enemies = s.enemies.filter((e) => !deadEnemies.has(e));
      // wave progression
      if (s.waveKills >= 8 + s.wave * 4) {
        s.wave += 1; s.waveKills = 0; s.t = 0;
        s.score += 250;
        sfx.clear();
      }
      // hostile bullets + ramming
      if (s.invuln <= 0) {
        const hitBullet = s.bullets.find((b) => b.hostile && Math.hypot(b.x - s.x, b.y - SHIP_Y) < 20);
        const rammer = s.enemies.find((e) => Math.hypot(e.x - s.x, e.y - SHIP_Y) < 34);
        if (hitBullet) {
          s.bullets = s.bullets.filter((b) => b !== hitBullet);
          hurt();
          if (phaseRef.current !== "playing") return;
        } else if (rammer) {
          s.enemies = s.enemies.filter((e) => e !== rammer);
          explode(rammer.x, rammer.y, "#f0abfc");
          hurt();
          if (phaseRef.current !== "playing") return;
        }
      }
      s.enemies = s.enemies.filter((e) => e.y < H + 46);
      for (const p of s.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      s.particles = s.particles.filter((p) => p.life > 0);
      setHud({ wave: s.wave, kills: s.kills, lives: Math.max(0, s.lives), score: s.score });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore]);

  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = v; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = v; e.preventDefault(); }
      if (e.key === " ") {
        e.preventDefault();
        keys.current.fire = v;
        if (v && !e.repeat && phaseRef.current !== "playing") start();
      }
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start]);

  const toGameX = (e: React.PointerEvent): number | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return ((e.clientX - rect.left) / rect.width) * W;
  };

  const onDragStart = (e: React.PointerEvent) => {
    e.preventDefault();
    if (drag.current) return; // one steering finger; ◀ ▶ / FIRE are separate pads
    const x = toGameX(e); if (x === null) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    const offset = e.pointerType === "mouse" ? 0 : x - st.current.x;
    drag.current = { id: e.pointerId, offset };
    pointerX.current = x - offset;
  };

  const onDragMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const x = toGameX(e); if (x === null) return;
    pointerX.current = x - d.offset;
  };

  const onDragEnd = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    pointerX.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="vector" items={[
        { label: "WAVE", value: hud.wave, color: "#4ade80" },
        { label: "KILLS", value: hud.kills },
        { label: "SHIPS", value: "▲".repeat(hud.lives) || "—", color: "#4ade80" },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fbbf24" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-none border-2 border-[#166534] shadow-[0_0_36px_rgba(74,222,128,0.25)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Vector Strike shooting game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd} />
        {phase === "ready" && (
          <Overlay theme="vector" accent={accent} title="VECTOR STRIKE"
            sub="The shooting cabinet. Drag anywhere to fly — the ship follows your finger's movement without hiding under it, and your cannons fire while you drag. Or hold ◀ ▶ to steer and FIRE to shoot. Drones, weavers and carriers descend in waves — clear them, dodge their shots, keep your 3 ships alive."
            actionLabel="Insert coin · Launch" onAction={start} />
        )}
        {phase === "over" && (
          <Overlay theme="vector" accent={accent} title="SHIP DESTROYED"
            sub={`You reached wave ${hud.wave} with ${hud.kills} kills. Score ${hud.score}.`}
            actionLabel="Launch again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="vector" label="Move left" onHold={(h) => { keys.current.left = h; }}>
          <ChevronLeft size={26} />
        </HoldButton>
        <HoldButton theme="vector" label="Move right" onHold={(h) => { keys.current.right = h; }}>
          <ChevronRight size={26} />
        </HoldButton>
        <HoldButton theme="vector" label="Hold to fire" wide onHold={(h) => { keys.current.fire = h; }}>
          <span className="inline-flex items-center gap-2 font-lcd text-2xl font-bold tracking-widest">
            <Crosshair size={21} /> FIRE
          </span>
        </HoldButton>
      </div>
      <p className="game-hint text-center font-lcd text-lg text-[#3f7a52]">Drag to fly and fire · hold ◀ ▶ and FIRE · keyboard: ← → + Space</p>
    </div>
  );
}
