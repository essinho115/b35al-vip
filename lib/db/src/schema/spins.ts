import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const spinsTable = pgTable(
  "spins",
  {
    id: serial("id").primaryKey(),
    gameId: text("game_id"),
    signalId: text("signal_id"),
    number: integer("number").notNull(),
    color: text("color").notNull(),
    parity: text("parity"),
    range: text("range"),
    source: text("source"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }),
    insertedAt: timestamp("inserted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("spins_game_id_uidx").on(table.gameId),
    uniqueIndex("spins_signal_id_uidx").on(table.signalId),
    index("spins_created_at_idx").on(table.createdAt),
    index("spins_color_idx").on(table.color),
    index("spins_number_created_at_idx").on(table.number, table.createdAt),
  ],
);

export const insertSpinSchema = createInsertSchema(spinsTable).omit({
  id: true,
  insertedAt: true,
});
export type InsertSpin = z.infer<typeof insertSpinSchema>;
export type Spin = typeof spinsTable.$inferSelect;
