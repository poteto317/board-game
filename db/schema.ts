import { sql } from 'drizzle-orm'
import { integer, sqliteTable, text, index, primaryKey, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const rooms = sqliteTable('rooms', {
  code: text('code').primaryKey(),
  host: text('host').notNull(),
  guest: text('guest'),
  // Spectator consent changes independently of gameplay and never extends a room's lifetime.
  audience: text('audience'),
  audienceKey: text('audience_key'),
  state: text('state').notNull(),
  revision: integer('revision').notNull(),
  expires: integer('expires').notNull(),
  // Only friend matches carry these IDs. A public code cannot claim a reserved seat.
  friendship: text('friendship'),
  invitation: text('invitation'),
}, table => [
  index('rooms_expiry').on(table.expires),
  uniqueIndex('rooms_audience_key').on(table.audienceKey),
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

// Only encrypted Web Push subscription data persists here. The endpoint
// digest is unique per browser profile, never a user-supplied account ID.
export const pushDevices = sqliteTable('push_devices', {
  id: text('id').primaryKey(),
  owner: text('owner').notNull(),
  address: text('address').notNull(),
  revision: text('revision').notNull(),
  requests: integer('requests').notNull(),
  invites: integer('invites').notNull(),
  updated: integer('updated').notNull(),
}, table => [index('push_devices_owner').on(table.owner,table.updated)])

// A reservation counts even when the request fails or the player deletes the image.
export const jigsawArt = sqliteTable('jigsaw_art', {
  owner: text('owner').notNull(),
  id: text('id').notNull(),
  created: integer('created').notNull(),
  subject: text('subject'),
  style: text('style'),
  state: text('state').notNull(),
  jpeg: text('jpeg'),
}, table => [
  primaryKey({columns:[table.owner,table.id]}),
  index('jigsaw_created').on(table.created,table.owner),
  index('jigsaw_owner_state').on(table.owner,table.state,table.created),
  index('jigsaw_cleanup').on(table.created).where(sql`${table.state}<>'ready'`),
])
