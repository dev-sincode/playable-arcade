import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  AudioWaveform, Blocks, BrickWall, Bug, Coins, Droplets, Flashlight, FlipHorizontal2,
  Gamepad2, Ghost, LayoutGrid, Medal, Orbit, Radar, Rocket, Sparkles,
  Trash2, Trophy, Volume2, VolumeX, Worm, type LucideIcon,
} from "lucide-react";
import { api } from "./api";
import { setSoundOn, type GameId } from "./games/shared";
import { Breaker } from "./games/Breaker";
import { Blockfall } from "./games/Blockfall";
import { Snake } from "./games/Snake";
import { Merge } from "./games/Merge";
import { Runner } from "./games/Runner";
import { EchoMaze } from "./games/EchoMaze";
import { OrbitDodge } from "./games/OrbitDodge";
import { LanternKeeper } from "./games/LanternKeeper";
import { MirrorTwin } from "./games/MirrorTwin";
import { InkSplit } from "./games/InkSplit";
import { GlitchRunner } from "./games/GlitchRunner";
import { SoundSurfer } from "./games/SoundSurfer";
import { TimeGhost } from "./games/TimeGhost";

interface GameMeta {
  id: GameId; name: string; genre: string; tagline: string; accent: string;
  icon: LucideIcon; controls: string; tech: string[]; how: string[];
}

