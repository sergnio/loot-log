import { sql } from 'drizzle-orm'
import { integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core'

// A "pin" = a place you visited + what you found there.
// All times are stored as UTC unix seconds; the UI shifts to Central on display.
export const pins = sqliteTable('pins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  lat: real('lat').notNull(),
  lng: real('lng').notNull(),
  // GPS accuracy in meters at capture time, if the browser reported it.
  accuracy: real('accuracy'),
  note: text('note').notNull(),
  // Free-text address as typed by the user. Optional.
  address: text('address'),
  // When the visit happened (user-editable). Stored as UTC.
  foundAt: integer('found_at', { mode: 'timestamp' }).notNull(),
  // When the row was inserted.
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .default(sql`(unixepoch())`),
})

export type Pin = typeof pins.$inferSelect
export type NewPin = typeof pins.$inferInsert
