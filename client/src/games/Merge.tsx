import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flag, RotateCcw } from "lucide-react";
import { sfx, type GameProps } from "./shared";
import { Hud, Overlay, PadButton } from "./ui";

type Board = number[][];
const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  2: { bg: "#ffe5ec", fg: "#c2437b" },
  4: { bg: "#ffc2d4", fg: "#a4133c" },
  8: { bg: "#ffcf9f", fg: "#9a4a00" },
  16: { bg: "#fdffb6", fg: "#7a6a00" },
  32: { bg: "#caffbf", fg: "#1e6b34" },
  64: { bg: "#9bf6ff", fg: "#0b5e6b" },
  128: { bg: "#a0c4ff", fg: "#1d4e89" },
  256: { bg: "#bdb2ff", fg: "#4a2d8f" },
  512: { bg: "#ffc6ff", fg: "#8f2d8f" },
  1024: { bg: "#ffadad", fg: "#8f1d2c" },
  2048: { bg: "linear-gradient(135deg,#ffd166,#ff8fab)", fg: "#6b2137" },
};

const emptyBoard = (): Board => Array.from({ length: 4 }, () => [0, 0, 0, 0]);

function spawn(board: Board): Board {
  const free: [number, number][] = [];
  board.forEach((row, y) => row.forEach((v, x) => { if (v === 0) free.push([x, y]); }));
  if (free.length === 0) return board;
  const pick = free[Math.floor(Math.random() * free.length)];
  if (!pick) return board;
  const next = board.map((r) => [...r]);
  const row = next[pick[1]];
  if (row) row[pick[0]] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRow(row: number[]): { row: number[]; gained: number; merged: number } {
  const vals = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0, merged = 0;
  for (let i = 0; i < vals.length; i++) {
    const v = vals[i] ?? 0;
    if (v !== 0 && v === vals[i + 1]) {
      out.push(v * 2); gained += v * 2; merged = Math.max(merged, v * 2); i++;
    } else out.push(v);
  }
  while (out.length < 4) out.push(0);
  return { row: out, gained, merged };
}

const transpose = (b: Board): Board => b[0]!.map((_, x) => b.map((row) => row[x] ?? 0));

function moveBoard(board: Board, dir: "left" | "right" | "up" | "down") {
  let work = dir === "up" || dir === "down" ? transpose(board) : board.map((r) => [...r]);
  let gained = 0, merged = 0;
  work = work.map((row) => {
    const input = dir === "right" || dir === "down" ? [...row].reverse() : row;
    const res = slideRow(input);
    gained += res.gained; merged = Math.max(merged, res.merged);
    return dir === "right" || dir === "down" ? [...res.row].reverse() : res.row;
  });
  const result = dir === "up" || dir === "down" ? transpose(work) : work;
  const changed = result.some((row, y) => row.some((v, x) => v !== board[y]?.[x]));
  return { board: result, gained, merged, changed };
}

function hasMoves(board: Board): boolean {
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
    const v = board[y]?.[x] ?? 0;
    if (v === 0) return true;
    if (board[y]?.[x + 1] === v || board[y + 1]?.[x] === v) return true;
  }
  return false;
}

