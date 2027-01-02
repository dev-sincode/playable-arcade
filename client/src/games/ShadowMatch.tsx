import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Lock } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;
const CHAR_X = 268, CHAR_BASE = 306, WALL_X = 408;
const ROUNDS = 8;

/* You don't move the performer — you move the lamp. Its distance stretches
   the shadow, its height slides the shadow up and down the wall. Match the
   amber outline, then lock it in. */

export function ShadowMatch({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ round: 1, match: 0, time: "0", score: 0 });
  const [message, setMessage] = useState("");
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const keys = useRef({ left: false, right: false, up: false, down: false });
  // Touch drag is relative (finger start + lamp start recorded on
  // pointerdown, lamp = start + delta): no jump on touch-down, the finger
  // can start anywhere clear of the lamp/shadow, and the full lamp range
  // stays reachable. A fixed above-finger offset would teleport the lamp
  // on every touch and make low lamp positions awkward. Mouse stays absolute.
  const drag = useRef<{
    id: number; relative: boolean;
    fingerX: number; fingerY: number; lampX: number; lampY: number;
  } | null>(null);
  const st = useRef({
    round: 0, score: 0, hits: 0, timeLeft: 14,
    light: { x: 90, y: 190 },
    target: { scale: 1.1, offset: 0 },
    flash: 0, flashGood: true, lockCooldown: 0,
  });

  const shadowOf = useCallback(() => {
    const s = st.current;
    const dist = Math.max(28, CHAR_X - s.light.x);
    const scale = Math.max(0.42, Math.min(2.25, 128 / dist));
    const offset = Math.max(-96, Math.min(96, (CHAR_BASE - 78 - s.light.y) * 0.62));
    return { scale, offset };
  }, []);

  const matchOf = useCallback(() => {
    const s = st.current;
    const sh = shadowOf();
    const scaleErr = Math.abs(sh.scale - s.target.scale) / 0.85;
    const offErr = Math.abs(sh.offset - s.target.offset) / 78;
    return Math.max(0, Math.round(100 * (1 - (scaleErr * 0.55 + offErr * 0.45))));
  }, [shadowOf]);

  const nextRound = useCallback((round: number) => {
    const s = st.current;
    s.round = round;
    s.timeLeft = Math.max(9, 15 - round);
    s.target = {
      scale: 0.58 + Math.random() * 1.35,
      offset: -72 + Math.random() * 144,
    };
    s.lockCooldown = 0.4;
  }, []);

  const finish = useCallback(() => {
    const s = st.current;
    setPhase("over");
    if (s.hits >= 5) sfx.win(); else sfx.over();
    if (!reported.current && s.score > 0) {
      reported.current = true;
      onScore(s.score, `${s.hits}/${ROUNDS} shadows matched`);
    }
  }, [onScore]);

  const start = useCallback(() => {
    const s = st.current;
    s.score = 0; s.hits = 0;
    s.light = { x: 90, y: 190 };
    reported.current = false;
    setMessage("");
    nextRound(0);
    setPhase("playing");
  }, [nextRound]);

  const lock = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (s.lockCooldown > 0) return;
    const match = matchOf();
    s.flash = 1;
    if (match >= 80) {
      const gained = match * 10 + Math.round(s.timeLeft) * 15;
      s.score += gained; s.hits += 1; s.flashGood = true;
      setMessage(`${match}% match — +${gained}. The audience gasps.`);
      sfx.star();
      if (s.round >= ROUNDS - 1) { finish(); return; }
      nextRound(s.round + 1);
    } else {
      s.flashGood = false;
      s.timeLeft = Math.max(0.5, s.timeLeft - 2);
      s.lockCooldown = 0.7;
      setMessage(`${match}% — not close enough. You need 80%. (−2s)`);
      sfx.thud();
    }
  }, [finish, matchOf, nextRound, start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    /* The performer: a distinctive pose so scale/offset are easy to read. */
    const figure = (cx: number, baseY: number, scale: number, fill: string, strokeOnly = false) => {
      const u = scale;
      ctx.save();
      ctx.translate(cx, baseY);
      ctx.scale(u, u);
      ctx.fillStyle = fill; ctx.strokeStyle = fill;
      ctx.lineCap = "round";
      if (strokeOnly) { ctx.lineWidth = 3.2 / u; ctx.setLineDash([7 / u, 6 / u]); }
      // legs
      ctx.lineWidth = strokeOnly ? 3.2 / u : 11;
      ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-17, 0); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(19, -2); ctx.stroke();
      // torso
      ctx.lineWidth = strokeOnly ? 3.2 / u : 15;
      ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(3, -92); ctx.stroke();
      // arms raised in a V
      ctx.lineWidth = strokeOnly ? 3.2 / u : 9;
      ctx.beginPath(); ctx.moveTo(3, -88); ctx.lineTo(-30, -122); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -88); ctx.lineTo(34, -118); ctx.stroke();
      // head + top hat
      ctx.beginPath(); ctx.arc(5, -106, 13, 0, Math.PI * 2);
      if (strokeOnly) ctx.stroke(); else ctx.fill();
      if (strokeOnly) {
        ctx.strokeRect(-8, -146, 26, 30);
        ctx.beginPath(); ctx.moveTo(-16, -116); ctx.lineTo(26, -116); ctx.stroke();
      } else {
        ctx.fillRect(-8, -146, 26, 30);
        ctx.fillRect(-16, -119, 42, 5);
      }
      ctx.setLineDash([]);
      ctx.restore();
    };

    const draw = () => {
      const s = st.current;
      const sh = shadowOf();
      const match = matchOf();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.setLineDash([]);
      // dark stage
      const bg = ctx.createLinearGradient(0, 0, W, 0);
      bg.addColorStop(0, "#0a0805"); bg.addColorStop(0.62, "#171106"); bg.addColorStop(0.64, "#241a0c"); bg.addColorStop(1, "#2e2110");
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // wall panel
      ctx.strokeStyle = "rgba(245,200,107,0.35)"; ctx.lineWidth = 2;
      ctx.strokeRect(WALL_X, 26, W - WALL_X - 22, H - 52);
      ctx.fillStyle = "rgba(245,200,107,0.75)";
      ctx.font = "700 12px 'Cinzel', serif"; ctx.textAlign = "center";
      ctx.fillText("— THE WALL —", (WALL_X + W - 22) / 2, 46);
      // floor boards
      ctx.strokeStyle = "rgba(245,200,107,0.16)"; ctx.lineWidth = 2;
      for (let x = 0; x < WALL_X; x += 44) {
        ctx.beginPath(); ctx.moveTo(x, CHAR_BASE + 8); ctx.lineTo(x - 26, H); ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(0, CHAR_BASE + 8); ctx.lineTo(W, CHAR_BASE + 8); ctx.stroke();

      // light cone
      const shadowCx = WALL_X + 104;
      const cone = ctx.createLinearGradient(s.light.x, s.light.y, WALL_X + 160, 0);
      cone.addColorStop(0, "rgba(255,214,120,0.5)");
      cone.addColorStop(1, "rgba(255,214,120,0.05)");
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(s.light.x, s.light.y);
      ctx.lineTo(WALL_X + 190, CHAR_BASE + sh.offset - 190 * sh.scale);
      ctx.lineTo(WALL_X + 190, CHAR_BASE + sh.offset + 30);
      ctx.closePath(); ctx.fill();

      // target outline + shadow on the wall
      figure(shadowCx, CHAR_BASE + s.target.offset, s.target.scale, "#f5c86b", true);
      const shadowColor = match >= 80 ? "rgba(245,200,107,0.95)" : "rgba(8,6,4,0.94)";
      figure(shadowCx, CHAR_BASE + sh.offset, sh.scale, shadowColor);
      if (match >= 80) {
        ctx.strokeStyle = "rgba(245,200,107,0.85)"; ctx.lineWidth = 2; ctx.setLineDash([4, 5]);
        ctx.strokeRect(WALL_X + 8, 54, W - WALL_X - 38, H - 92);
        ctx.setLineDash([]);
      }

      // performer
      figure(CHAR_X, CHAR_BASE, 1, "#0d0a06");
      ctx.strokeStyle = "rgba(245,200,107,0.55)"; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(CHAR_X + 5, CHAR_BASE - 106, 13.5, -0.9, 1.1); ctx.stroke();

      // lamp
      const glow = ctx.createRadialGradient(s.light.x, s.light.y, 2, s.light.x, s.light.y, 54);
      glow.addColorStop(0, "rgba(255,226,150,0.95)");
      glow.addColorStop(0.35, "rgba(255,196,86,0.45)");
      glow.addColorStop(1, "rgba(255,196,86,0)");
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(s.light.x, s.light.y, 54, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#f5c86b"; ctx.strokeStyle = "#8a6a24"; ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.light.x - 4, s.light.y - 16);
      ctx.lineTo(s.light.x + 18, s.light.y - 9);
      ctx.lineTo(s.light.x + 18, s.light.y + 9);
      ctx.lineTo(s.light.x - 4, s.light.y + 16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "#8a6a24"; ctx.lineWidth = 4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(s.light.x - 6, s.light.y + 8); ctx.lineTo(s.light.x - 14, CHAR_BASE + 8); ctx.stroke();
      ctx.fillStyle = "#f5e3b3"; ctx.font = "700 11px 'Cinzel', serif"; ctx.textAlign = "center";
      ctx.fillText("DRAG THE LAMP", s.light.x, Math.min(H - 14, s.light.y + 44));

      if (s.flash > 0) {
        const alpha = Math.min(0.16, Math.max(0, s.flash) * 0.16);
        ctx.fillStyle = s.flashGood
          ? `rgba(245,200,107,${alpha})`
          : `rgba(255,70,70,${alpha})`;
        ctx.fillRect(0, 0, W, H);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.flash = Math.max(0, s.flash - dt * 2.4);
      s.lockCooldown = Math.max(0, s.lockCooldown - dt);
      const speed = 265;
      if (keys.current.left) s.light.x -= speed * dt;
      if (keys.current.right) s.light.x += speed * dt;
      if (keys.current.up) s.light.y -= speed * dt;
      if (keys.current.down) s.light.y += speed * dt;
      s.light.x = Math.max(38, Math.min(238, s.light.x));
      s.light.y = Math.max(52, Math.min(322, s.light.y));
      s.timeLeft -= dt;
      if (s.timeLeft <= 0) {
        s.flash = 1; s.flashGood = false;
        setMessage("Time! That shadow got away.");
        sfx.over();
        if (s.round >= ROUNDS - 1) { finish(); return; }
        nextRound(s.round + 1);
      }
      setHud({
        round: s.round + 1, match: matchOf(),
        time: Math.max(0, s.timeLeft).toFixed(0), score: s.score,
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "playing") step(dt);
      else st.current.flash = Math.max(0, st.current.flash - dt * 2.4);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, finish, matchOf, nextRound, shadowOf]);

  useEffect(() => {
    const set = (e: KeyboardEvent, v: boolean) => {
      if (e.key === "ArrowLeft" || e.key === "a") { keys.current.left = v; e.preventDefault(); }
      if (e.key === "ArrowRight" || e.key === "d") { keys.current.right = v; e.preventDefault(); }
      if (e.key === "ArrowUp" || e.key === "w") { keys.current.up = v; e.preventDefault(); }
      if (e.key === "ArrowDown" || e.key === "s") { keys.current.down = v; e.preventDefault(); }
    };
    const down = (e: KeyboardEvent) => {
      set(e, true);
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) lock(); }
    };
    const up = (e: KeyboardEvent) => set(e, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [lock]);

  const toGame = (e: React.PointerEvent): { x: number; y: number } | null => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H,
    };
  };

  const setLamp = (x: number, y: number) => {
    const s = st.current;
    s.light.x = Math.max(38, Math.min(238, x));
    s.light.y = Math.max(52, Math.min(322, y));
  };

  const onPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    const pos = toGame(e);
    if (!pos || drag.current) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
    const relative = e.pointerType === "touch";
    drag.current = {
      id: e.pointerId, relative,
      fingerX: pos.x, fingerY: pos.y,
      lampX: st.current.light.x, lampY: st.current.light.y,
    };
    // Touch: lamp stays put until the finger actually moves.
    if (!relative) setLamp(pos.x, pos.y);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const pos = toGame(e);
    if (!pos) return;
    if (d.relative) setLamp(d.lampX + (pos.x - d.fingerX), d.lampY + (pos.y - d.fingerY));
    else setLamp(pos.x, pos.y);
  };

  const onPointerEnd = (e: React.PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="noir" items={[
        { label: "ACT", value: `${hud.round} / ${ROUNDS}`, color: "#f5c86b" },
        { label: "MATCH", value: `${hud.match}%`, color: hud.match >= 80 ? "#4ade80" : undefined },
        { label: "TIME", value: `${hud.time}s`, color: Number(hud.time) <= 3 ? "#ff6b6b" : undefined },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#f5c86b" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-none border border-[#f5c86b]/40 shadow-[0_12px_36px_rgba(0,0,0,0.7)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Shadow Match game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd} />
        {phase === "ready" && (
          <Overlay theme="noir" accent={accent} title="SHADOW MATCH"
            sub="You control the lamp, not the performer. Move it to stretch and slide the shadow until it matches the amber outline (80%+), then lock it in. 8 acts."
            actionLabel="Insert coin · Lights" onAction={start} />
        )}
        {phase === "over" && (
          <Overlay theme="noir" accent={accent} title="CURTAIN CALL"
            sub={`${message} Final score ${hud.score}.`}
            actionLabel="Encore" onAction={start} />
        )}
      </div>
      {message && phase === "playing" && (
        <p className="text-center font-cinzel text-sm font-bold tracking-wide text-[#f5c86b]" role="status">{message}</p>
      )}
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="noir" label="Move lamp left" onHold={(h) => { keys.current.left = h; }}><ChevronLeft size={24} /></HoldButton>
        <HoldButton theme="noir" label="Move lamp up" onHold={(h) => { keys.current.up = h; }}><ChevronUp size={24} /></HoldButton>
        <HoldButton theme="noir" label="Move lamp down" onHold={(h) => { keys.current.down = h; }}><ChevronDown size={24} /></HoldButton>
        <HoldButton theme="noir" label="Move lamp right" onHold={(h) => { keys.current.right = h; }}><ChevronRight size={24} /></HoldButton>
        <PadButton theme="noir" label="Lock in the shadow match" wide onPress={lock}>
          <span className="inline-flex items-center gap-2 font-cinzel text-sm font-bold tracking-widest">
            <Lock size={17} /> LOCK {hud.match}%
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center text-sm text-[#8a7a52]">Drag anywhere to move the lamp, hold the arrows to nudge, tap LOCK at 80%+ · arrow keys + Space on keyboard</p>
    </div>
  );
}
