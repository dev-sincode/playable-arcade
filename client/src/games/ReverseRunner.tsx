import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Rewind } from "lucide-react";
import { roundRect, sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360, GROUND = 300;
const TRACK = 2280, SPEED = 276;

interface Obstacle { x: number; kind: "spike" | "barrier" }
const OBSTACLES: Obstacle[] = [
  { x: 420, kind: "spike" }, { x: 720, kind: "barrier" }, { x: 1020, kind: "spike" },
  { x: 1330, kind: "barrier" }, { x: 1620, kind: "spike" }, { x: 1920, kind: "barrier" },
];
interface Sample { t: number; x: number; y: number }

/* Run the track, then run it again backwards — while the ghost of your
   first run replays forwards and becomes the obstacle. */
export function ReverseRunner({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "out" | "rewind" | "back" | "done">("ready");
  const [hud, setHud] = useState({ leg: "—", time: "0.0", hits: 0, score: 0 });
  const [result, setResult] = useState("");
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const st = useRef({
    x: 50, y: GROUND, vy: 0, jumps: 0, t: 0, legT: 0, rewindT: 0,
    samples: [] as Sample[], sampleIn: 0,
    hits: 0, ghostHits: 0, invuln: 0, stumble: 0, ghostTouch: false,
  });

  const start = useCallback(() => {
    const s = st.current;
    s.x = 50; s.y = GROUND; s.vy = 0; s.jumps = 0; s.t = 0; s.legT = 0;
    s.samples = []; s.sampleIn = 0; s.hits = 0; s.ghostHits = 0;
    s.invuln = 0; s.stumble = 0; s.ghostTouch = false;
    reported.current = false;
    setResult("");
    setHud({ leg: "OUT →", time: "0.0", hits: 0, score: 0 });
    setPhase("out");
  }, []);

  const jump = useCallback(() => {
    const ph = phaseRef.current;
    if (ph !== "out" && ph !== "back") { if (ph === "ready" || ph === "done") start(); return; }
    const s = st.current;
    if (s.jumps < 2) {
      s.vy = s.jumps === 0 ? -760 : -620;
      s.jumps += 1;
      sfx.jump();
    }
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();

    const ghostPos = (t: number): { x: number; y: number } | null => {
      const samples = st.current.samples;
      if (samples.length === 0) return null;
      const lastS = samples[samples.length - 1];
      if (!lastS) return null;
      if (t >= lastS.t) return { x: lastS.x, y: lastS.y };
      let lo = 0, hi = samples.length - 1;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if ((samples[mid]?.t ?? 0) < t) lo = mid + 1; else hi = mid;
      }
      const b = samples[lo];
      const a = samples[Math.max(0, lo - 1)];
      if (!a || !b) return b ? { x: b.x, y: b.y } : null;
      const f = Math.min(1, Math.max(0, (t - a.t) / Math.max(0.001, b.t - a.t)));
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    };

    const drawRunner = (sx: number, y: number, dir: 1 | -1, body: string, alpha: number, dist: number) => {
      ctx.globalAlpha = alpha;
      ctx.save(); ctx.translate(sx, y); ctx.scale(dir, 1);
      ctx.fillStyle = body;
      roundRect(ctx, -13, -46, 27, 40, 9); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.beginPath(); ctx.arc(4, -36, 8.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#0d1420";
      ctx.beginPath(); ctx.arc(7.5, -37, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = body; ctx.lineWidth = 6; ctx.lineCap = "round";
      const run = Math.sin(dist / 13) * 9;
      ctx.beginPath(); ctx.moveTo(-4, -7); ctx.lineTo(-4 + run, 3); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(7, -7); ctx.lineTo(7 - run, 3); ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    const draw = () => {
      const s = st.current;
      const ph = phaseRef.current;
      const camX = Math.max(0, Math.min(TRACK - W + 160, s.x - 240));
      // VHS tape backdrop
      ctx.fillStyle = "#101826"; ctx.fillRect(0, 0, W, H);
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "rgba(56,90,140,0.5)"); grad.addColorStop(1, "rgba(10,16,28,0)");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      // distant tape-city
      ctx.fillStyle = "#1b2a42";
      for (let i = 0; i < 12; i++) {
        const bw = 76, bh = 70 + ((i * 53) % 110);
        const x = ((i * bw - (camX * 0.3) % (bw * 12)) + bw * 12) % (bw * 12) - bw;
        ctx.fillRect(x, GROUND - bh, bw - 10, bh);
        ctx.fillStyle = "rgba(253,224,71,0.55)";
        for (let wy = GROUND - bh + 12; wy < GROUND - 14; wy += 20) {
          if ((i * 7 + wy) % 3 !== 0) ctx.fillRect(x + 10 + ((i * 13 + wy) % 34), wy, 7, 9);
        }
        ctx.fillStyle = "#1b2a42";
      }
      // ground track
      ctx.fillStyle = "#0a0f18"; ctx.fillRect(0, GROUND, W, H - GROUND);
      ctx.fillStyle = "#e8f4ff"; ctx.fillRect(0, GROUND, W, 3);
      ctx.fillStyle = "rgba(232,244,255,0.35)";
      for (let wx = Math.floor(camX / 64) * 64; wx < camX + W + 64; wx += 64) {
        ctx.fillRect(wx - camX, GROUND + 26, 36, 4);
      }
      // start / finish gantries
      for (const [wx, label] of [[50, "START"], [TRACK, "TURN"]] as const) {
        const sx = wx - camX;
        if (sx < -70 || sx > W + 70) continue;
        ctx.strokeStyle = "#e8f4ff"; ctx.lineWidth = 3; ctx.setLineDash([7, 6]);
        ctx.beginPath(); ctx.moveTo(sx, 84); ctx.lineTo(sx, GROUND); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#e8f4ff"; ctx.font = "700 17px 'VT323', monospace"; ctx.textAlign = "center";
        ctx.fillText(label, sx, 74);
      }
      // obstacles
      for (const o of OBSTACLES) {
        const sx = o.x - camX;
        if (sx < -70 || sx > W + 70) continue;
        if (o.kind === "spike") {
          ctx.fillStyle = "#f43f5e";
          for (let i = 0; i < 3; i++) {
            ctx.beginPath();
            ctx.moveTo(sx + i * 16, GROUND);
            ctx.lineTo(sx + i * 16 + 8, GROUND - 32);
            ctx.lineTo(sx + i * 16 + 16, GROUND);
            ctx.closePath(); ctx.fill();
          }
        } else {
          ctx.fillStyle = "#f8fafc";
          roundRect(ctx, sx, GROUND - 56, 26, 56, 4); ctx.fill();
          ctx.save();
          ctx.beginPath(); ctx.rect(sx, GROUND - 56, 26, 56); ctx.clip();
          ctx.fillStyle = "#f43f5e";
          for (let i = -1; i < 4; i++) {
            ctx.save(); ctx.translate(sx + 13, GROUND - 28); ctx.rotate(0.6);
            ctx.fillRect(-30, i * 20 - 6, 60, 10);
            ctx.restore();
          }
          ctx.restore();
          ctx.strokeStyle = "#0d1420"; ctx.lineWidth = 2;
          roundRect(ctx, sx, GROUND - 56, 26, 56, 4); ctx.stroke();
        }
      }
      // ghost (return leg)
      if (ph === "back" || ph === "done") {
        const gp = ghostPos(s.legT);
        if (gp) {
          // chromatic fringe
          drawRunner(gp.x - camX - 3, gp.y, 1, "rgba(255,60,90,0.5)", 0.55, gp.x);
          drawRunner(gp.x - camX + 3, gp.y, 1, "rgba(60,200,255,0.5)", 0.55, gp.x);
          drawRunner(gp.x - camX, gp.y, 1, "rgba(240,248,255,0.95)", 0.72, gp.x);
          ctx.fillStyle = "rgba(232,244,255,0.9)";
          ctx.font = "700 15px 'VT323', monospace"; ctx.textAlign = "center";
          ctx.fillText("YOU, EARLIER", gp.x - camX, gp.y - 62);
        }
      }
      // player with chromatic fringe
      const dir = ph === "back" ? -1 : 1;
      const blink = s.invuln > 0 && Math.floor(performance.now() / 100) % 2 === 0;
      ctx.globalAlpha = blink ? 0.4 : 1;
      drawRunner(s.x - camX - 2.5, s.y, dir as 1 | -1, "rgba(255,60,90,0.55)", 0.6, s.x);
      drawRunner(s.x - camX + 2.5, s.y, dir as 1 | -1, "rgba(60,200,255,0.55)", 0.6, s.x);
      drawRunner(s.x - camX, s.y, dir as 1 | -1, "#38bdf8", 1, s.x);
      ctx.globalAlpha = 1;
      // progress tape bar
      ctx.fillStyle = "rgba(232,244,255,0.2)";
      roundRect(ctx, 70, 44, W - 140, 8, 4); ctx.fill();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath(); ctx.arc(70 + (W - 140) * Math.min(1, Math.max(0, s.x / TRACK)), 48, 7, 0, Math.PI * 2); ctx.fill();
      if (ph === "back") {
        const gp = ghostPos(s.legT);
        if (gp) {
          ctx.fillStyle = "#fff"; ctx.strokeStyle = "#94a3b8"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(70 + (W - 140) * Math.min(1, gp.x / TRACK), 48, 6, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
      // VHS chrome: timestamp, tracking noise, REC / REW
      ctx.fillStyle = "#e8f4ff"; ctx.font = "700 21px 'VT323', monospace"; ctx.textAlign = "left";
      const total = s.t;
      const mm = Math.floor(total / 60), ss = Math.floor(total % 60), ff = Math.floor((total % 1) * 24);
      ctx.fillText(`SP 0:${mm.toString().padStart(2, "0")}:${ss.toString().padStart(2, "0")}:${ff.toString().padStart(2, "0")}`, 18, 34);
      ctx.textAlign = "right";
      if (ph === "out") ctx.fillText("● REC", W - 18, 34);
      if (ph === "back") ctx.fillText("◀◀ REW — RUN BACK!", W - 18, 34);
      if (ph === "rewind") {
        ctx.fillStyle = "rgba(232,244,255,0.95)";
        ctx.font = "700 44px 'VT323', monospace"; ctx.textAlign = "center";
        ctx.fillText("◀◀ REWINDING…", W / 2, H / 2 - 8);
        ctx.font = "700 22px 'VT323', monospace";
        ctx.fillText("now run back — your ghost runs at you", W / 2, H / 2 + 28);
      }
      // tracking band
      const bandY = ((performance.now() / 14) % (H + 90)) - 45;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(0, bandY, W, 26);
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      for (let i = 0; i < 26; i++) {
        ctx.fillRect((i * 173 + Math.floor(performance.now() / 90) * 37) % W, bandY + ((i * 29) % 24), 22, 2);
      }
      // scanlines
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1.4);
    };

    const finish = () => {
      const s = st.current;
      const score = Math.max(100, Math.round(3600 - s.t * 62) - s.hits * 160 - s.ghostHits * 260);
      setResult(
        `Out and back in ${s.t.toFixed(1)}s — ${s.hits} obstacle stumbles, ` +
        `${s.ghostHits} collisions with your earlier self. Score ${score}.`,
      );
      setHud({ leg: "DONE", time: s.t.toFixed(1), hits: s.hits + s.ghostHits, score });
      setPhase("done");
      sfx.win();
      if (!reported.current) {
        reported.current = true;
        onScore(score, `${s.t.toFixed(1)}s out-and-back · ghost hits ${s.ghostHits}`);
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      const ph = phaseRef.current;
      if (ph === "rewind") {
        s.rewindT -= dt;
        // scrub the player back to the turn point visually
        if (s.rewindT <= 0) {
          s.legT = 0; s.invuln = 0.6; s.ghostTouch = false;
          setPhase("back");
          sfx.rewind();
        }
        return;
      }
      if (ph !== "out" && ph !== "back") return;
      s.t += dt; s.legT += dt;
      s.invuln = Math.max(0, s.invuln - dt);
      s.stumble = Math.max(0, s.stumble - dt);
      const dir = ph === "out" ? 1 : -1;
      const speed = SPEED * (s.stumble > 0 ? 0.42 : 1);
      s.x += dir * speed * dt;
      s.vy += 2080 * dt;
      s.y += s.vy * dt;
      if (s.y >= GROUND) { s.y = GROUND; s.vy = 0; s.jumps = 0; }

      if (ph === "out") {
        s.sampleIn -= dt;
        if (s.sampleIn <= 0) {
          s.samples.push({ t: s.legT, x: s.x, y: s.y });
          s.sampleIn = 0.05;
        }
      }
      // obstacle collisions
      if (s.invuln <= 0) {
        for (const o of OBSTACLES) {
          const ow = o.kind === "spike" ? 48 : 26;
          const oh = o.kind === "spike" ? 30 : 54;
          if (s.x + 12 > o.x + 4 && s.x - 12 < o.x + ow - 4 && s.y > GROUND - oh + 6) {
            s.hits += 1; s.invuln = 1.1; s.stumble = 0.65;
            sfx.thud();
            break;
          }
        }
      }
      // ghost collision on the way back
      if (ph === "back") {
        const gp = ghostPos(s.legT);
        const touching = gp !== null && Math.abs(s.x - gp.x) < 30 && Math.abs(s.y - gp.y) < 42;
        if (touching && !s.ghostTouch && s.invuln <= 0) {
          s.ghostHits += 1; s.invuln = 1.2; s.stumble = 0.8;
          sfx.glitch();
        }
        s.ghostTouch = touching;
      }
      if (ph === "out" && s.x >= TRACK) {
        s.samples.push({ t: s.legT, x: s.x, y: s.y });
        s.x = TRACK; s.y = GROUND; s.vy = 0; s.jumps = 0;
        s.rewindT = 1.5;
        setPhase("rewind");
        sfx.rewind();
      } else if (ph === "back" && s.x <= 50) {
        s.x = 50;
        finish();
        return;
      }
      setHud({
        leg: ph === "out" ? "OUT →" : "← BACK",
        time: s.t.toFixed(1),
        hits: s.hits + s.ghostHits,
        score: Math.max(0, Math.round(3600 - s.t * 62) - s.hits * 160 - s.ghostHits * 260),
      });
    };

    const loop = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000); last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [accent, onScore]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w") {
        e.preventDefault();
        if (!e.repeat) jump();
      }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [jump]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="vhs" items={[
        { label: "LEG", value: hud.leg, color: "#38bdf8" },
        { label: "TAPE TIME", value: `${hud.time}s` },
        { label: "STUMBLES", value: hud.hits, color: hud.hits > 0 ? "#f43f5e" : undefined },
        { label: "SCORE", value: hud.score },
        { label: "BEST", value: Math.max(best, hud.score), color: "#fde047" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-sm border-2 border-[#3a5878] shadow-[0_12px_36px_rgba(0,0,0,0.6)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Reverse Runner game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); jump(); }} />
        {phase === "ready" && (
          <Overlay theme="vhs" accent={accent} title="REVERSE RUNNER"
            sub="Run the track to the TURN line — your run is recorded on tape. Then the tape rewinds and you run it backwards, while your own ghost replays forwards straight at you. Tap JUMP to jump, tap again mid-air for a second jump — and jump over yourself."
            actionLabel="Insert coin · Record" onAction={start} />
        )}
        {phase === "done" && (
          <Overlay theme="vhs" accent={accent} title="TAPE COMPLETE" sub={result}
            actionLabel="Record again" onAction={start} />
        )}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px]">
        <PadButton theme="vhs" label="Jump" wide onPress={jump}>
          <span className="inline-flex items-center gap-2 font-lcd text-2xl font-bold tracking-widest">
            {phase === "back" ? <Rewind size={22} /> : <ArrowBigUpDash size={22} />}
            {phase === "back" ? "JUMP OVER YOURSELF ×2" : "JUMP ×2"}
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center font-lcd text-lg text-[#6b8cae]">Tap JUMP (or the board) to jump — tap again mid-air for a second jump · keyboard: Space / ↑</p>
    </div>
  );
}