export function Merge({ accent, best, onScore }: GameProps) {
  const [board, setBoard] = useState<Board>(() => spawn(spawn(emptyBoard())));
  const [score, setScore] = useState(0);
  const [phase, setPhase] = useState<"playing" | "over" | "won">("playing");
  const [keepGoing, setKeepGoing] = useState(false);
  const reported = useRef(false);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const stateRef = useRef({ board, score, phase, keepGoing });
  stateRef.current = { board, score, phase, keepGoing };
  const maxTile = Math.max(0, ...board.flat());

  const finish = useCallback((finalScore: number, detail: string) => {
    if (!reported.current && finalScore > 0) {
      reported.current = true;
      onScore(finalScore, detail);
    }
  }, [onScore]);

  const newGame = useCallback(() => {
    setBoard(spawn(spawn(emptyBoard())));
    setScore(0); setPhase("playing"); setKeepGoing(false);
    reported.current = false;
  }, []);

  const doMove = useCallback((dir: "left" | "right" | "up" | "down") => {
    const s = stateRef.current;
    if (s.phase !== "playing") return;
    const res = moveBoard(s.board, dir);
    if (!res.changed) return;
    const next = spawn(res.board);
    const nextScore = s.score + res.gained;
    setBoard(next); setScore(nextScore);
    if (res.merged > 0) sfx.merge(res.merged); else sfx.move();
    const top = Math.max(0, ...next.flat());
    if (top >= 2048 && !s.keepGoing) {
      setPhase("won"); sfx.win();
      finish(nextScore, "Reached the 2048 tile");
    } else if (!hasMoves(next)) {
      setPhase("over"); sfx.over();
      finish(nextScore, `Top tile ${top}`);
    }
  }, [finish]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const map: Record<string, "left" | "right" | "up" | "down"> = {
        ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down",
        a: "left", d: "right", w: "up", s: "down",
      };
      const dir = map[e.key];
      if (dir) { e.preventDefault(); doMove(dir); }
    };
    window.addEventListener("keydown", down);
    return () => window.removeEventListener("keydown", down);
  }, [doMove]);

  return (
    <div className="game-root flex flex-col gap-3">
      <Hud theme="pastel" items={[
        { label: "SCORE", value: score, color: "#db2777" },
        { label: "TOP TILE", value: maxTile || "—" },
        { label: "BEST", value: Math.max(best, score), color: "#d97706" },
      ]} />
      <div className="game-frame relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[32px] border-2 border-[#fbcfe8] bg-gradient-to-br from-[#fff7ed] via-[#fdf2f8] to-[#eef2ff] p-3 shadow-[0_10px_30px_rgba(244,114,182,0.25)]"
        onPointerDown={(e) => { touchStart.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          // Fire as soon as the swipe is clear (18px) instead of waiting for
          // release; clearing the start makes it one move per swipe.
          const t = touchStart.current;
          if (!t) return;
          const dx = e.clientX - t.x, dy = e.clientY - t.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
          touchStart.current = null;
          if (Math.abs(dx) > Math.abs(dy)) doMove(dx > 0 ? "right" : "left");
          else doMove(dy > 0 ? "down" : "up");
        }}
        onPointerUp={() => { touchStart.current = null; }}
        onPointerCancel={() => { touchStart.current = null; }}
        style={{ touchAction: "none" }}>
        <div className="grid grid-cols-4 gap-2.5" role="grid" aria-label="Merge 2048 board">
          {board.flatMap((row, y) => row.map((v, x) => {
            const c = TILE_COLORS[v] ?? (v > 2048 ? { bg: "linear-gradient(135deg,#f9a8d4,#c084fc)", fg: "#581c87" } : null);
            return (
              <div key={`${x}-${y}`} role="gridcell" aria-label={v ? `Tile ${v}` : "Empty cell"}
                className="pop-in flex aspect-square items-center justify-center rounded-[22px] font-soft font-bold"
                style={{
                  background: c?.bg ?? "rgba(255,255,255,0.55)",
                  color: c?.fg ?? "transparent",
                  fontSize: v >= 1000 ? "clamp(18px,5.4vw,28px)" : v >= 100 ? "clamp(22px,6.4vw,34px)" : "clamp(26px,7.4vw,40px)",
                  boxShadow: v > 0
                    ? "inset 0 3px 0 rgba(255,255,255,0.75), inset 0 -4px 0 rgba(0,0,0,0.06), 0 4px 10px rgba(219,39,119,0.14)"
                    : "inset 0 2px 6px rgba(219,39,119,0.08)",
                }}>
                {v || ""}
              </div>
            );
          }))}
        </div>
        {phase === "over" && <Overlay theme="pastel" accent={accent} title="NO MOVES LEFT" sub={`Score ${score} with a top tile of ${maxTile}.`} actionLabel="Play again" onAction={newGame} />}
        {phase === "won" && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#fff7ed]/88 px-6 text-center backdrop-blur-[2px]">
            <p className="font-soft text-5xl font-bold text-[#d97706]">2048!</p>
            <p className="max-w-xs font-soft text-sm font-semibold text-[#8a6d8f]">You built the golden tile with {score} points. Keep going for 4096, or start fresh.</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setKeepGoing(true); setPhase("playing"); reported.current = false; }}
                className="rounded-full px-5 py-3 font-soft text-base font-bold text-white shadow-[0_6px_16px_rgba(244,114,182,0.45)]" style={{ background: "linear-gradient(135deg,#f9a8d4,#c084fc)" }}>Keep going</button>
              <button type="button" onClick={newGame}
                className="rounded-full border-2 border-[#fbcfe8] bg-white px-5 py-3 font-soft text-base font-bold text-[#9d4edd]">New game</button>
            </div>
          </div>
        )}
      </div>
      <div className="game-pads mx-auto grid w-full max-w-[300px] grid-cols-3 gap-2">
        <span />
        <PadButton theme="pastel" label="Slide up" onPress={() => doMove("up")}><ChevronUp size={26} /></PadButton>
        <span />
        <PadButton theme="pastel" label="Slide left" onPress={() => doMove("left")}><ChevronLeft size={26} /></PadButton>
        <PadButton theme="pastel" label="Slide down" onPress={() => doMove("down")}><ChevronDown size={26} /></PadButton>
        <PadButton theme="pastel" label="Slide right" onPress={() => doMove("right")}><ChevronRight size={26} /></PadButton>
      </div>
      <div className="game-extra flex items-center justify-center gap-2">
        <button type="button" onClick={newGame} className="inline-flex items-center gap-2 rounded-full border-2 border-[#fbcfe8] bg-[#fdf2f8] px-5 py-2 font-soft text-sm font-bold text-[#9d4edd] shadow-[0_3px_0_#fbcfe8]">
          <RotateCcw size={15} /> New game
        </button>
        {phase === "playing" && score > 0 && (
          <button type="button" onClick={() => { finish(score, `Top tile ${maxTile}`); newGame(); }}
            className="inline-flex items-center gap-2 rounded-full border-2 border-[#fbcfe8] bg-[#fdf2f8] px-5 py-2 font-soft text-sm font-bold text-[#9d4edd] shadow-[0_3px_0_#fbcfe8]">
            <Flag size={15} /> Bank score &amp; restart
          </button>
        )}
      </div>
      <p className="game-hint text-center font-soft text-sm font-semibold text-[#c084a8]">Swipe the board, use the pad, or arrow / WASD keys. Matching tiles merge and double.</p>
    </div>
  );
}
