import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { desc, eq, max } from "drizzle-orm";
import * as schema from "./schema";

const gameEnum = z.enum(schema.GAMES);

const scoreRow = z.object({
  id: z.number(),
  game: gameEnum,
  score: z.number(),
  detail: z.string(),
  created_at: z.string(),
});

export const Actions = {
  listScores: defineAction({
    description:
      "Returns the best score for each arcade game plus the most recent finished runs.",
    request: z.object({}),
    response: z.object({
      best: z.array(z.object({ game: gameEnum, score: z.number(), plays: z.number() })),
      recent: z.array(scoreRow),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.scores).orderBy(desc(schema.scores.id));
      const best = schema.GAMES.map((game) => {
        const mine = rows.filter((r) => r.game === game);
        return {
          game,
          score: mine.reduce((m, r) => Math.max(m, r.score), 0),
          plays: mine.length,
        };
      });
      return {
        best,
        recent: rows.slice(0, 12).map((r) => ({
          id: r.id,
          game: r.game,
          score: r.score,
          detail: r.detail,
          created_at: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  recordScore: defineAction({
    description: "Saves a finished run's score for one arcade game and reports whether it is a new best.",
    request: z.object({
      game: gameEnum,
      score: z.number().int().min(0).max(10_000_000),
      detail: z.string().max(80).default(""),
    }),
    response: z.object({ id: z.number(), best: z.number(), isBest: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [prev] = await db
        .select({ value: max(schema.scores.score) })
        .from(schema.scores)
        .where(eq(schema.scores.game, args.game));
      const previousBest = prev?.value ?? 0;
      const [inserted] = await db
        .insert(schema.scores)
        .values({ game: args.game, score: args.score, detail: args.detail })
        .returning();
      if (!inserted) throw new Error("recordScore: insert returned no rows");
      ctx.invalidateQueries();
      return {
        id: inserted.id,
        best: Math.max(previousBest, args.score),
        isBest: args.score > previousBest && previousBest > 0 ? true : args.score > 0 && previousBest === 0,
      };
    },
  }),

  clearScores: defineAction({
    description: "Deletes every saved arcade score and run.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.scores);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
