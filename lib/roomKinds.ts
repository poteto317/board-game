import {titles} from './game.ts'

// Games with a room can include real-time games without registering them
// in the turn-based move, replay or lesson engines.
export const roomTitles={...titles,hockey:'エアホッケー',tag:'鬼ごっこ',speed:'スピード',memory:'神経衰弱',billiards:'ビリヤード',bowling:'ボウリング',uno:'UNO'} as const
export type RoomKind=keyof typeof roomTitles
export const roomKinds=Object.keys(roomTitles) as RoomKind[]