const GAMES: GameMeta[] = [
  {
    id: "breaker", name: "Neon Breaker", genre: "Brick breaker", accent: "#22d3ee", icon: BrickWall,
    tagline: "Smash every glowing brick across 3 levels.",
    controls: "Drag, mouse, or ← →",
    tech: ["Canvas 2D", "requestAnimationFrame", "Delta-time physics", "Pointer Events"],
    how: [
      "One rAF loop steps the ball with delta time, so speed is identical on 60Hz and 120Hz screens.",
      "Paddle bounce angle comes from where the ball lands — edge hits send it out at up to 60°.",
      "Brick collision resolves along the smaller overlap axis, so corner hits feel right.",
    ],
  },
  {
    id: "blockfall", name: "Blockfall", genre: "Falling blocks", accent: "#a78bfa", icon: Blocks,
    tagline: "Stack, clear lines, chase the four-line clear.",
    controls: "Pad, arrows, Space to drop",
    tech: ["Canvas 2D", "Grid state machine", "Wall kicks", "Ghost piece"],
    how: [
      "The board is a plain 10×20 grid of colours; rendering is a pure function of that state.",
      "Rotation tries five horizontal wall-kick offsets before giving up, like modern guideline games.",
      "Gravity is a timer accumulator — level-ups just shrink the interval, nothing else changes.",
    ],
  },
  {
    id: "snake", name: "Snake Circuit", genre: "Arcade classic", accent: "#4ade80", icon: Worm,
    tagline: "Eat, grow, speed up. Don't bite yourself.",
    controls: "Swipe, pad, or WASD",
    tech: ["Canvas 2D", "Fixed timestep", "Input queue", "Swipe gestures"],
    how: [
      "Logic ticks on a fixed timestep while rendering runs free — the classic game-loop split.",
      "Turns go into a small input queue, so fast double-turns register instead of reversing you into yourself.",
      "Each orb trims 3ms off the tick, a difficulty curve you can feel but never see spike.",
    ],
  },
  {
    id: "merge", name: "Merge 2048", genre: "Number puzzle", accent: "#fbbf24", icon: LayoutGrid,
    tagline: "Slide, merge, double — reach the golden tile.",
    controls: "Swipe, pad, or arrows",
    tech: ["React state", "DOM rendering", "Matrix transpose", "Pure move function"],
    how: [
      "All four directions reuse one slide-and-merge row function; vertical moves transpose the board first.",
      "Tiles are real DOM nodes, so the browser's layout and CSS transitions do the animation work.",
      "A move is a pure function of the board — easy to test, impossible to desync from the UI.",
    ],
  },
  {
    id: "runner", name: "Void Runner", genre: "Endless runner", accent: "#f471b5", icon: Rocket,
    tagline: "Double-jump the spikes, duck the drones.",
    controls: "Tap / Space to jump, ↓ to duck",
    tech: ["Canvas 2D", "Gravity & velocity", "Parallax layers", "Procedural spawns"],
    how: [
      "Jumping is just initial velocity against gravity; the double jump resets velocity mid-air.",
      "Stars, skyline and ground scroll at three speeds — parallax sells depth with flat shapes.",
      "Obstacle spawn gaps shrink as speed rises, keeping reaction time roughly constant.",
    ],
  },
  {
    id: "echo", name: "Echo Maze", genre: "Sonar stealth", accent: "#2dd4bf", icon: Radar,
    tagline: "The maze is invisible. Pulse, memorise, move.",
    controls: "Pad / arrows + Space to pulse",
    tech: ["Canvas 2D", "Maze generation", "Radial falloff", "Memory gameplay"],
    how: [
      "The maze is carved by a recursive-backtracker algorithm, so every run is a fresh, fully-connected labyrinth.",
      "Each wall segment computes its own brightness from the sonar ring's distance and age — the reveal is a wave, not a switch.",
      "Bumping a wall flashes it white: collision feedback doubles as information, at the cost of time.",
    ],
  },
  {
    id: "orbit", name: "Orbit Dodge", genre: "Gravity slingshot", accent: "#60a5fa", icon: Orbit,
    tagline: "You don't steer. You swing around gravity wells.",
    controls: "Hold to tether, release to fling",
    tech: ["Canvas 2D", "N-body gravity", "Orbital mechanics", "Pointer Events"],
    how: [
      "Free flight integrates inverse-square gravity from three wells every frame — trajectories curve whether you like it or not.",
      "Holding locks you into a circular orbit; the longer you swing, the more speed charges up for the release.",
      "Release velocity is purely tangential, so timing your let-go is the entire steering system.",
    ],
  },
  {
    id: "lantern", name: "Lantern Keeper", genre: "Darkness survival", accent: "#fb923c", icon: Flashlight,
    tagline: "Your light is shrinking. Feed it fireflies.",
    controls: "Drag or WASD / arrows",
    tech: ["Canvas 2D", "Radial gradients", "Dynamic lighting", "Steering AI"],
    how: [
      "Darkness is a radial gradient with a transparent centre — one fillRect turns the whole scene into a pool of light.",
      "Shades use simple steering: creep toward you in the dark, recoil when they cross into strong light.",
      "Fireflies glow through the darkness because they're drawn before the overlay, but their light is added after.",
    ],
  },
  {
    id: "mirror", name: "Mirror Twin", genre: "Dual control", accent: "#e879f9", icon: FlipHorizontal2,
    tagline: "One input, two bodies. Both must survive.",
    controls: "Drag or WASD / arrows",
    tech: ["Canvas 2D", "Mirrored coordinates", "Spawn ramping", "Pointer Events"],
    how: [
      "The white twin has no state of its own — its position is just W minus yours, computed fresh every frame.",
      "Shards spawn independently on both halves, so a safe spot for one twin can be a death trap for the other.",
      "Pointer input from either half is mapped back into one coordinate space, so you can drag on whichever side you like.",
    ],
  },
  {
    id: "ink", name: "Ink Split", genre: "Shape shifter", accent: "#fb7185", icon: Droplets,
    tagline: "Split in two to slip the gaps. It costs ink.",
    controls: "Drag to steer, tap / Space to split",
    tech: ["Canvas 2D", "Procedural walls", "Circle collision", "Wobble animation"],
    how: [
      "Wall patterns are data — lists of gaps — and collision just asks whether each blob fits inside any gap.",
      "Splitting is a state toggle with an animated offset, so the two halves stretch apart on a strand of ink.",
      "Size is both your health and your currency: splits and wall hits spend it, golden drops earn it back.",
    ],
  },
  {
    id: "glitch", name: "Glitch Runner", genre: "Chaos runner", accent: "#a3e635", icon: Bug,
    tagline: "Gravity flips. Controls swap. Adapt or die.",
    controls: "Tap / Space jump, ↓ duck (until swapped)",
    tech: ["Canvas 2D", "Offscreen compositing", "Input remapping", "Screen tearing"],
    how: [
      "The scene renders to an offscreen canvas first, so the tear effect can blit it back in offset horizontal slices.",
      "Glitches are a tiny state machine — one active effect, a timer, and a banner — layered over a normal runner.",
      "Input lag is real: your presses go into a timestamped queue and execute 260ms late.",
    ],
  },
  {
    id: "surfer", name: "Sound Surfer", genre: "Rhythm terrain", accent: "#facc15", icon: AudioWaveform,
    tagline: "The track is the terrain. Jump on the beat.",
    controls: "Tap / Space, timed to the kick",
    tech: ["Web Audio", "Beat grid maths", "Procedural terrain", "Timing judgement"],
    how: [
      "Terrain height is a sum of sine waves whose wavelengths are whole beats, so hills literally land on the music.",
      "Kick, bass and hats are scheduled from the same clock that judges your jumps — one source of truth for time.",
      "Jump quality is the distance from the nearest beat, graded Perfect / On Beat / Off Beat with a combo multiplier.",
    ],
  },
  {
    id: "ghost", name: "Time Ghost", genre: "Race yourself", accent: "#c4b5fd", icon: Ghost,
    tagline: "Race the track, then race your own ghost.",
    controls: "Tap / Space to jump ×2",
    tech: ["Canvas 2D", "Replay recording", "localStorage", "Interpolation"],
    how: [
      "Your run is recorded as position samples 20 times a second and stored in localStorage between visits.",
      "The ghost replays by interpolating between samples; beating it raises its playback speed by 4.5% per level.",
      "The ahead/behind readout converts the x-distance between you and the ghost into seconds at track speed.",
    ],
  },
];

