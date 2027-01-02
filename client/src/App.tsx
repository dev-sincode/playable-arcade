import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import {
  AudioWaveform, Biohazard, Blocks, BrickWall, Bug, Coins, Contrast, Crosshair, Droplets,
  Flashlight, FlipHorizontal2, Gamepad2, Ghost, LayoutGrid, Magnet, Medal, Orbit, Origami,
  Maximize2, Minimize2, Palette, Radar, Rewind, Rocket, Sparkles, SunMoon, Target, Trash2, Trophy, Volume2, X,
  VolumeX, Waves, Wind, Worm, type LucideIcon,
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
import { PaperFold } from "./games/PaperFold";
import { ColourThief } from "./games/ColourThief";
import { MagnetMaze } from "./games/MagnetMaze";
import { TideTurner } from "./games/TideTurner";
import { ShadowMatch } from "./games/ShadowMatch";
import { WindRider } from "./games/WindRider";
import { NightShift } from "./games/NightShift";
import { ReverseRunner } from "./games/ReverseRunner";
import { HitArrows } from "./games/HitArrows";
import { VectorStrike } from "./games/VectorStrike";
import { DeadEnd } from "./games/DeadEnd";

interface GameMeta {
  id: GameId; name: string; genre: string; tagline: string; accent: string;
  icon: LucideIcon; controls: string; tech: string[]; how: string[];
}

const GAMES: GameMeta[] = [
  {
    id: "breaker", name: "Neon Breaker", genre: "Brick breaker", accent: "#22d3ee", icon: BrickWall,
    tagline: "Smash every glowing brick across 3 levels.",
    controls: "Drag to move the paddle",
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
    controls: "Pad or swipe · DROP button",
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
    controls: "Swipe or D-pad",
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
    controls: "Swipe or D-pad",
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
    controls: "Tap to jump · hold DUCK",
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
    controls: "D-pad · tap board to pulse",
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
    controls: "Drag to walk",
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
    controls: "Drag — your twin mirrors you",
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
    controls: "Drag to steer · SPLIT button",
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
    controls: "JUMP / DUCK buttons (until swapped)",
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
    controls: "Tap on the beat",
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
    controls: "Tap to jump ×2",
    tech: ["Canvas 2D", "Replay recording", "localStorage", "Interpolation"],
    how: [
      "Your run is recorded as position samples 20 times a second and stored in localStorage between visits.",
      "The ghost replays by interpolating between samples; beating it raises its playback speed by 4.5% per level.",
      "The ahead/behind readout converts the x-distance between you and the ghost into seconds at track speed.",
    ],
  },
  {
    id: "fold", name: "Paper Fold", genre: "Fold the level", accent: "#e0654a", icon: Origami,
    tagline: "Fold the page in half, ride the paper across.",
    controls: "◀ ▶ · JUMP · FOLD buttons",
    tech: ["Canvas 2D", "Mirrored coordinates", "One-way platforms", "Level design"],
    how: [
      "Folding mirrors every right-half platform onto the left — the level geometry is one list, drawn two ways.",
      "Standing on a folded platform when you unfold carries you to its real position: the paper is the transport.",
      "The goal gate only counts unfolded, so every level ends with one last, committed unfold.",
    ],
  },
  {
    id: "thief", name: "Colour Thief", genre: "Steal the colour", accent: "#ff3b6b", icon: Palette,
    tagline: "Steal colour to open doors. Grey the world.",
    controls: "Drag or pad",
    tech: ["Canvas 2D", "Colour interpolation", "Circle–rect collision", "Patrol AI"],
    how: [
      "Every colour in the room is mixed toward grey by a factor that grows with each theft — the world literally drains.",
      "Doors desaturate slower than the walls, so they stay readable just long enough to be unfair.",
      "Movement collides axis-by-axis, which is what lets you slide along walls instead of sticking to them.",
    ],
  },
  {
    id: "magnet", name: "Magnet Maze", genre: "Indirect control", accent: "#5ab4ff", icon: Magnet,
    tagline: "You can't steer. The magnets decide.",
    controls: "Tap magnets to cycle them",
    tech: ["Canvas 2D", "Inverse-square forces", "Velocity damping", "Circle–rect physics"],
    how: [
      "Each magnet pulls or pushes with an inverse-square force, capped so close passes slingshot instead of exploding.",
      "Damping is exponential — the orb glides like it's on ice, so braking means flipping a magnet to PUSH.",
      "Wall collisions push the orb out along the smallest axis and reflect its velocity, blueprint-style.",
    ],
  },
  {
    id: "tide", name: "Tide Turner", genre: "Timed platformer", accent: "#2a9db8", icon: Waves,
    tagline: "The tide rises and falls. Time every jump.",
    controls: "◀ ▶ · JUMP buttons",
    tech: ["Canvas 2D", "Sine tide cycle", "Moving platforms", "Ukiyo-e rendering"],
    how: [
      "Water level and raft height are both sine waves on the same clock, so the whole level breathes together.",
      "Standing on a raft adds the raft's per-frame movement to yours — you ride the tide, not just the platform.",
      "Later shores shorten the tide period, so the window for each jump keeps shrinking.",
    ],
  },
  {
    id: "shadow", name: "Shadow Match", genre: "Light & shadow", accent: "#f5c86b", icon: Contrast,
    tagline: "You move the lamp. The shadow obeys.",
    controls: "Drag lamp · LOCK button",
    tech: ["Canvas 2D", "Projective scaling", "Similarity scoring", "Pointer Events"],
    how: [
      "Shadow scale is inversely proportional to lamp distance — the same maths as a real projector.",
      "Lamp height maps to shadow offset, so two lamp axes control the two things the outline asks for.",
      "The match percentage is a weighted error over scale and offset; 80% is the lock-in threshold.",
    ],
  },
  {
    id: "wind", name: "Wind Rider", genre: "Gust gliding", accent: "#38bdf8", icon: Wind,
    tagline: "No steering. Catch gusts, dodge storms.",
    controls: "Hold to spread wings",
    tech: ["Canvas 2D", "Updraft zones", "Air resistance", "Procedural spawns"],
    how: [
      "One input — wings open or folded — changes your gravity; inside a gust it flips sign and lifts you.",
      "Air resistance is a velocity multiplier per second, which caps both climb and dive at readable speeds.",
      "Gust columns and storm clouds spawn on independent timers, so safe air is never guaranteed.",
    ],
  },
  {
    id: "night", name: "Night Shift", genre: "Rules flip", accent: "#818cf8", icon: SunMoon,
    tagline: "Every 10 seconds, day flips to night.",
    controls: "◀ ▶ · JUMP buttons",
    tech: ["Canvas 2D", "Gravity reversal", "Phase-solid platforms", "Colour blending"],
    how: [
      "One boolean — night — flips gravity, which platforms are solid, and which spikes are deadly, all at once.",
      "The sky crossfades by interpolating RGB triples, so dawn and dusk are the same code path.",
      "A short invulnerability window after each flip stops the fall itself from being the killer.",
    ],
  },
  {
    id: "reverse", name: "Reverse Runner", genre: "Race backwards", accent: "#7dd3fc", icon: Rewind,
    tagline: "Run it, rewind it, dodge your own ghost.",
    controls: "Tap to jump ×2",
    tech: ["Canvas 2D", "Replay recording", "VHS effects", "Interpolation"],
    how: [
      "Your outward run is sampled 20 times a second; the return leg replays it forwards, straight at you.",
      "Ghost collision uses the same stumble system as obstacles — jumping over yourself is a real strategy.",
      "The VHS look is layered: scanlines, a drifting tracking band, and red/cyan chromatic fringes.",
    ],
  },
  {
    id: "arrows", name: "Hit the Arrows", genre: "Archery", accent: "#e8a13a", icon: Target,
    tagline: "Aim, draw, loose — six levels, three difficulties.",
    controls: "Drag to aim · hold DRAW",
    tech: ["Canvas 2D", "Projectile physics", "Wind drift", "Ring scoring"],
    how: [
      "Arrows are true projectiles: gravity pulls them down, wind pushes them sideways, power sets launch speed.",
      "Scoring reads where the arrow crosses the target plane, graded by ring from 2 to a 10-point bullseye.",
      "Difficulty scales target size, wind strength and sway — and pays a bonus for choosing the hard life.",
    ],
  },
  {
    id: "shooter", name: "Vector Strike", genre: "Shooting", accent: "#4ade80", icon: Crosshair,
    tagline: "Wireframe waves. Hold fire, keep flying.",
    controls: "Drag to fly and fire",
    tech: ["Canvas 2D", "Vector rendering", "Wave spawning", "Particle explosions"],
    how: [
      "Everything is stroked polylines with a glow pass — the 1980 vector-monitor look, no sprites at all.",
      "Three enemy types: sine-drifting drones, flapping weavers, and armoured carriers with HP pips.",
      "Enemies lead their shots at your current position, so constant movement is the real armour.",
    ],
  },
  {
    id: "zombie", name: "Dead End", genre: "Zombie survival", accent: "#a3b86b", icon: Biohazard,
    tagline: "Last one standing. Survive the horde.",
    controls: "Drag to move · hold FIRE",
    tech: ["Canvas 2D", "Steering + separation", "Wave system", "Auto-aim"],
    how: [
      "Zombies steer toward you with a separation force, so the horde surrounds instead of stacking into one blob.",
      "Firing auto-aims at the nearest zombie — your job is positioning and reload timing, not crosshair work.",
      "Walkers, fast runners and tank brutes join across waves, with medkit drops to keep runs alive.",
    ],
  },
];

export function App() {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<GameId>("breaker");
  const [sound, setSound] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [playMode, setPlayMode] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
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

  /* Mobile play mode: lock page scroll so thumbs steer the game, not the
     page. Escape / the Lobby button exits; fullscreen is a bonus where
     the browser allows it (not iPhone Safari, hence the guard). */
  useEffect(() => {
    document.body.classList.toggle("arcade-locked", playMode);
    if (!playMode) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setPlayMode(false); };
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    window.addEventListener("keydown", onKey);
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("fullscreenchange", onFs);
      document.body.classList.remove("arcade-locked");
    };
  }, [playMode]);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await stageRef.current?.requestFullscreen();
    } catch { /* fullscreen unavailable — play mode still fills the screen */ }
  };

  const meta = GAMES.find((g) => g.id === selected) ?? GAMES[0]!;
  const best = bestByGame.get(selected)?.score ?? 0;

  const pick = (id: GameId) => {
    setSelected(id);
    // On phones, jump straight into the full-screen cabinet; on desktop
    // keep the lobby + stage page as it was.
    if (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 820) {
      setPlayMode(true);
    } else {
      requestAnimationFrame(() =>
        stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  const onScore = (score: number, detail: string) => record.mutate({ game: selected, score, detail });

  return (
    <div className="starfield min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-5xl px-3 pb-16 sm:px-4">
        {/* Marquee */}
        <header className="pt-6 text-center sm:pt-12">
          <div className="mb-3 flex items-center justify-center gap-2 text-[#fbbf24]">
            <Coins size={18} />
            <span className="text-xs font-bold tracking-[0.3em]">INSERT COIN · 24 CABINETS · NO QUARTERS NEEDED</span>
            <Coins size={18} />
          </div>
          <h1 className="font-display text-4xl font-black leading-tight sm:text-6xl">
            <span className="text-[#22d3ee]" style={{ textShadow: "0 0 32px #22d3ee88" }}>PLAYABLE</span>{" "}
            <span className="text-[#f471b5]" style={{ textShadow: "0 0 32px #f471b588" }}>ARCADE</span>
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-[15px] text-[#c9c6ee]">
            Twenty-four modern web games, built with Canvas, React and the Web Audio API — playable right here,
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
        <section aria-label="Choose a game" className="mt-7 grid grid-cols-2 gap-2.5 sm:mt-9 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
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
          className={playMode
            ? "arcade-play"
            : "mt-6 scroll-mt-4 rounded-[28px] border border-[#2c2c57] bg-[#10102a]/90 p-3 shadow-[0_24px_60px_rgba(0,0,0,0.5)] sm:p-6"}
          style={playMode ? undefined
            : { boxShadow: `0 24px 60px rgba(0,0,0,0.5), inset 0 0 0 1px ${meta.accent}33, 0 0 44px ${meta.accent}22` }}>
          {playMode ? (
            <div className="flex items-center gap-2 px-2 pt-2">
              <button type="button" onClick={() => setPlayMode(false)}
                className="inline-flex min-h-[48px] items-center gap-1.5 rounded-full border border-[#2c2c57] bg-[#14142e] px-4 text-sm font-bold">
                <X size={17} /> Lobby
              </button>
              <h2 className="font-display min-w-0 flex-1 truncate text-center text-base font-black sm:text-xl"
                style={{ color: meta.accent, textShadow: `0 0 18px ${meta.accent}77` }}>
                {meta.name}
              </h2>
              <button type="button" onClick={() => setSound((v) => !v)} aria-pressed={sound}
                aria-label={sound ? "Mute sound" : "Unmute sound"}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#2c2c57] bg-[#14142e]">
                {sound ? <Volume2 size={19} className="text-[#4ade80]" /> : <VolumeX size={19} className="text-[#9a97c3]" />}
              </button>
              {typeof document !== "undefined" && document.fullscreenEnabled && (
                <button type="button" onClick={toggleFullscreen}
                  aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#2c2c57] bg-[#14142e]">
                  {isFullscreen ? <Minimize2 size={19} /> : <Maximize2 size={19} />}
                </button>
              )}
            </div>
          ) : (
            <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="font-display text-2xl font-black sm:text-3xl" style={{ color: meta.accent, textShadow: `0 0 22px ${meta.accent}77` }}>
                  {meta.name}
                </h2>
                <p className="mt-1 text-sm text-[#c9c6ee]">{meta.tagline}</p>
              </div>
              <span className="flex items-center gap-2">
                <span className="rounded-full border border-[#2c2c57] bg-[#0d0d26] px-3 py-1.5 text-xs font-semibold text-[#c9c6ee]">
                  {meta.controls}
                </span>
                <button type="button" onClick={() => setPlayMode(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#2c2c57] bg-[#14142e] px-3.5 text-xs font-bold">
                  <Maximize2 size={15} /> Play full screen
                </button>
              </span>
            </div>
          )}

          <div className="arcade-game">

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
          {selected === "fold" && <PaperFold key="fold" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "thief" && <ColourThief key="thief" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "magnet" && <MagnetMaze key="magnet" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "tide" && <TideTurner key="tide" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "shadow" && <ShadowMatch key="shadow" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "wind" && <WindRider key="wind" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "night" && <NightShift key="night" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "reverse" && <ReverseRunner key="reverse" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "arrows" && <HitArrows key="arrows" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "shooter" && <VectorStrike key="shooter" accent={meta.accent} best={best} onScore={onScore} />}
          {selected === "zombie" && <DeadEnd key="zombie" accent={meta.accent} best={best} onScore={onScore} />}
          </div>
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
