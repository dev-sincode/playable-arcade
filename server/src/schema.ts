import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const GAMES = [
  "breaker", "blockfall", "snake", "merge", "runner",
  "echo", "orbit", "lantern", "mirror", "ink", "glitch", "surfer", "ghost",
] as const;
export type GameId = (typeof GAMES)[number];

export const scores = sqliteTable("scores", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  game: text("game", { enum: GAMES }).notNull(),
  score: integer("score").notNull(),
  detail: text("detail").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
