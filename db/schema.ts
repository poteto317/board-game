import { integer, sqliteTable, text, index } from 'drizzle-orm/sqlite-core'

export const rooms = sqliteTable('rooms', {
  code: text('code').primaryKey(),
  host: text('host').notNull(),
  guest: text('guest'),
  state: text('state').notNull(),
  revision: integer('revision').notNull(),
  expires: integer('expires').notNull(),
}, table => [index('rooms_expiry').on(table.expires)])

export const usage = sqliteTable('usage', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  expires: integer('expires').notNull(),
}, table => [index('usage_expiry').on(table.expires)])

