import { integer, sqliteTable, text, index, primaryKey } from 'drizzle-orm/sqlite-core'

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

// Authentication comes from the Sites gateway. Never store email or full name.
export const players = sqliteTable('players', {
  owner: text('owner').primaryKey(),
  tag: text('tag').notNull().unique(),
  name: text('name').notNull(),
})

export const playerRecords = sqliteTable('player_records', {
  owner: text('owner').notNull(),
  key: text('key').notNull(),
  value: text('value'),
  revision: integer('revision').notNull(),
}, table => [primaryKey({columns:[table.owner,table.key]})])
