import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowBigUpDash, Music } from "lucide-react";
import { beep, roundRect, sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

const W = 640, H = 360;
const BPM = 112;
const BEAT = 60 / BPM; // seconds per beat
const SPEED = 262;
const BEAT_PX = SPEED * BEAT;
const BASS = [110, 110, 130.81, 98, 110, 110, 164.81, 146.83];

/** Terrain height (y of the surface) — hills are sums of beat-length waves. */
function groundY(worldX: number): number {
  const t = worldX / BEAT_PX; // in beats
  return 252
    + Math.sin(t * Math.PI * 0.5) * 34
    + Math.sin(t * Math.PI * 0.25 + 1.3) * 26
    + Math.sin(t * Math.PI + 0.6) * 9;
}
/** Every 9th beat-segment (after the intro) is a gap in the track. */
function isGap(worldX: number): boolean {
  const seg = Math.floor(worldX / BEAT_PX);
  return seg >= 10 && seg % 9 === 7;
}

export function SoundSurfer({ accent, best, onScore }: GameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<"ready" | "playing" | "over">("ready");
  const [hud, setHud] = useState({ score: 0, combo: 0, verdict: "" });
  const phaseRef = useRef(phase); phaseRef.current = phase;
  const reported = useRef(false);
  const st = useRef({
    x: 0, y: 240, vy: 0, grounded: true, time: 0, lastBeat: -1, lastHalf: -1,
    bonus: 0, combo: 0, bestCombo: 0, verdict: "", verdictT: 0, perfects: 0,
  });

  const start = useCallback(() => {
    const s = st.current;
    s.x = 0; s.y = groundY(120); s.vy = 0; s.grounded = true;
    s.time = 0; s.lastBeat = -1; s.lastHalf = -1;
    s.bonus = 0; s.combo = 0; s.bestCombo = 0; s.verdict = ""; s.verdictT = 0; s.perfects = 0;
    reported.current = false;
    setHud({ score: 0, combo: 0, verdict: "" }); setPhase("playing");
  }, []);

  const jump = useCallback(() => {
    if (phaseRef.current !== "playing") { start(); return; }
    const s = st.current;
    if (!s.grounded) return;
    s.vy = -625; s.grounded = false;
    // judge the jump against the beat grid
    const phaseInBeat = (s.time % BEAT) / BEAT;
    const off = Math.min(phaseInBeat, 1 - phaseInBeat) * BEAT;
    if (off < 0.085) {
      s.combo += 1; s.perfects += 1;
      s.bonus += 40 + s.combo * 10;
      s.verdict = "PERFECT!"; sfx.star();
    } else if (off < 0.17) {
      s.combo += 1; s.bonus += 15;
      s.verdict = "ON BEAT"; sfx.jump();
    } else {
      s.combo = 0; s.verdict = "OFF BEAT"; sfx.jump();
    }
    s.bestCombo = Math.max(s.bestCombo, s.combo);
    s.verdictT = 0.9;
  }, [start]);

  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    let raf = 0; let last = performance.now();
    const PX = 128;

    const draw = () => {
      const s = st.current;
      const camX = s.x;
      // synthwave sky: indigo up top, hot pink at the horizon
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, "#12002e"); grad.addColorStop(0.45, "#3b0764");
      grad.addColorStop(0.72, "#9d174d"); grad.addColorStop(1, "#1b0533");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
      const beatPhase = phaseRef.current === "playing" ? (s.time % BEAT) / BEAT : 0.5;
      const pulse = Math.max(0, 1 - beatPhase * 2.4);
      // the striped sun, breathing on the kick
      const sunX = W - 150, sunY = 118, sunR = 62 + pulse * 5;
      const sun = ctx.createLinearGradient(0, sunY - sunR, 0, sunY + sunR);
      sun.addColorStop(0, "#fde68a"); sun.addColorStop(0.55, "#fb7185"); sun.addColorStop(1, "#e879f9");
      ctx.fillStyle = sun; ctx.shadowColor = "#ec4899"; ctx.shadowBlur = 34 + pulse * 26;
      ctx.beginPath(); ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#2a0645";
      for (let i = 0; i < 5; i++) ctx.fillRect(sunX - sunR, sunY + 8 + i * 13, sunR * 2, 3 + i * 1.6);
      // mountain silhouette
      ctx.fillStyle = "#1e0440";
      ctx.beginPath(); ctx.moveTo(0, 196);
      for (let i = 0; i <= 8; i++) ctx.lineTo(i * (W / 8), 196 - ((i * 53) % 58) - 14);
      ctx.lineTo(W, 210); ctx.lineTo(0, 210); ctx.closePath(); ctx.fill();
      // equalizer skyline pulsing on the beat, pink-to-cyan
      for (let i = 0; i < 24; i++) {
        const bw = W / 24;
        const hgt = 20 + Math.abs(Math.sin(i * 1.7 + Math.floor(s.time / BEAT) * 0.9)) * 62 * (0.45 + pulse * 0.75);
        const bar = ctx.createLinearGradient(0, 150 - hgt, 0, 150);
        bar.addColorStop(0, "rgba(34,211,238,0.75)");
        bar.addColorStop(1, "rgba(236,72,153,0.75)");
        ctx.fillStyle = bar;
        roundRect(ctx, i * bw + 2, 150 - hgt, bw - 4, hgt, 3); ctx.fill();
      }
      // beat grid lines scrolling with the terrain
      const firstBeat = Math.floor(camX / BEAT_PX);
      for (let b = firstBeat; b < firstBeat + 7; b++) {
        const sx = b * BEAT_PX - camX + PX;
        if (sx < -10 || sx > W + 10) continue;
        const onBeat = b === Math.round(s.time / BEAT);
        ctx.strokeStyle = onBeat ? "rgba(34,211,238,0.85)" : "rgba(240,171,252,0.14)";
        ctx.lineWidth = onBeat ? 2 : 1;
        ctx.beginPath(); ctx.moveTo(sx, 156); ctx.lineTo(sx, H); ctx.stroke();
        ctx.fillStyle = onBeat ? "#22d3ee" : "rgba(240,171,252,0.4)";
        ctx.beginPath(); ctx.arc(sx, 162, onBeat ? 5 : 3, 0, Math.PI * 2); ctx.fill();
      }
      // terrain
      ctx.beginPath();
      let pen = false;
      for (let sx = 0; sx <= W; sx += 6) {
        const wx = camX + sx - PX;
        if (isGap(wx)) { pen = false; continue; }
        const y = groundY(wx);
        if (!pen) { ctx.moveTo(sx, y); pen = true; } else ctx.lineTo(sx, y);
      }
      const track = ctx.createLinearGradient(0, 0, W, 0);
      track.addColorStop(0, "#22d3ee"); track.addColorStop(0.5, "#e879f9"); track.addColorStop(1, "#facc15");
      ctx.strokeStyle = track; ctx.lineWidth = 4.5; ctx.lineJoin = "round";
      ctx.shadowColor = "#e879f9"; ctx.shadowBlur = 16 + pulse * 14;
      ctx.stroke(); ctx.shadowBlur = 0;
      // terrain fill (segment by segment so gaps stay open) + neon grid
      ctx.fillStyle = "rgba(24,4,48,0.94)";
      for (let sx = 0; sx < W; sx += 6) {
        const wx = camX + sx - PX;
        if (isGap(wx)) continue;
        const y = groundY(wx);
        ctx.fillRect(sx, y + 2, 6, H - y);
      }
      ctx.strokeStyle = "rgba(236,72,153,0.4)"; ctx.lineWidth = 1.4;
      for (let gy = 268; gy < H; gy += 22) {
        ctx.beginPath();
        let penG = false;
        for (let sx = 0; sx <= W; sx += 8) {
          const wx = camX + sx - PX;
          if (isGap(wx) || groundY(wx) > gy) { penG = false; continue; }
          if (!penG) { ctx.moveTo(sx, gy); penG = true; } else ctx.lineTo(sx, gy);
        }
        ctx.stroke();
      }
      // gap warning chevrons
      for (let b = firstBeat; b < firstBeat + 7; b++) {
        if (!(b >= 10 && b % 9 === 7)) continue;
        const sx = b * BEAT_PX - camX + PX;
        if (sx < -BEAT_PX || sx > W) continue;
        ctx.fillStyle = "#fda4af";
        ctx.font = "italic 700 13px 'Chakra Petch', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("▼ GAP ▼", sx + BEAT_PX / 2, 168);
      }
      // surfer on a board
      const slope = s.grounded
        ? Math.atan2(groundY(s.x + 14) - groundY(s.x - 14), 28)
        : Math.max(-0.5, Math.min(0.6, s.vy / 900));
      ctx.save(); ctx.translate(PX, s.y); ctx.rotate(slope);
      ctx.fillStyle = "#facc15"; ctx.shadowColor = "#facc15"; ctx.shadowBlur = 14;
      roundRect(ctx, -24, 0, 48, 6, 3); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#ec4899"; ctx.shadowColor = "#ec4899"; ctx.shadowBlur = 16;
      roundRect(ctx, -11, -36, 22, 34, 9); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = "#fff7d6";
      ctx.beginPath(); ctx.arc(2, -43, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#07071a";
      ctx.beginPath(); ctx.arc(6, -44, 2.2, 0, Math.PI * 2); ctx.fill();
      // headphones
      ctx.strokeStyle = "#22d3ee"; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.arc(2, -44, 9.5, Math.PI * 0.95, Math.PI * 2.05); ctx.stroke();
      ctx.fillStyle = "#22d3ee";
      roundRect(ctx, -9, -48, 5, 9, 2); ctx.fill();
      ctx.restore();
      // beat ring around surfer
      if (phaseRef.current === "playing") {
        ctx.strokeStyle = "#22d3ee";
        ctx.globalAlpha = pulse * 0.8;
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(PX, s.y - 22, 30 + (1 - pulse) * 26, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // verdict
      if (s.verdictT > 0) {
        ctx.globalAlpha = Math.min(1, s.verdictT / 0.35);
        ctx.font = "italic 900 26px 'Unbounded', sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = s.verdict === "PERFECT!" ? "#fbbf24" : s.verdict === "ON BEAT" ? "#4ade80" : "#9a97c3";
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 16;
        ctx.fillText(s.verdict, W / 2, 66);
        ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      }
    };

    const step = (dt: number) => {
      const s = st.current;
      s.time += dt;
      s.verdictT = Math.max(0, s.verdictT - dt);
      // music: kick + bass on the beat, hat on the offbeat
      const beatIdx = Math.floor(s.time / BEAT);
      if (beatIdx !== s.lastBeat) {
        s.lastBeat = beatIdx;
        sfx.kick();
        sfx.bass(BASS[beatIdx % BASS.length] ?? 110);
        if (beatIdx % 4 === 2) beep(880, 0.07, "sine", 0.025);
      }
      const halfIdx = Math.floor(s.time / (BEAT / 2));
      if (halfIdx !== s.lastHalf) {
        s.lastHalf = halfIdx;
        if (halfIdx % 2 === 1) sfx.hat();
      }
      s.x += SPEED * dt;
      const gy = groundY(s.x);
      if (s.grounded) {
        if (isGap(s.x)) { s.grounded = false; s.vy = 60; }
        else s.y = gy;
      }
      if (!s.grounded) {
        s.vy += 1750 * dt;
        s.y += s.vy * dt;
        if (!isGap(s.x) && s.y >= gy && s.vy > 0) {
          s.y = gy; s.vy = 0; s.grounded = true;
          const phaseInBeat = (s.time % BEAT) / BEAT;
          const off = Math.min(phaseInBeat, 1 - phaseInBeat) * BEAT;
          if (off < 0.09) { s.bonus += 20; s.verdict = "CLEAN LANDING"; s.verdictT = 0.8; sfx.clear(); }
        }
      }
      const score = Math.floor(s.x / 16) + s.bonus;
      if (s.y > H + 30) {
        setPhase("over"); sfx.over();
        if (!reported.current && score > 0) {
          reported.current = true;
          onScore(score, `${s.perfects} perfect jumps · best combo ×${s.bestCombo}`);
        }
      }
      setHud({ score, combo: s.combo, verdict: s.verdict });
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
      <Hud theme="synthwave" items={[
        { label: "SCORE", value: hud.score, color: "#f0abfc" },
        { label: "COMBO", value: hud.combo > 0 ? `×${hud.combo}` : "—", color: "#facc15" },
        { label: "TEMPO", value: `${BPM} BPM`, color: "#67e8f9" },
        { label: "BEST", value: Math.max(best, hud.score), color: "#facc15" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[640px] overflow-hidden rounded-2xl border border-fuchsia-400/50 shadow-[0_0_36px_rgba(217,70,239,0.35)]">
        <canvas ref={canvasRef} width={W} height={H} aria-label="Sound Surfer game board"
          className="block h-auto w-full touch-none select-none"
          onPointerDown={(e) => { e.preventDefault(); jump(); }} />
        {phase === "ready" && <Overlay theme="synthwave" accent={accent} title="SOUND SURFER" sub="The track is the terrain — hills and gaps are laid out on a 112 BPM beat grid, and the music is synthesized live. Jump exactly on the beat for PERFECT bonuses and combos. Mind the gaps." actionLabel="Insert coin · Drop the beat" onAction={start} />}
        {phase === "over" && <Overlay theme="synthwave" accent={accent} title="OFF THE TRACK" sub={`Score ${hud.score}. The beat goes on without you.`} actionLabel="Surf again" onAction={start} />}
      </div>
      <div className="game-pads mx-auto flex w-full max-w-[640px]">
        <PadButton theme="synthwave" label="Jump on the beat" wide onPress={jump}>
          <span className="inline-flex items-center gap-2 font-display text-sm font-bold italic">
            <Music size={19} /> JUMP ON THE BEAT <ArrowBigUpDash size={20} />
          </span>
        </PadButton>
      </div>
      <p className="game-hint text-center text-xs italic text-[#c084fc]">Tap the board or the JUMP pad on the kick drum · click / Space also work</p>
    </div>
  );
}
