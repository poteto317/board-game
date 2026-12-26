import { integer, sqliteTable, text, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const rooms = sqliteTable('rooms', {
  code: text('code').primaryKey(),
  host: text('host').notNull(),
  guest: text('guest'),
  state: text('state').notNull(),
  revision: integer('revision').notNull(),
  expires: integer('expires').notNull(),
  // Only friend matches carry these IDs. A public code cannot claim a reserved seat.
  friendship: text('friendship'),
  invitation: text('invitation'),
}, table => [
  index('rooms_expiry').on(table.expires),
  index('rooms_friendship').on(table.friendship),
  uniqueIndex('rooms_invitation').on(table.invitation),
])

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

// A pair has one request (or friendship), even if both players add each
// other at the same time. A new request gets a new ID after removal.
export const friendships = sqliteTable('friendships', {
  id: text('id').primaryKey(),
  a: text('a').notNull(),
  b: text('b').notNull(),
  sender: text('sender').notNull(),
  accepted: integer('accepted').notNull(),
  created: integer('created').notNull(),
}, table => [
  uniqueIndex('friendships_pair').on(table.a, table.b),
  index('friendships_b').on(table.b),
])
