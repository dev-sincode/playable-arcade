import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay } from "./ui";

const W = 640, H = 360;

type Colour = "red" | "blue" | "yellow";
const COLOUR_HEX: Record<Colour, string> = { red: "#ff3b6b", blue: "#2e9bff", yellow: "#ffc61a" };

interface Rect { x: number; y: number; w: number; h: number }
interface Door extends Rect { colour: Colour; open: boolean }
interface Blob { x: number; y: number; colour: Colour; stolen: boolean }
interface Sentry { x: number; y1: number; y2: number; speed: number; t: number }
interface Level {
  walls: Rect[]; doors: Door[]; blobs: Blob[]; sentries: Sentry[];
  start: { x: number; y: number }; exit: { x: number; y: number };
}

/* Each room: steal a colour, its door opens — but every theft drains the
   world's colour, so later doors are harder and harder to tell apart. */
function makeLevels(): Level[] {
  return [
    {
      walls: [{ x: 302, y: 0, w: 18, h: 238 }, { x: 302, y: 318, w: 18, h: 42 }],
      doors: [{ x: 302, y: 238, w: 18, h: 80, colour: "red", open: false }],
      blobs: [{ x: 120, y: 92, colour: "red", stolen: false }],
      sentries: [{ x: 462, y1: 70, y2: 290, speed: 0.55, t: 0 }],
      start: { x: 64, y: 300 }, exit: { x: 584, y: 296 },
    },
    {
      walls: [
        { x: 204, y: 0, w: 18, h: 120 }, { x: 204, y: 200, w: 18, h: 160 },
        { x: 424, y: 0, w: 18, h: 238 }, { x: 424, y: 318, w: 18, h: 42 },
      ],
      doors: [
        { x: 204, y: 120, w: 18, h: 80, colour: "blue", open: false },
        { x: 424, y: 238, w: 18, h: 80, colour: "yellow", open: false },
      ],
      blobs: [
        { x: 96, y: 300, colour: "blue", stolen: false },
        { x: 316, y: 84, colour: "yellow", stolen: false },
      ],
      sentries: [
        { x: 316, y1: 150, y2: 310, speed: 0.7, t: 0.4 },
        { x: 532, y1: 60, y2: 200, speed: 0.8, t: 0 },
      ],
      start: { x: 56, y: 70 }, exit: { x: 584, y: 296 },
    },
    {
      walls: [
        { x: 172, y: 0, w: 18, h: 238 }, { x: 172, y: 318, w: 18, h: 42 },
        { x: 332, y: 0, w: 18, h: 120 }, { x: 332, y: 200, w: 18, h: 160 },
        { x: 492, y: 0, w: 18, h: 238 }, { x: 492, y: 318, w: 18, h: 42 },
      ],
      doors: [
        { x: 172, y: 238, w: 18, h: 80, colour: "red", open: false },
        { x: 332, y: 120, w: 18, h: 80, colour: "blue", open: false },
        { x: 492, y: 238, w: 18, h: 80, colour: "yellow", open: false },
      ],
      blobs: [
        { x: 84, y: 84, colour: "red", stolen: false },
        { x: 260, y: 300, colour: "blue", stolen: false },
        { x: 414, y: 84, colour: "yellow", stolen: false },
      ],
      sentries: [
        { x: 260, y1: 60, y2: 200, speed: 0.95, t: 0 },
        { x: 414, y1: 170, y2: 310, speed: 1.05, t: 0.5 },
        { x: 566, y1: 50, y2: 190, speed: 1.1, t: 0.2 },
      ],
      start: { x: 52, y: 300 }, exit: { x: 586, y: 296 },
    },
  ];
}

/** Mix a hex colour toward grey by f (0 = vivid, 1 = fully grey). */
function greyed(hex: string, f: number): string {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const grey = Math.round(0.35 * r + 0.45 * g + 0.2 * b);
  const mix = (c: number) => Math.round(c + (grey - c) * Math.min(1, f));
  return `rgb(${mix(r)},${mix(g)},${mix(b)})`;
}

