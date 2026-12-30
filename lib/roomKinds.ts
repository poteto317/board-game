import {titles} from './game.ts'
import {unoRoomTitles} from './uno/clientBridge.ts'

// Games with a room can include real-time games without registering them
// in the turn-based move, replay or lesson engines.
export const publicRoomTitles={...titles,hockey:'エアホッケー',tag:'鬼ごっこ',speed:'スピード',memory:'神経衰弱',billiards:'ビリヤード',bowling:'ボウリング'} as const
export type RoomKind=keyof typeof publicRoomTitles|'uno'
export const roomTitles:Partial<Record<RoomKind,string>>={...publicRoomTitles,...unoRoomTitles}
export const roomKinds=Object.keys(roomTitles) as RoomKind[]
export function isEnabledRoomKind(kind:unknown):kind is RoomKind{
  return typeof kind==='string'&&Object.prototype.hasOwnProperty.call(roomTitles,kind)
}