export function App() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<GameId>("breaker");
  const [sound, setSound] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const scores = useQuery({ queryKey: ["scores"], queryFn: () => api.listScores({}) });
  const bestByGame = useMemo(() => {
    const map = new Map<GameId, { score: number; plays: number }>();
    for (const b of scores.data?.best ?? []) map.set(b.game, { score: b.score, plays: b.plays });
    return map;
  }, [scores.data]);
  const totalPlays = [...bestByGame.values()].reduce((n, b) => n + b.plays, 0);

  const showToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  };

  const record = useMutation({
    mutationFn: (args: { game: GameId; score: number; detail: string }) => api.recordScore(args),
    onSuccess: (res, args) => {
      const meta = GAMES.find((g) => g.id === args.game);
      showToast(res.isBest
        ? `New best on ${meta?.name ?? args.game}: ${args.score.toLocaleString()}!`
        : `Saved ${args.score.toLocaleString()} on ${meta?.name ?? args.game}. Best is ${res.best.toLocaleString()}.`);
      void queryClient.invalidateQueries({ queryKey: ["scores"] });
    },
    onError: () => showToast("That score couldn't be saved — the run still counts in your heart."),
  });

  const clear = useMutation({
    mutationFn: () => api.clearScores({}),
    onSuccess: () => {
      setConfirmClear(false);
      showToast("Scoreboard wiped. Fresh cabinet, fresh glory.");
      void queryClient.invalidateQueries({ queryKey: ["scores"] });
    },
    onError: () => showToast("Couldn't clear the scores. Try again."),
  });

  useEffect(() => { setSoundOn(sound); }, [sound]);

  const meta = GAMES.find((g) => g.id === selected) ?? GAMES[0]!;
  const best = bestByGame.get(selected)?.score ?? 0;

  const pick = (id: GameId) => {
    setSelected(id);
    stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const onScore = (score: number, detail: string) => record.mutate({ game: selected, score, detail });

  return (
    <div className="starfield min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-5xl px-4 pb-16">
        {/* Marquee */}
        <header className="pt-8 text-center sm:pt-12">
          <div className="mb-3 flex items-center justify-center gap-2 text-[#fbbf24]">
            <Coins size={18} />
            <span className="text-xs font-bold tracking-[0.3em]">INSERT COIN · 13 CABINETS · NO QUARTERS NEEDED</span>
            <Coins size={18} />
          </div>
          <h1 className="font-display text-4xl font-black leading-tight sm:text-6xl">
            <span className="text-[#22d3ee]" style={{ textShadow: "0 0 32px #22d3ee88" }}>PLAYABLE</span>{" "}
            <span className="text-[#f471b5]" style={{ textShadow: "0 0 32px #f471b588" }}>ARCADE</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-[#c9c6ee]">
            Thirteen modern web games, built with Canvas, React and the Web Audio API — playable right here,
            with your high scores saved between visits.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2c2c57] bg-[#14142e] px-3.5 py-1.5 text-sm">
              <Gamepad2 size={15} className="text-[#22d3ee]" /> {totalPlays} {totalPlays === 1 ? "run" : "runs"} played
            </span>
            <button type="button" onClick={() => setSound((s) => !s)} aria-pressed={sound}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2c2c57] bg-[#14142e] px-3.5 py-1.5 text-sm font-semibold">
              {sound ? <Volume2 size={15} className="text-[#4ade80]" /> : <VolumeX size={15} className="text-[#9a97c3]" />}
              Sound {sound ? "on" : "off"}
            </button>
            <span className="blink inline-flex items-center gap-1.5 rounded-full border border-[#fbbf24]/40 bg-[#fbbf24]/10 px-3.5 py-1.5 text-sm font-semibold text-[#fbbf24]">
              <Sparkles size={15} /> Press play below
            </span>
          </div>
        </header>

        {/* Cabinet selector */}
        <section aria-label="Choose a game" className="mt-9 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GAMES.map((g) => {
            const Icon = g.icon;
            const b = bestByGame.get(g.id);
            const active = g.id === selected;
            return (
              <button key={g.id} type="button" onClick={() => pick(g.id)} aria-pressed={active}
                className={`group rounded-3xl border-2 p-4 text-left transition active:scale-[0.98] ${active ? "bg-[#1b1b3d]" : "border-[#2c2c57] bg-[#14142e] hover:border-[#45457f]"}`}
                style={active ? { borderColor: g.accent, boxShadow: `0 0 26px ${g.accent}44` } : undefined}>
                <span className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl"
                  style={{ background: `${g.accent}22`, color: g.accent, boxShadow: `inset 0 0 0 1.5px ${g.accent}66` }}>
                  <Icon size={23} />
                </span>
                <span className="font-display block text-[15px] font-bold leading-snug">{g.name}</span>
                <span className="mt-0.5 block text-xs font-semibold tracking-wide" style={{ color: g.accent }}>{g.genre.toUpperCase()}</span>
                <span className="mt-2 block text-[13px] leading-snug text-[#c9c6ee]">{g.tagline}</span>
                <span className="led mt-3 flex items-center gap-1.5 text-[13px] text-[#fbbf24]">
                  <Trophy size={13} /> {b && b.score > 0 ? `Best ${b.score.toLocaleString()}` : "No score yet"}
                </span>
              </button>
            );
          })}
        </section>

        {/* Stage */}
        <section ref={stageRef} aria-label={`${meta.name} game stage`}
          className="mt-6 scroll-mt-4 rounded-[28px] border border-[#2c2c57] bg-[#10102a]/90 p-4 shadow-[0_24px_60px_rgba(0,0,0,0.5)] sm:p-6"
          style={{ boxShadow: `0 24px 60px rgba(0,0,0,0.5), inset 0 0 0 1px ${meta.accent}33, 0 0 44px ${meta.accent}22` }}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-black sm:text-3xl" style={{ color: meta.accent, textShadow: `0 0 22px ${meta.accent}77` }}>
                {meta.name}
              </h2>
              <p className="mt-1 text-sm text-[#c9c6ee]">{meta.tagline}</p>
            </div>
            <span className="rounded-full border border-[#2c2c57] bg-[#0d0d26] px-3 py-1.5 text-xs font-semibold text-[#c9c6ee]">
              {meta.controls}
            </span>
          </div>

          {selected === "breaker" && <Breaker key="breaker" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "blockfall" && <Blockfall key="blockfall" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "snake" && <Snake key="snake" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "merge" && <Merge key="merge" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "runner" && <Runner key="runner" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "echo" && <EchoMaze key="echo" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "orbit" && <OrbitDodge key="orbit" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "lantern" && <LanternKeeper key="lantern" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "mirror" && <MirrorTwin key="mirror" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "ink" && <InkSplit key="ink" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "glitch" && <GlitchRunner key="glitch" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "surfer" && <SoundSurfer key="surfer" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "ghost" && <TimeGhost key="ghost" accent={meta.accent} best={best} onScore={onScore} />}
        </section>

        {/* Under the hood + scoreboard */}
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <section aria-label={`How ${meta.name} is built`} className="rounded-3xl border border-[#2c2c57] bg-[#14142e] p-5">
            <h3 className="font-display text-base font-bold">Under the hood · {meta.name}</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {meta.tech.map((t) => (
                <span key={t} className="rounded-full px-2.5 py-1 text-xs font-semibold"
                  style={{ background: `${meta.accent}1f`, color: meta.accent }}>{t}</span>
              ))}
            </div>
            <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-[#d8d5f5]">
              {meta.how.map((line) => (
                <li key={line} className="flex gap-2">
                  <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: meta.accent }} />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[13px] leading-relaxed text-[#9a97c3]">
              Every cabinet here is hand-rolled modern web tech — no game engine, no image assets.
              Sound is synthesized live with oscillators, and scores persist server-side.
            </p>
          </section>

          <section aria-label="Scoreboard" className="rounded-3xl border border-[#2c2c57] bg-[#14142e] p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display flex items-center gap-2 text-base font-bold">
                <Medal size={18} className="text-[#fbbf24]" /> Scoreboard
              </h3>
              {totalPlays > 0 && !confirmClear && (
                <button type="button" onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#2c2c57] px-3 py-1.5 text-xs font-semibold text-[#c9c6ee]">
                  <Trash2 size={13} /> Reset scores
                </button>
              )}
              {confirmClear && (
                <span className="inline-flex items-center gap-1.5">
                  <button type="button" onClick={() => clear.mutate()} disabled={clear.isPending}
                    className="rounded-full bg-[#dc2626] px-3 py-1.5 text-xs font-bold text-white">
                    {clear.isPending ? "Wiping…" : "Yes, wipe them"}
                  </button>
                  <button type="button" onClick={() => setConfirmClear(false)}
                    className="rounded-full border border-[#2c2c57] px-3 py-1.5 text-xs font-semibold">Keep</button>
                </span>
              )}
            </div>

            <ul className="mt-4 space-y-2">
              {GAMES.map((g) => {
                const b = bestByGame.get(g.id);
                const Icon = g.icon;
                return (
                  <li key={g.id}>
                    <button type="button" onClick={() => pick(g.id)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-[#23234a] bg-[#0d0d26] px-3.5 py-2.5 text-left transition hover:border-[#45457f]">
                      <Icon size={18} style={{ color: g.accent }} />
                      <span className="flex-1">
                        <span className="block text-sm font-bold leading-tight">{g.name}</span>
                        <span className="block text-xs text-[#9a97c3]">{b && b.plays > 0 ? `${b.plays} ${b.plays === 1 ? "run" : "runs"}` : "Not played yet"}</span>
                      </span>
                      <span className="led text-lg font-bold text-[#fbbf24]">{b && b.score > 0 ? b.score.toLocaleString() : "—"}</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            <h4 className="mt-5 text-xs font-bold tracking-[0.18em] text-[#9a97c3]">RECENT RUNS</h4>
            {scores.isPending ? (
              <p className="mt-2 text-sm text-[#9a97c3]">Loading the scoreboard…</p>
            ) : scores.isError ? (
              <p className="mt-2 text-sm text-[#fda4af]">Couldn't load saved scores — games still play fine.</p>
            ) : (scores.data?.recent.length ?? 0) === 0 ? (
              <p className="mt-2 text-sm text-[#9a97c3]">No finished runs yet. Your first game over starts the legend.</p>
            ) : (
              <ul className="mt-2 divide-y divide-[#23234a]">
                {scores.data!.recent.map((r) => {
                  const g = GAMES.find((x) => x.id === r.game);
                  return (
                    <li key={r.id} className="flex items-baseline gap-2 py-2 text-sm">
                      <span className="font-semibold" style={{ color: g?.accent }}>{g?.name ?? r.game}</span>
                      <span className="led font-bold">{r.score.toLocaleString()}</span>
                      {r.detail && <span className="truncate text-xs text-[#9a97c3]">{r.detail}</span>}
                      <span className="ml-auto shrink-0 text-xs text-[#9a97c3]">
                        {new Date(r.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <footer className="mt-10 text-center text-xs text-[#9a97c3]">
          Built with Canvas 2D · requestAnimationFrame · Pointer Events · Web Audio · React
        </footer>
      </main>

      {toast && (
        <div role="status" className="pop-in fixed inset-x-4 bottom-safe-offset-4 z-50 mx-auto max-w-md rounded-2xl border border-[#fbbf24]/50 bg-[#1b1b3d] px-4 py-3 text-center text-sm font-semibold shadow-[0_16px_40px_rgba(0,0,0,0.55)]">
          <Trophy size={15} className="mr-1.5 inline text-[#fbbf24]" />{toast}
        </div>
      )}
    </div>
  );
}
