import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Crosshair, RotateCcw } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;

type ZKind = "walker" | "runner" | "brute";
interface Zombie { x: number; y: number; hp: number; maxHp: number; kind: ZKind; speed: number; biteIn: number; wob: number }
interface Bullet { x: number; y: number; vx: number; vy: number; life: number }
interface Splat { x: number; y: number; r: number; seed: number }

/* The zombie cabinet: top-down last-stand. Move, hold fire (you aim at
   the nearest shambler), reload, survive the waves. */
export function DeadEnd({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ wave: 1, left: 0, hp: 100, ammo: "12", score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false, up: false, down: false, fire: false });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // Touch/pen drag is relative: remember where the finger landed and where
  // the survivor was, then target = survivor start + finger delta, so the
  // finger never has to sit on top of the survivor. Mouse stays absolute.
  const drag = useRef<{ id: number; startX: number; startY: number; targetX: number; targetY: number } | null>(null);
  const st = useRef({
    x: W / 2, y: H / 2, face: 0, hp: 100, score: 0, kills: 0, wave: 1,
    zombies: [] as Zombie[], bullets: [] as Bullet[], splats: [] as Splat[],
    toSpawn: 0, spawnIn: 0, betweenIn: 0, fireIn: 0, ammo: 12, reloadIn: 0,
    medkit: null as null | { x: number; y: number }, muzzle: 0, hurtFlash: 0,
  });

  const startWave = useCallback((wave: number) => {
    const s = st.current;
    s.wave = wave;
    s.toSpawn = 6 + wave * 4;
    s.spawnIn = 0.5;
    s.betweenIn = 0;
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.x = W / 2; s.y = H / 2; s.face = 0; s.hp = 100; s.score = 0; s.kills = 0;
    s.zombies = []; s.bullets = []; s.splats = [];
    s.ammo = 12; s.reloadIn = 0; s.fireIn = 0; s.medkit = null; s.hurtFlash = 0;
    reported.current = false;
    startWave(1);
    setHud({ wave: 1, left: s.toSpawn, hp: 100, ammo: "12", score: 0 });
    setPhase("playing");
  }, [startWave]);

  // Early reload, shared by the R key and the RELOAD touch button.
  const reload = useCallback(() => {
    const s = st.current;
    if (s.reloadIn <= 0 && s.ammo < 12) s.reloadIn = 1.15;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawZombie = (z: Zombie) => {
      const s = st.current;
      const ang = Math.atan2(s.y - z.y, s.x - z.x);
      const scale = z.kind === "brute" ? 1.55 : z.kind === "runner" ? 0.88 : 1.05;
      const shamble = Math.sin(performance.now() / (z.kind === "runner" ? 130 : 260) + z.wob) * 0.14;
      ctx.save(); ctx.translate(z.x, z.y); ctx.rotate(ang + shamble); ctx.scale(scale, scale);
      // arms reaching forward
      ctx.strokeStyle = z.kind === "brute" ? "#4a6741" : "#6b8f5a";
      ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(4, -9); ctx.lineTo(24, -13 + Math.sin(performance.now() / 300 + z.wob) * 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(4, 9); ctx.lineTo(24, 13 - Math.sin(performance.now() / 300 + z.wob) * 3); ctx.stroke();
      // tattered body
      ctx.fillStyle = z.kind === "brute" ? "#3d5240" : z.kind === "runner" ? "#7a6a4a" : "#556b4c";
      ctx.beginPath(); ctx.ellipse(0, 0, 15, 12.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(120,20,20,0.65)";
      ctx.beginPath(); ctx.ellipse(-3, 3, 6, 4.4, 0.5, 0, Math.PI * 2); ctx.fill();
      // head
      ctx.fillStyle = "#9db38a";
      ctx.beginPath(); ctx.arc(9, 0, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#1a2413";
      ctx.beginPath(); ctx.arc(13, -3.4, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13, 3.4, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "rgba(160,30,30,0.9)";
      ctx.beginPath(); ctx.arc(15.5, 0, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (z.hp < z.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.55)";
        ctx.fillRect(z.x - 16, z.y - 26 * scale, 32, 4.5);
        ctx.fillStyle = "#a3b86b";
        ctx.fillRect(z.x - 16, z.y - 26 * scale, 32 * Math.max(0, z.hp / z.maxHp), 4.5);
      }
    };

    const draw = () => {
      const s = st.current;
      // cracked asphalt lot
      ctx.fillStyle = "#23281f"; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#2a3024";
      for (let i = 0; i < 26; i++) {
        ctx.beginPath();
        ctx.ellipse((i * 173) % W, (i * 97) % H, 34 + (i % 4) * 16, 18 + (i % 3) * 9, i, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1.6;
      for (let i = 0; i < 9; i++) {
        let cx = (i * 211) % W, cy = (i * 131) % H;
        ctx.beginPath(); ctx.moveTo(cx, cy);
        for (let k = 0; k < 4; k++) { cx += 26 - ((i + k) % 3) * 18; cy += 14 + ((i * k) % 17); ctx.lineTo(cx, cy); }
        ctx.stroke();
      }
      // faded parking lines
      ctx.strokeStyle = "rgba(214,226,196,0.16)"; ctx.lineWidth = 4;
      for (let x = 70; x < W; x += 118) {
        ctx.beginPath(); ctx.moveTo(x, 26); ctx.lineTo(x, 104); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, H - 104); ctx.lineTo(x, H - 26); ctx.stroke();
      }
      // blood splats
      for (const sp of s.splats) {
        ctx.fillStyle = "rgba(110,18,18,0.55)";
        ctx.beginPath(); ctx.ellipse(sp.x, sp.y, sp.r, sp.r * 0.62, sp.seed, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sp.x + sp.r * 0.8, sp.y + 4, sp.r * 0.3, 0, Math.PI * 2); ctx.fill();
      }
      // wrecked car obstacle dressing (visual only, corners)
      for (const [carX, carY, rot] of [[74, 66, 0.4], [W - 84, H - 62, -0.3]] as const) {
        ctx.save(); ctx.translate(carX, carY); ctx.rotate(rot);
        ctx.fillStyle = "#3a4149"; ctx.strokeStyle = "#14181d"; ctx.lineWidth = 2.5;
        roundRect(ctx, -52, -24, 104, 48, 14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#232a31";
        roundRect(ctx, -28, -18, 52, 36, 10); ctx.fill();
        ctx.fillStyle = "rgba(160,30,30,0.5)";
        ctx.beginPath(); ctx.ellipse(30, 8, 15, 8, 0.4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
      // medkit
      if (s.medkit) {
        const bob = Math.sin(performance.now() / 260) * 3;
        ctx.fillStyle = "#f2f2ea"; ctx.strokeStyle = "#8a2a2a"; ctx.lineWidth = 2.5;
        roundRect(ctx, s.medkit.x - 15, s.medkit.y - 12 + bob, 30, 24, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#c22e2e";
        ctx.fillRect(s.medkit.x - 3, s.medkit.y - 8 + bob, 6, 16);
        ctx.fillRect(s.medkit.x - 8, s.medkit.y - 3 + bob, 16, 6);
      }
      // flashlight cone
      const cone = ctx.createRadialGradient(s.x, s.y, 8, s.x, s.y, 230);
      cone.addColorStop(0, "rgba(255,240,190,0.30)");
      cone.addColorStop(1, "rgba(255,240,190,0)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.arc(s.x, s.y, 230, s.face - 0.42, s.face + 0.42);
      ctx.closePath(); ctx.fill();
      // zombies + bullets
      for (const z of s.zombies) drawZombie(z);
      ctx.strokeStyle = "#fde68a"; ctx.lineWidth = 2.6; ctx.lineCap = "round";
      for (const b of s.bullets) {
        ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * 0.022, b.y - b.vy * 0.022); ctx.stroke();
      }
      // survivor
      ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.face);
      ctx.fillStyle = "#8a5a33";
      ctx.beginPath(); ctx.ellipse(-2, 0, 14, 11.5, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#5c3d22";
      roundRect(ctx, -13, -8, 11, 16, 4); ctx.fill(); // backpack
      ctx.fillStyle = "#e8b98a";
      ctx.beginPath(); ctx.arc(5, 0, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#374151";
      ctx.beginPath(); ctx.arc(3, 0, 8.5, Math.PI * 0.55, Math.PI * 1.45); ctx.fill();
      // gun
      ctx.strokeStyle = "#d6c9a8"; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(6, 6); ctx.lineTo(19, 3); ctx.stroke();
      ctx.strokeStyle = "#1f2421"; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.moveTo(14, 2.6); ctx.lineTo(31, 1.4); ctx.stroke();
      if (s.muzzle > 0) {
        ctx.fillStyle = "rgba(253,224,71,0.95)";
        ctx.beginPath();
        ctx.moveTo(32, 1); ctx.lineTo(47, -4); ctx.lineTo(42, 1); ctx.lineTo(47, 7);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      // fence border
      ctx.strokeStyle = "rgba(163,184,107,0.4)"; ctx.lineWidth = 2;
      ctx.strokeRect(9, 9, W - 18, H - 18);
      ctx.strokeStyle = "rgba(163,184,107,0.18)"; ctx.lineWidth = 1;
      for (let x = 9; x < W - 9; x += 18) {
        ctx.beginPath(); ctx.moveTo(x, 9); ctx.lineTo(x + 9, 22); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x, H - 9); ctx.lineTo(x + 9, H - 22); ctx.stroke();
      }
      // fog vignette + hurt flash
      const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, W * 0.72);
      vig.addColorStop(0, "rgba(6,10,6,0)");
      vig.addColorStop(1, "rgba(6,10,6,0.62)");
      ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
      if (s.hurtFlash > 0) {
        ctx.fillStyle = `rgba(190,30,30,${s.hurtFlash * 0.32})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (phaseRef.current === "playing" && s.betweenIn > 0) {
        ctx.fillStyle = "#d6e2c4"; ctx.font = "28px 'Special Elite', monospace"; ctx.textAlign = "center";
        ctx.fillText(`WAVE ${s.wave} CLEARED`, W / 2, H / 2 - 12);
        ctx.font = "18px 'Special Elite', monospace";
        ctx.fillText("they're coming again…", W / 2, H / 2 + 18);
      }
      if (s.reloadIn > 0 && phaseRef.current === "playing") {
        ctx.fillStyle = "#fde68a"; ctx.font = "17px 'Special Elite', monospace"; ctx.textAlign = "center";
        ctx.fillText("RELOADING…", s.x, s.y - 30);
      }
    };

    const spawnZombie = () => {
      const s = st.current;
      const edge = Math.floor(Math.random() * 4);
      const pos = edge === 0 ? { x: Math.random() * W, y: -26 }
        : edge === 1 ? { x: Math.random() * W, y: H + 26 }
          : edge === 2 ? { x: -26, y: Math.random() * H }
            : { x: W + 26, y: Math.random() * H };
      const roll = Math.random();
      const kind: ZKind = s.wave >= 3 && roll > 0.88 ? "brute" : s.wave >= 2 && roll > 0.62 ? "runner" : "walker";
      const base = kind === "brute"
        ? { hp: 11 + s.wave, speed: 34 + s.wave * 1.6 }
        : kind === "runner"
          ? { hp: 2, speed: 96 + s.wave * 4 }
          : { hp: 3 + Math.floor(s.wave / 2), speed: 52 + s.wave * 3.4 };
      s.zombies.push({
        ...pos, hp: base.hp, maxHp: base.hp, kind,
        speed: base.speed * (0.88 + Math.random() * 0.24),
        biteIn: 0, wob: Math.random() * 9,
      });
      if (Math.random() < 0.3) sfx.groan();
    };

    const gameOver = () => {
      const s = st.current;
      setPhase("over");
      sfx.over();
      if (!reported.current && s.score > 0) {
        reported.current = true;
        onScore(s.score, `wave ${s.wave} · ${s.kills} zombies down`);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.muzzle = Math.max(0, s.muzzle - dt);
      s.hurtFlash = Math.max(0, s.hurtFlash - dt * 2.6);
      // movement
      let dx = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      let dy = (keys.current.down ? 1 : 0) - (keys.current.up ? 1 : 0);
      if (pointer.current) {
        const px = pointer.current.x - s.x, py = pointer.current.y - s.y;
        const dist = Math.hypot(px, py);
        if (dist > 14) { dx = px / dist; dy = py / dist; } else { dx = 0; dy = 0; }
      }
      const len = Math.hypot(dx, dy) || 1;
      const speed = keys.current.fire ? 168 : 216;
      s.x = Math.max(26, Math.min(W - 26, s.x + (dx / len) * speed * dt));
      s.y = Math.max(26, Math.min(H - 26, s.y + (dy / len) * speed * dt));
      if (dx !== 0 || dy !== 0) s.face = Math.atan2(dy, dx);

      // waves
      if (s.betweenIn > 0) {
        s.betweenIn -= dt;
        if (s.betweenIn <= 0) startWave(s.wave + 1);
      } else if (s.toSpawn > 0) {
        s.spawnIn -= dt;
        if (s.spawnIn <= 0) {
          spawnZombie();
          s.toSpawn -= 1;
          s.spawnIn = Math.max(0.34, 1.15 - s.wave * 0.09) * (0.65 + Math.random() * 0.7);
        }
      } else if (s.zombies.length === 0) {
        s.score += 200 + s.wave * 50;
        s.betweenIn = 2.4;
        if (!s.medkit && s.hp < 82) {
          s.medkit = { x: 90 + Math.random() * (W - 180), y: 70 + Math.random() * (H - 140) };
        }
        sfx.clear();
      }
      // aiming: nearest zombie wins over movement facing
      let nearest: Zombie | null = null;
      let nearestDist = Infinity;
      for (const z of s.zombies) {
        const d = Math.hypot(z.x - s.x, z.y - s.y);
        if (d < nearestDist) { nearestDist = d; nearest = z; }
      }
      if (keys.current.fire && nearest) {
        s.face = Math.atan2(nearest.y - s.y, nearest.x - s.x);
      }
      // firing / reload
      s.fireIn -= dt;
      if (s.reloadIn > 0) {
        s.reloadIn -= dt;
        if (s.reloadIn <= 0) s.ammo = 12;
      } else if (keys.current.fire && s.fireIn <= 0) {
        if (s.ammo <= 0) {
          s.reloadIn = 1.15;
          sfx.rotate();
        } else {
          s.ammo -= 1;
          s.fireIn = 0.145;
          s.muzzle = 0.05;
          const spread = (Math.random() - 0.5) * 0.055;
          const a = s.face + spread;
          s.bullets.push({
            x: s.x + Math.cos(s.face) * 30, y: s.y + Math.sin(s.face) * 30,
            vx: Math.cos(a) * 640, vy: Math.sin(a) * 640, life: 0.85,
          });
          sfx.shoot();
        }
      }
      for (const b of s.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt; }
      s.bullets = s.bullets.filter((b) => b.life > 0 && b.x > -20 && b.x < W + 20 && b.y > -20 && b.y < H + 20);
      // bullet hits
      const deadBullets = new Set<Bullet>();
      const deadZombies = new Set<Zombie>();
      for (const b of s.bullets) {
        for (const z of s.zombies) {
          if (deadZombies.has(z)) continue;
          const r = z.kind === "brute" ? 26 : 17;
          if (Math.hypot(b.x - z.x, b.y - z.y) < r) {
            deadBullets.add(b);
            z.hp -= 1;
            z.x += b.vx * 0.012; z.y += b.vy * 0.012;
            if (z.hp <= 0) {
              deadZombies.add(z);
              s.kills += 1;
              s.score += z.kind === "brute" ? 250 : z.kind === "runner" ? 120 : 80;
              s.splats.push({ x: z.x, y: z.y, r: 15 + Math.random() * 14, seed: Math.random() * 3 });
              if (s.splats.length > 42) s.splats.shift();
              if (!s.medkit && Math.random() < 0.055) s.medkit = { x: z.x, y: z.y };
              sfx.thud();
            }
            break;
          }
        }
      }
      s.bullets = s.bullets.filter((b) => !deadBullets.has(b));
      s.zombies = s.zombies.filter((z) => !deadZombies.has(z));
      // zombie movement + bites (with separation so they don't stack)
      for (const z of s.zombies) {
        const dxz = s.x - z.x, dyz = s.y - z.y;
        const dist = Math.hypot(dxz, dyz) || 1;
        let mx = (dxz / dist) * z.speed, my = (dyz / dist) * z.speed;
        for (const other of s.zombies) {
          if (other === z) continue;
          const ox = z.x - other.x, oy = z.y - other.y;
          const od = Math.hypot(ox, oy);
          if (od > 0.1 && od < 34) { mx += (ox / od) * 42; my += (oy / od) * 42; }
        }
        z.x += mx * dt; z.y += my * dt;
        z.biteIn = Math.max(0, z.biteIn - dt);
        if (dist < (z.kind === "brute" ? 40 : 30) && z.biteIn <= 0) {
          z.biteIn = 0.85;
          s.hp -= z.kind === "brute" ? 20 : 11;
          s.hurtFlash = 1;
          z.x -= (dxz / dist) * 22; z.y -= (dyz / dist) * 22;
          sfx.groan();
          if (s.hp <= 0) { s.hp = 0; gameOver(); return; }
        }
      }
      if (s.medkit && Math.hypot(s.x - s.medkit.x, s.y - s.medkit.y) < 30) {
        s.hp = Math.min(100, s.hp + 34);
        s.medkit = null;
        sfx.star();
      }
      setHud({
        wave: s.wave, left: s.toSpawn + s.zombies.length,
        hp: Math.ceil(s.hp), ammo: s.reloadIn > 0 ? "…" : `${s.ammo}`,
        score: s.score,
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
  }, [accent, onScore, startWave]);

  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = v; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = v; e.preventDefault(); }
      if (e.key === "ArrowUp" || e.key === "w") { keys.current.up = v; e.preventDefault(); }
      if (e.key === "ArrowDown" || e.key === "s") { keys.current.down = v; e.preventDefault(); }
      if (e.key === " ") {
        e.preventDefault();
        keys.current.fire = v;
        if (v && !e.repeat && phaseRef.current !== "playing") start();
      }
      if ((e.key === "r" || e.key === "R") && v) reload();
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [start, reload]);

  const toGame = (e: React.PointerEvent): { x: number; y: number } | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const onDragStart = (e: React.PointerEvent) => {
    e.preventDefault();
    if (drag.current) return; // one steering finger; FIRE/RELOAD are separate pads
    const p = toGame(e); if (!p) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    if (e.pointerType === "mouse") {
      drag.current = { id: e.pointerId, startX: p.x, startY: p.y, targetX: p.x, targetY: p.y };
      pointer.current = p;
    } else {
      drag.current = {
        id: e.pointerId, startX: p.x, startY: p.y,
        targetX: st.current.x, targetY: st.current.y,
      };
      pointer.current = { x: st.current.x, y: st.current.y };
    }
  };

  const onDragMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = toGame(e); if (!p) return;
    pointer.current = e.pointerType === "mouse"
      ? p
      : { x: d.targetX + (p.x - d.startX), y: d.targetY + (p.y - d.startY) };
  };

  const onDragEnd = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    pointer.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="horror" items={[
        { label: "WAVE", value: hud.wave, color: "#a3b86b" },
        { label: "HORDE", value: hud.left },
        { label: "HEALTH", value: hud.hp, color: hud.hp <= 30 ? "#ef4444" : undefined },
        { label: "AMMO", value: hud.ammo },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#d6c9a8" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-sm border border-[#33402a] shadow-[0_12px_36px_rgba(0,0,0,0.65)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Dead End zombie game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd} />
        {phase === "ready" && (
          <Overlay theme="horror" accent={accent} title="DEAD END"
            sub="The zombie cabinet. You're the last one standing in the lot. Drag anywhere to move (your finger stays clear of the survivor), hold FIRE and you'll aim at the nearest shambler, tap RELOAD to reload early. Walkers, runners and brutes come in waves — grab medkits, watch your ammo, don't let them bite."
            actionLabel="Insert coin · Survive" onAction={start} />
        )}
        {phase === "over" && (
          <Overlay theme="horror" accent={accent} title="THEY GOT YOU"
            sub={`You held out to wave ${hud.wave}. Score ${hud.score}. The lot is theirs now.`}
            actionLabel="Survive again" onAction={start} />
        )}
      </div>
      {/* 360px: directions on row one, RELOAD + a 3-column FIRE on row two.
          Wider screens collapse back to a single row. */}
      <div className="game-pads mx-auto grid w-full max-w-[640px] grid-cols-4 gap-2 sm:flex">
        <HoldButton theme="horror" label="Move left" onHold={(h) => { keys.current.left = h; }}>
          <ChevronLeft size={24} />
        </HoldButton>
        <HoldButton theme="horror" label="Move up" onHold={(h) => { keys.current.up = h; }}>
          <ChevronUp size={24} />
        </HoldButton>
        <HoldButton theme="horror" label="Move down" onHold={(h) => { keys.current.down = h; }}>
          <ChevronDown size={24} />
        </HoldButton>
        <HoldButton theme="horror" label="Move right" onHold={(h) => { keys.current.right = h; }}>
          <ChevronRight size={24} />
        </HoldButton>
        <PadButton theme="horror" label="Reload early" onPress={reload}>
          <span className="inline-flex flex-col items-center gap-0.5 font-type text-xs tracking-wider sm:flex-row sm:gap-1.5 sm:text-sm">
            <RotateCcw size={17} /> RELOAD
          </span>
        </PadButton>
        <div className="col-span-3 flex sm:flex-[1.6]">
          <HoldButton theme="horror" label="Hold to fire at the nearest zombie" wide
            onHold={(h) => { keys.current.fire = h; }}>
            <span className="inline-flex items-center gap-2 font-type text-base tracking-widest">
              <Crosshair size={19} /> FIRE
            </span>
          </HoldButton>
        </div>
      </div>
      <p className="game-hint text-center font-type text-sm text-[#6b7d5c]">Drag to move · hold FIRE · tap RELOAD to reload early · keyboard: WASD, Space, R</p>
    </div>
  );
}