export function ColourThief({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "won">("ready");
  const [hud, setHud] = useState({ level: 1, carry: "—", grey: 0, score: 0 });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false, up: false, down: false });
  const pointer = useRef<{ x: number; y: number } | null>(null);
  // Touch drag is relative: finger start + thief start are recorded on
  // pointerdown and the target is start + finger delta, so the finger never
  // has to sit on (and hide) the thief. Mouse keeps absolute click-to-move.
  const drag = useRef<{
    id: number; relative: boolean;
    fingerX: number; fingerY: number; targetX: number; targetY: number;
  } | null>(null);
  const st = useRef({
    level: 0, levels: makeLevels(), x: 64, y: 300, carry: null as Colour | null,
    stolen: 0, caught: 0, time: 0, invuln: 0, face: 1,
  });

  const scoreOf = useCallback(() => {
    const s = st.current;
    return Math.max(0, s.level * 600 + s.stolen * 120 - s.caught * 100 - Math.floor(s.time) * 2);
  }, []);

  const start = useCallback(() => {
    const s = st.current;
    s.levels = makeLevels();
    s.level = 0; s.carry = null; s.stolen = 0; s.caught = 0; s.time = 0; s.invuln = 0;
    const lv = s.levels[0]!;
    s.x = lv.start.x; s.y = lv.start.y;
    reported.current = false;
    setHud({ level: 1, carry: "—", grey: 0, score: 0 });
    setPhase("playing");
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const draw = () => {
      const s = st.current;
      const lv = s.levels[s.level] ?? s.levels[0]!;
      const greyF = Math.min(0.85, s.stolen * 0.14);
      // pop-art room that drains toward grey as you steal
      ctx.fillStyle = greyed("#fff3b0", greyF); ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = greyed("#ffd166", greyF * 0.9);
      for (let x = 14; x < W; x += 34) {
        for (let y = 14; y < H; y += 34) {
          ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
        }
      }
      // colourful posters that fade
      const posters: [number, number, string][] = [
        [36, 26, "#3ec6e0"], [140, 250, "#7be495"], [368, 30, "#ff8fab"], [540, 150, "#b388ff"],
      ];
      for (const [px, py, c] of posters) {
        ctx.fillStyle = greyed(c, greyF);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
        roundRect(ctx, px, py, 56, 42, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.75)";
        ctx.beginPath(); ctx.arc(px + 28, py + 21, 11, 0, Math.PI * 2); ctx.fill();
      }
      // walls
      for (const wrect of lv.walls) {
        ctx.fillStyle = greyed("#4361ee", greyF);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
        ctx.fillRect(wrect.x, wrect.y, wrect.w, wrect.h);
        ctx.strokeRect(wrect.x, wrect.y, wrect.w, wrect.h);
      }
      // doors
      for (const d of lv.doors) {
        if (d.open) {
          ctx.fillStyle = "rgba(17,17,17,0.14)";
          ctx.fillRect(d.x, d.y, d.w, d.h);
          continue;
        }
        ctx.fillStyle = greyed(COLOUR_HEX[d.colour], greyF * 0.72);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
        ctx.fillRect(d.x - 3, d.y, d.w + 6, d.h);
        ctx.strokeRect(d.x - 3, d.y, d.w + 6, d.h);
        ctx.fillStyle = "#111";
        ctx.beginPath(); ctx.arc(d.x + d.w / 2, d.y + d.h / 2 - 6, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(d.x + d.w / 2 - 2.5, d.y + d.h / 2 - 4, 5, 13);
        if (s.carry === d.colour) {
          ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.setLineDash([5, 5]);
          ctx.strokeRect(d.x - 8, d.y - 5, d.w + 16, d.h + 10);
          ctx.setLineDash([]);
        }
      }
      // colour blobs to steal
      for (const b of lv.blobs) {
        ctx.fillStyle = b.stolen ? "#9a9a9a" : greyed(COLOUR_HEX[b.colour], greyF * 0.5);
        ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i <= 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          const r = 19 + Math.sin(a * 3 + b.x) * 5;
          const px = b.x + Math.cos(a) * r, py = b.y + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.85)";
        ctx.beginPath(); ctx.arc(b.x - 6, b.y - 7, 5, 0, Math.PI * 2); ctx.fill();
        if (!b.stolen) {
          ctx.fillStyle = "#111"; ctx.font = "700 11px 'Chakra Petch', sans-serif"; ctx.textAlign = "center";
          ctx.fillText("STEAL", b.x, b.y + 38);
        }
      }
      // exit
      ctx.fillStyle = greyed("#2fbf71", greyF * 0.6);
      ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
      roundRect(ctx, lv.exit.x - 24, lv.exit.y - 44, 48, 66, 6); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "16px 'Bangers', sans-serif"; ctx.textAlign = "center";
      ctx.fillText("EXIT", lv.exit.x, lv.exit.y - 52);
      ctx.fillStyle = "#111";
      ctx.beginPath(); ctx.arc(lv.exit.x + 14, lv.exit.y - 8, 4, 0, Math.PI * 2); ctx.fill();
      // sentries — grey wardens
      for (const sen of lv.sentries) {
        const sy = sen.y1 + (sen.y2 - sen.y1) * (0.5 - 0.5 * Math.cos(sen.t * Math.PI * 2));
        ctx.strokeStyle = "rgba(17,17,17,0.25)"; ctx.lineWidth = 2; ctx.setLineDash([4, 6]);
        ctx.beginPath(); ctx.moveTo(sen.x, sen.y1); ctx.lineTo(sen.x, sen.y2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#6b7280"; ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
        roundRect(ctx, sen.x - 15, sy - 18, 30, 36, 8); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ff3b3b";
        ctx.beginPath(); ctx.arc(sen.x - 6, sy - 6, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(sen.x + 6, sy - 6, 3.6, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#111"; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(sen.x - 7, sy + 8); ctx.lineTo(sen.x + 7, sy + 8); ctx.stroke();
      }
      // thief
      const blink = s.invuln > 0 && Math.floor(performance.now() / 120) % 2 === 0;
      ctx.globalAlpha = blink ? 0.35 : 1;
      ctx.fillStyle = s.carry ? COLOUR_HEX[s.carry] : "#222";
      ctx.strokeStyle = "#111"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(s.x, s.y, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // mask band
      ctx.fillStyle = "#111";
      ctx.fillRect(s.x - 15, s.y - 7, 30, 9);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(s.x + 5 * s.face, s.y - 2.5, 3, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(s.x - 4 * s.face, s.y - 2.5, 3, 0, Math.PI * 2); ctx.fill();
      // loot sack
      ctx.fillStyle = "#f4e3c1";
      ctx.beginPath(); ctx.arc(s.x - 15 * s.face, s.y + 9, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
    };

    const collides = (x: number, y: number, lv: Level): boolean => {
      const r = 14;
      if (x < r + 4 || x > W - r - 4 || y < r + 4 || y > H - r - 4) return true;
      const solids: Rect[] = [...lv.walls, ...lv.doors.filter((d) => !d.open)];
      return solids.some((wrect) =>
        x + r > wrect.x && x - r < wrect.x + wrect.w && y + r > wrect.y && y - r < wrect.y + wrect.h);
    };

    const step = (dt: number) => {
      const s = st.current;
      const lv = s.levels[s.level] ?? s.levels[0]!;
      s.time += dt;
      s.invuln = Math.max(0, s.invuln - dt);
      let dx = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
      let dy = (keys.current.down ? 1 : 0) - (keys.current.up ? 1 : 0);
      if (pointer.current) {
        const px = pointer.current.x - s.x, py = pointer.current.y - s.y;
        const dist = Math.hypot(px, py);
        if (dist > 8) { dx = px / dist; dy = py / dist; } else { dx = 0; dy = 0; }
      }
      const len = Math.hypot(dx, dy) || 1;
      const speed = 218;
      if (dx !== 0) s.face = dx > 0 ? 1 : -1;
      const nx = s.x + (dx / len) * speed * dt;
      const ny = s.y + (dy / len) * speed * dt;
      if (!collides(nx, s.y, lv)) s.x = nx;
      if (!collides(s.x, ny, lv)) s.y = ny;

      for (const b of lv.blobs) {
        if (!b.stolen && Math.hypot(s.x - b.x, s.y - b.y) < 34) {
          b.stolen = true; s.carry = b.colour; s.stolen += 1; sfx.steal();
        }
      }
      for (const d of lv.doors) {
        if (!d.open && s.carry === d.colour &&
          Math.abs(s.x - (d.x + d.w / 2)) < 44 && s.y > d.y - 26 && s.y < d.y + d.h + 26) {
          d.open = true; sfx.door();
        }
      }
      for (const sen of lv.sentries) {
        sen.t = (sen.t + dt * sen.speed * 0.22) % 1;
        const sy = sen.y1 + (sen.y2 - sen.y1) * (0.5 - 0.5 * Math.cos(sen.t * Math.PI * 2));
        if (s.invuln <= 0 && Math.hypot(s.x - sen.x, s.y - sy) < 30) {
          s.caught += 1; s.invuln = 1.6; sfx.thud();
          s.x = lv.start.x; s.y = lv.start.y;
        }
      }
      if (Math.hypot(s.x - lv.exit.x, s.y - lv.exit.y) < 34) {
        if (s.level >= s.levels.length - 1) {
          const final = scoreOf() + 600;
          setHud({ level: s.levels.length, carry: s.carry ?? "—", grey: Math.round(Math.min(85, s.stolen * 14)), score: final });
          setPhase("won"); sfx.win();
          if (!reported.current) {
            reported.current = true;
            onScore(final, `${s.stolen} colours stolen · caught ${s.caught}× · ${Math.floor(s.time)}s`);
          }
          return;
        }
        sfx.door();
        s.level += 1;
        const next = s.levels[s.level] ?? lv;
        s.x = next.start.x; s.y = next.start.y; s.carry = null; s.invuln = 1;
      }
      setHud({
        level: s.level + 1,
        carry: s.carry ?? "—",
        grey: Math.round(Math.min(85, s.stolen * 14)),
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
  }, [accent, onScore, scoreOf]);

  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = v; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = v; e.preventDefault(); }
      if (e.key === "ArrowUp" || e.key === "w") { keys.current.up = v; e.preventDefault(); }
      if (e.key === "ArrowDown" || e.key === "s") { keys.current.down = v; e.preventDefault(); }
    };
    const down = (e: KeyboardEvent) => set(e, true);
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, []);

  const toGame = (e: React.PointerEvent): { x: number; y: number } | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const pos = toGame(e);
    if (!pos || drag.current) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    const relative = e.pointerType === "touch";
    // Relative: anchor the target on the thief, so touching down anywhere
    // doesn't move him — only the drag delta does.
    const target = relative ? { x: st.current.x, y: st.current.y } : pos;
    drag.current = {
      id: e.pointerId, relative,
      fingerX: pos.x, fingerY: pos.y, targetX: target.x, targetY: target.y,
    };
    pointer.current = target;
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const pos = toGame(e);
    if (!pos) return;
    pointer.current = d.relative
      ? {
          x: Math.max(0, Math.min(W, d.targetX + (pos.x - d.fingerX))),
          y: Math.max(0, Math.min(H, d.targetY + (pos.y - d.fingerY))),
        }
      : pos;
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    pointer.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="comic" items={[
        { label: "ROOM", value: `${hud.level} / 3`, color: "#ff3b6b" },
        { label: "CARRYING", value: hud.carry.toUpperCase(), color: hud.carry !== "—" ? COLOUR_HEX[hud.carry as Colour] : "#999" },
        { label: "WORLD GREY", value: `${hud.grey}%` },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b8860b" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-lg border-[3px] border-black shadow-[6px_6px_0_#111]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Colour Thief game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd} />
        {phase === "ready" && (
          <Overlay theme="comic" accent={accent} title="COLOUR THIEF!"
            sub="Steal a colour blob and the matching door pops open. But every theft drains colour from the world — by the last room, telling red from blue is the real challenge. Dodge the grey wardens!"
            actionLabel="Insert coin · Steal" onAction={start} />
        )}
        {phase === "won" && (
          <Overlay theme="comic" accent={accent} title="CLEAN GETAWAY!"
            sub={`You escaped all 3 rooms. The world is ${hud.grey}% grey now — hope it was worth it. Score ${hud.score}.`}
            actionLabel="Steal again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="comic" label="Move left" onHold={(h) => { keys.current.left = h; }}><ChevronLeft size={26} /></HoldButton>
        <HoldButton theme="comic" label="Move up" onHold={(h) => { keys.current.up = h; }}><ChevronUp size={26} /></HoldButton>
        <HoldButton theme="comic" label="Move down" onHold={(h) => { keys.current.down = h; }}><ChevronDown size={26} /></HoldButton>
        <HoldButton theme="comic" label="Move right" onHold={(h) => { keys.current.right = h; }}><ChevronRight size={26} /></HoldButton>
      </div>
      <p className="game-hint text-center text-sm text-[#c9c6ee]">Drag anywhere on the board to steer, or hold the pad buttons · WASD / arrow keys on keyboard</p>
    </div>
  );
}
