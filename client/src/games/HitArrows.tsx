import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Crosshair } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { HoldButton, Hud, Overlay } from "./ui";

const W = 640, H = 360, GROUND = 318;
const BOW = { x: 92, y: 238 };
const LEVELS = 6, ARROWS_PER_LEVEL = 3;

type Difficulty = "easy" | "normal" | "hard";
const DIFF: Record<Difficulty, { label: string; radius: number; wind: number; moveFrom: number; moveAmp: number; blurb: string }> = {
  easy: { label: "EASY", radius: 62, wind: 0, moveFrom: 99, moveAmp: 0, blurb: "Big target, no wind" },
  normal: { label: "NORMAL", radius: 52, wind: 20, moveFrom: 3, moveAmp: 26, blurb: "Wind picks up, target sways from level 3" },
  hard: { label: "HARD", radius: 43, wind: 42, moveFrom: 1, moveAmp: 38, blurb: "Small target, strong wind, always swaying" },
};

/* Hit the Arrows: aim, draw, loose. Six levels of growing distance,
   three difficulties, wind and a swaying target to contend with. */
export function HitArrows({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "aiming" | "flying" | "done">("ready");
  const [difficulty, setDifficulty] = useState<Difficulty>("normal");
  const [hud, setHud] = useState({ level: 1, arrow: 1, wind: "calm", score: 0 });
  const [message, setMessage] = useState("");
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const diffRef = useRef(difficulty); diffRef.current = difficulty;
  const reported = useRef(false);
  const charging = useRef(false);
  const keys = useRef({ up: false, down: false });
  const aimDrag = useRef<number | null>(null); // pointerId of the aiming finger
  const st = useRef({
    level: 0, arrow: 0, score: 0, bullseyes: 0,
    angle: 20, power: 0, wind: 0, t: 0,
    targetY: 190, flight: null as null | { x: number; y: number; vx: number; vy: number },
    stuck: [] as { x: number; y: number; angle: number }[],
    pause: 0, lastPoints: -1,
  });

  const targetX = useCallback(() => 452 + st.current.level * 17, []);
  const targetCenterY = useCallback(() => {
    const s = st.current;
    const d = DIFF[diffRef.current];
    const sway = s.level + 1 >= d.moveFrom ? Math.sin(s.t * 1.35) * d.moveAmp : 0;
    return s.targetY + sway;
  }, []);

  const setupShot = useCallback(() => {
    const s = st.current;
    const d = DIFF[diffRef.current];
    s.wind = d.wind === 0 ? 0 : Math.round((Math.random() * 2 - 1) * d.wind);
    s.power = 0;
    s.flight = null;
    s.lastPoints = -1;
    setHud({
      level: s.level + 1, arrow: s.arrow + 1,
      wind: s.wind === 0 ? "calm" : s.wind > 0 ? `→ ${s.wind}` : `← ${-s.wind}`,
      score: s.score,
    });
  }, []);

  const setupLevel = useCallback((level: number) => {
    const s = st.current;
    s.level = level; s.arrow = 0;
    s.targetY = 168 + ((level * 47) % 84);
    s.stuck = [];
    setupShot();
  }, [setupShot]);

  const start = useCallback(() => {
    const s = st.current;
    s.score = 0; s.bullseyes = 0; s.angle = 20; s.t = 0; s.pause = 0;
    reported.current = false;
    setMessage("");
    setupLevel(0);
    setPhase("aiming");
  }, [setupLevel]);

  const pickDifficulty = useCallback((d: Difficulty) => {
    setDifficulty(d);
    diffRef.current = d;
    setPhase("ready");
    setMessage("");
    const s = st.current;
    s.score = 0; s.level = 0; s.arrow = 0; s.stuck = []; s.flight = null; s.power = 0;
    s.targetY = 168;
    setHud({ level: 1, arrow: 1, wind: "calm", score: 0 });
  }, []);

  const loose = useCallback(() => {
    const s = st.current;
    if (phaseRef.current !== "aiming" || s.pause > 0) return;
    const speed = 330 + (s.power / 100) * 560;
    const rad = (s.angle * Math.PI) / 180;
    s.flight = {
      x: BOW.x + 14, y: BOW.y - 6,
      vx: Math.cos(rad) * speed, vy: -Math.sin(rad) * speed,
    };
    s.power = 0;
    setPhase("flying");
    sfx.bow();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const drawArrow = (x: number, y: number, angle: number) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle);
      ctx.strokeStyle = "#7a4a21"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = "#c0c8d0";
      ctx.beginPath(); ctx.moveTo(8, -4); ctx.lineTo(19, 0); ctx.lineTo(8, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = "#c0392b";
      ctx.beginPath(); ctx.moveTo(-26, 0); ctx.lineTo(-35, -7); ctx.lineTo(-31, 0); ctx.lineTo(-35, 7); ctx.closePath(); ctx.fill();
      ctx.restore();
    };

    const draw = () => {
      const s = st.current;
      const d = DIFF[diffRef.current];
      const tx = targetX(), ty = targetCenterY();
      // range backdrop
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, "#f7e3b8"); sky.addColorStop(0.6, "#f3d9a8"); sky.addColorStop(1, "#e9c98f");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "#e8a13a";
      ctx.beginPath(); ctx.arc(566, 54, 28, 0, Math.PI * 2); ctx.fill();
      // hills + trees
      ctx.fillStyle = "#b7c48a";
      ctx.beginPath(); ctx.ellipse(150, GROUND + 26, 260, 74, 0, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#93ad66";
      ctx.beginPath(); ctx.ellipse(520, GROUND + 30, 280, 84, 0, Math.PI, Math.PI * 2); ctx.fill();
      for (const [treeX, treeS] of [[196, 1], [300, 0.75], [392, 0.9]] as const) {
        ctx.fillStyle = "#6b4a2a";
        ctx.fillRect(treeX - 4 * treeS, GROUND - 44 * treeS, 8 * treeS, 44 * treeS);
        ctx.fillStyle = "#5d7d3c";
        ctx.beginPath(); ctx.arc(treeX, GROUND - 66 * treeS, 30 * treeS, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(treeX - 20 * treeS, GROUND - 48 * treeS, 20 * treeS, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(treeX + 20 * treeS, GROUND - 48 * treeS, 20 * treeS, 0, Math.PI * 2); ctx.fill();
      }
      // ground + distance markers
      ctx.fillStyle = "#8a9a58"; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = "#75854a"; ctx.fillRect(0, GROUND, W, 6);
      ctx.fillStyle = "rgba(90,58,26,0.8)"; ctx.font = "700 12px 'Cinzel', serif"; ctx.textAlign = "center";
      for (let i = 0; i <= 4; i++) {
        const mx = BOW.x + 60 + i * 92;
        ctx.fillRect(mx, GROUND + 8, 3, 12);
        ctx.fillText(`${(i + 1) * 10}m`, mx + 2, GROUND + 36);
      }
      // wind flag
      ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 3.4; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(250, GROUND); ctx.lineTo(250, GROUND - 74); ctx.stroke();
      const flagDir = s.wind === 0 ? 0.25 : Math.sign(s.wind);
      const flagLen = 16 + Math.abs(s.wind) * 0.85;
      ctx.fillStyle = "#c0392b";
      ctx.beginPath();
      ctx.moveTo(250, GROUND - 74);
      ctx.quadraticCurveTo(250 + flagDir * flagLen * 0.6, GROUND - 79 + Math.sin(performance.now() / 160) * 3,
        250 + flagDir * flagLen, GROUND - 70 + Math.sin(performance.now() / 160 + 1) * 4);
      ctx.quadraticCurveTo(250 + flagDir * flagLen * 0.6, GROUND - 64, 250, GROUND - 60);
      ctx.closePath(); ctx.fill();

      // target stand + hay bale
      ctx.strokeStyle = "#6b4a2a"; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(tx - 30, GROUND); ctx.lineTo(tx, ty + d.radius * 0.55); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(tx + 30, GROUND); ctx.lineTo(tx, ty + d.radius * 0.55); ctx.stroke();
      ctx.fillStyle = "#e3c878"; ctx.strokeStyle = "#b8933a"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(tx, ty, d.radius + 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = "rgba(184,147,58,0.6)"; ctx.lineWidth = 1.6;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.3;
        ctx.beginPath();
        ctx.moveTo(tx + Math.cos(a) * (d.radius - 2), ty + Math.sin(a) * (d.radius - 2));
        ctx.lineTo(tx + Math.cos(a) * (d.radius + 8), ty + Math.sin(a) * (d.radius + 8));
        ctx.stroke();
      }
      // scoring rings: white, black, blue, red, gold
      const rings: [number, string][] = [
        [1, "#f8f4e8"], [0.78, "#2b2b2b"], [0.58, "#2e6fb7"], [0.38, "#c0392b"], [0.18, "#f2c230"],
      ];
      for (const [f, color] of rings) {
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(tx, ty, d.radius * f, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(90,58,26,0.45)"; ctx.lineWidth = 1.4; ctx.stroke();
      }
      ctx.fillStyle = "#5a3a1a"; ctx.font = "700 13px 'Cinzel', serif"; ctx.textAlign = "center";
      ctx.fillText(`LEVEL ${s.level + 1}`, tx, ty - d.radius - 20);

      // stuck arrows
      for (const a of s.stuck) drawArrow(a.x, a.y, a.angle);

      // archer
      ctx.strokeStyle = "#5a3a1a"; ctx.lineWidth = 7; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(BOW.x - 16, GROUND); ctx.lineTo(BOW.x - 10, BOW.y + 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(BOW.x + 8, GROUND); ctx.lineTo(BOW.x - 6, BOW.y + 34); ctx.stroke();
      ctx.fillStyle = "#7a4a21";
      roundRect(ctx, BOW.x - 24, BOW.y - 16, 25, 54, 9); ctx.fill();
      ctx.fillStyle = "#3f6212";
      roundRect(ctx, BOW.x - 24, BOW.y + 16, 25, 10, 4); ctx.fill();
      ctx.fillStyle = "#f2c79b";
      ctx.beginPath(); ctx.arc(BOW.x - 11, BOW.y - 28, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#3f6212";
      ctx.beginPath(); ctx.arc(BOW.x - 11, BOW.y - 33, 11.5, Math.PI, 0); ctx.fill();
      ctx.fillRect(BOW.x - 24, BOW.y - 35, 27, 4);
      // bow arm + bow, rotated by aim
      const rad = (s.angle * Math.PI) / 180;
      const handX = BOW.x + 14, handY = BOW.y - 6;
      ctx.strokeStyle = "#f2c79b"; ctx.lineWidth = 6.5;
      ctx.beginPath(); ctx.moveTo(BOW.x - 6, BOW.y - 6); ctx.lineTo(handX, handY); ctx.stroke();
      ctx.save(); ctx.translate(handX, handY); ctx.rotate(-rad);
      ctx.strokeStyle = "#6b3a16"; ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(6, 0, 42, -1.25, 1.25); ctx.stroke();
      const tipX = 6 + Math.cos(1.25) * 42, tipY = Math.sin(1.25) * 42;
      const drawBack = phaseRef.current === "aiming" ? s.power * 0.22 : 0;
      ctx.strokeStyle = "rgba(90,58,26,0.85)"; ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(tipX, -tipY); ctx.lineTo(-6 - drawBack, 0); ctx.lineTo(tipX, tipY);
      ctx.stroke();
      ctx.restore();
      if (phaseRef.current === "aiming") {
        drawArrow(handX + Math.cos(rad) * 16, handY - Math.sin(rad) * 16, -rad);
        // dotted aim guide (short, so wind/drop still matter)
        ctx.fillStyle = "rgba(90,58,26,0.55)";
        const speed = 330 + (s.power / 100) * 560;
        let gx = handX + 14, gy = handY, gvx = Math.cos(rad) * speed, gvy = -Math.sin(rad) * speed;
        for (let i = 0; i < 15; i++) {
          const stepDt = 0.055;
          gvy += 640 * stepDt; gvx += s.wind * 2.6 * stepDt;
          gx += gvx * stepDt; gy += gvy * stepDt;
          if (i % 2 === 0) { ctx.beginPath(); ctx.arc(gx, gy, 2.6, 0, Math.PI * 2); ctx.fill(); }
        }
        // power bar
        ctx.fillStyle = "rgba(90,58,26,0.3)";
        roundRect(ctx, BOW.x - 42, BOW.y - 92, 96, 12, 6); ctx.fill();
        ctx.fillStyle = s.power > 82 ? "#c0392b" : s.power > 50 ? "#e8a13a" : "#7a9a3c";
        if (s.power > 1) { roundRect(ctx, BOW.x - 42, BOW.y - 92, 96 * (s.power / 100), 12, 6); ctx.fill(); }
        ctx.fillStyle = "#5a3a1a"; ctx.font = "700 11px 'Cinzel', serif"; ctx.textAlign = "center";
        ctx.fillText(charging.current ? "DRAWING…" : "HOLD TO DRAW", BOW.x + 6, BOW.y - 100);
      }
      // flying arrow
      if (s.flight) {
        drawArrow(s.flight.x, s.flight.y, Math.atan2(s.flight.vy, s.flight.vx));
      }
      if (s.lastPoints >= 0) {
        ctx.fillStyle = s.lastPoints === 10 ? "#b8860b" : "#5a3a1a";
        ctx.font = "800 30px 'Cinzel', serif"; ctx.textAlign = "center";
        ctx.fillText(s.lastPoints === 0 ? "MISS" : s.lastPoints === 10 ? "BULLSEYE! 10" : `+${s.lastPoints}`, W / 2, 62);
      }
    };

    const resolveShot = (points: number, stickX: number, stickY: number, angle: number) => {
      const s = st.current;
      s.score += points;
      if (points === 10) s.bullseyes += 1;
      s.lastPoints = points;
      s.stuck.push({ x: stickX, y: stickY, angle });
      s.flight = null;
      s.pause = 1.15;
      if (points >= 8) sfx.arrowHit(); else if (points > 0) sfx.brick(); else sfx.thud();
      setMessage(
        points === 10 ? "Bullseye! The crowd roars."
          : points >= 8 ? "Superb shot."
            : points >= 4 ? "On the target."
              : points > 0 ? "Just clipped it."
                : "Wide of the mark.",
      );
      setHud((h) => ({ ...h, score: s.score }));
      setPhase("aiming");
    };

    const step = (dt: number) => {
      const s = st.current;
      const d = DIFF[diffRef.current];
      s.t += dt;
      if (keys.current.up) s.angle = Math.min(56, s.angle + 34 * dt);
      if (keys.current.down) s.angle = Math.max(-4, s.angle - 34 * dt);
      if (phaseRef.current === "aiming") {
        if (s.pause > 0) {
          s.pause -= dt;
          if (s.pause <= 0) {
            s.arrow += 1;
            if (s.arrow >= ARROWS_PER_LEVEL) {
              if (s.level >= LEVELS - 1) {
                const bonus = diffRef.current === "hard" ? 30 : diffRef.current === "normal" ? 15 : 0;
                const final = s.score + bonus;
                setMessage(
                  `Tournament complete on ${DIFF[diffRef.current].label}: ${s.score} points from ` +
                  `${LEVELS * ARROWS_PER_LEVEL} arrows, ${s.bullseyes} bullseyes. Score ${final}.`,
                );
                setHud((h) => ({ ...h, score: final }));
                setPhase("done");
                sfx.win();
                if (!reported.current) {
                  reported.current = true;
                  onScore(final, `${DIFF[diffRef.current].label} · ${s.score} pts · ${s.bullseyes} bullseyes`);
                }
                return;
              }
              setupLevel(s.level + 1);
              setMessage(`Level ${s.level + 1} — the target steps back.`);
            } else {
              setupShot();
            }
          }
        } else if (charging.current) {
          s.power = Math.min(100, s.power + dt * 78);
        }
      }
      if (phaseRef.current === "flying" && s.flight) {
        const f = s.flight;
        const prevX = f.x;
        f.vy += 640 * dt;
        f.vx += s.wind * 2.6 * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        const tx = targetX(), ty = targetCenterY();
        if (prevX < tx && f.x >= tx) {
          const dist = Math.abs(f.y - ty);
          const frac = dist / d.radius;
          const points = frac <= 0.18 ? 10 : frac <= 0.38 ? 8 : frac <= 0.58 ? 6 : frac <= 0.78 ? 4 : frac <= 1 ? 2 : 0;
          resolveShot(points, tx - 6, Math.max(ty - d.radius, Math.min(ty + d.radius, f.y)), Math.atan2(f.vy, f.vx));
          return;
        }
        if (f.y >= GROUND - 2 || f.x > W + 30) {
          resolveShot(0, Math.min(f.x, W - 14), GROUND - 4, 0.5);
          return;
        }
      }
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      if (phaseRef.current === "aiming" || phaseRef.current === "flying") step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore, setupLevel, setupShot, targetCenterY, targetX]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w") { keys.current.up = true; e.preventDefault(); }
      if (e.key === "ArrowDown" || e.key === "s") { keys.current.down = true; e.preventDefault(); }
      if (e.key === " ") {
        e.preventDefault();
        if (phaseRef.current === "aiming") charging.current = true;
        else if (!e.repeat && (phaseRef.current === "ready" || phaseRef.current === "done")) start();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp" || e.key === "w") keys.current.up = false;
      if (e.key === "ArrowDown" || e.key === "s") keys.current.down = false;
      if (e.key === " " && charging.current) { charging.current = false; loose(); }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); };
  }, [loose, start]);

  const aimAt = (e: React.PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    // Aim is the angle from the bow to the pointer, so players naturally
    // point at the target — and a fingertip there covers it. For touch/pen,
    // lift the aim point above the fingertip; the dotted guide shows the
    // true angle and ▲ ▼ fine-tune. Mouse aim is unchanged.
    const lift = e.pointerType === "mouse" ? 0 : 48;
    const py = ((e.clientY - rect.top) / rect.height) * H - lift;
    const angle = (Math.atan2(BOW.y - py, Math.max(30, px - BOW.x)) * 180) / Math.PI;
    st.current.angle = Math.max(-4, Math.min(56, angle));
  };

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="archery" items={[
        { label: "LEVEL", value: `${hud.level} / ${LEVELS}`, color: "#c0392b" },
        { label: "ARROW", value: `${hud.arrow} / ${ARROWS_PER_LEVEL}` },
        { label: "WIND", value: hud.wind },
        { label: "POINTS", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#b8860b" },
      ]} />
      <div className="game-extra mx-auto flex w-full max-w-[640px] gap-2" role="group" aria-label="Difficulty">
        {(Object.keys(DIFF) as Difficulty[]).map((d) => (
          <button key={d} type="button" onClick={() => pickDifficulty(d)} aria-pressed={difficulty === d}
            className={`min-h-[52px] flex-1 touch-manipulation rounded-md border-2 px-2 py-2 text-center transition active:scale-[0.98] ${
              difficulty === d
                ? "border-[#5a3a1a] bg-[#7a4a21] text-[#f3e5c3] shadow-[3px_3px_0_rgba(90,58,26,0.4)]"
                : "border-[#d9bd8a] bg-[#faf0d7] text-[#7a5c38]"
            }`}>
            <span className="block font-cinzel text-sm font-bold tracking-widest">{DIFF[d].label}</span>
            <span className="block text-[11px] leading-tight opacity-85">{DIFF[d].blurb}</span>
          </button>
        ))}
      </div>
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-md border-2 border-[#d9bd8a] shadow-[0_12px_32px_rgba(90,58,26,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Hit the Arrows game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => {
            e.preventDefault();
            if (phaseRef.current !== "aiming" || aimDrag.current !== null) return;
            aimDrag.current = e.pointerId;
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* mouse */ }
            aimAt(e);
          }}
          onPointerMove={(e) => {
            if (aimDrag.current === e.pointerId && e.buttons > 0 && phaseRef.current === "aiming") aimAt(e);
          }}
          onPointerUp={(e) => { if (aimDrag.current === e.pointerId) aimDrag.current = null; }}
          onPointerCancel={(e) => { if (aimDrag.current === e.pointerId) aimDrag.current = null; }} />
        {phase === "ready" && (
          <Overlay theme="archery" accent={accent} title="HIT THE ARROWS"
            sub={`Six levels, three arrows each, the target stepping back every level. Drag on the range to aim (aim sits just above your fingertip; ▲ ▼ fine-tune), then hold DRAW and release to loose. Playing on ${DIFF[difficulty].label}: ${DIFF[difficulty].blurb.toLowerCase()}.`}
            actionLabel="Insert coin · Shoot" onAction={start} />
        )}
        {phase === "done" && (
          <Overlay theme="archery" accent={accent} title="TOURNAMENT OVER" sub={message}
            actionLabel="Shoot again" onAction={start} />
        )}
      </div>
      {message && phase !== "done" && (
        <p className="text-center font-cinzel text-sm font-bold tracking-wide text-[#7a4a21]" role="status">{message}</p>
      )}
      <div className="game-pads mx-auto flex w-full max-w-[640px] gap-2">
        <HoldButton theme="archery" label="Aim up" onHold={(h) => { keys.current.up = h; }}>
          <ChevronUp size={26} />
        </HoldButton>
        <HoldButton theme="archery" label="Aim down" onHold={(h) => { keys.current.down = h; }}>
          <ChevronDown size={26} />
        </HoldButton>
        <HoldButton theme="archery" label="Hold to draw the bow, release to shoot" wide
          onHold={(h) => {
            if (h) { if (phaseRef.current === "aiming") charging.current = true; }
            else if (charging.current) { charging.current = false; loose(); }
          }}>
          <span className="inline-flex items-center gap-1.5 font-cinzel text-sm font-bold tracking-wider">
            <Crosshair size={18} /> DRAW · LOOSE
          </span>
        </HoldButton>
      </div>
      <p className="game-hint text-center text-sm text-[#a98a58]">Drag to aim · ▲ ▼ fine-tune · hold DRAW, release to loose · keyboard: ↑ ↓ + Space · gold ring = 10</p>
    </div>
  );
}
