# Playable Arcade

A playable arcade of 13 web games you can play right in the browser, with saved high scores.

Built with plain web tech — HTML, CSS, JavaScript/TypeScript and HTML5 Canvas, with a ~60fps game loop, Web Audio synthesized sound (with a mute toggle), and keyboard / mouse / touch input. Each cabinet has an “Under the hood” panel explaining how that game works.

## Games

| Game | Style | How it plays |
| --- | --- | --- |
| Neon Breaker | Pixel-art retro | Brick breaker across 3 levels |
| Blockfall | Minimalist flat | Falling blocks, ghost piece, next-piece preview |
| Snake Circuit | Monochrome Nokia LCD | The classic snake, with touch controls |
| Merge 2048 | Pastel candy | Slide and merge tiles |
| Void Runner | Neon | Double-jump endless runner |
| Echo Maze | Ink / monochrome | The maze is invisible — sonar pulses flash the walls |
| Orbit Dodge | Minimalist space | Slingshot around gravity wells to collect stars |
| Lantern Keeper | Hand-drawn watercolour | Your light is always shrinking — collect fireflies to stay lit |
| Mirror Twin | Black-and-white ink | One input, two mirrored bodies — both have to survive |
| Ink Split | Doodle on notebook paper | Split your blob to slip through gaps; splitting costs ink |
| Glitch Runner | Pixel art with CRT scanlines | Gravity flips, swapped controls, screen tears |
| Sound Surfer | Neon synthwave | 112 BPM beat — the terrain is generated from the beat |
| Time Ghost | Soft pastel | Race the track, then race your own ghost from the last run |

The neon lobby ties the cabinets together; each game’s HUD, start / game-over overlay and buttons are dressed in that game’s own style. Gameplay, controls and sounds are unchanged across the styles.

## Scores

Scores are saved server-side in SQLite via Drizzle (`server/src/schema.ts`, migrations in `drizzle/`). The server actions in `server/src/actions.ts` are:

- `listScores` — best score per game plus the most recent finished runs
- `recordScore` — save a finished run and report whether it is a new best
- `clearScores` — delete every saved score and run

## Tech

- React 19 + TypeScript
- Bun
- Tailwind CSS
- Drizzle ORM + SQLite
- HTML5 Canvas, Web Audio API

## Running it

This is a Muse TypeScript space (`space.json`, runtime `typescript`). It runs in the Muse runtime, which provides the `@hatch/space-sdk` server/client bridge and the SQLite database — it is not a standalone Vite app, so `bun install && bun run build` on its own will not reproduce the hosted space without that runtime.

## Project layout

```
client/          React client (entry: client/index.html, src/main.tsx)
client/src/games/  One component per game, plus shared helpers (shared.ts, ui.tsx)
server/src/      Server actions (actions.ts) and score schema (schema.ts)
drizzle/         SQLite migrations for the scores table
space.json       Space metadata (slug: playable-arcade)
```

## License

No license file is included yet — add one before accepting outside contributions.
