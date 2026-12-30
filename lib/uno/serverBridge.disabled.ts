import type {Entry, Player} from '../player/identity.ts'
import {failure, type Command, type Row} from '../roomHttp.ts'
import {isUnoKind, isUnoStateShape, unoExclusionSql} from './exclusion.ts'
export {isUnoKind}
import type {UnoRoom, UnoSnapshot} from './room.ts'

export const createUno: (cmd: Command, id: string, profile?: Player, invited?: Player) => UnoRoom | null = () => null
export const joinUno: (state: UnoRoom, id: string, profile: Player | undefined, now: number) => void = () => {}
export const unoRequest: (
  db: D1Database,
  row: Row,
  state: UnoRoom,
  cmd: Command,
  id: string,
  profile: Player | undefined,
  now: number
) => Promise<Response> = async () => failure('missing', 404)
export const unoSnapshot: (row: Row, state: UnoRoom, id: string) => UnoSnapshot | null = () => null
export const isUnoRecordKey: (key: string) => boolean = () => false
export const validUnoRecordEntry: (item: Entry) => boolean = () => false

export function isUnoKindBlocked(kind: unknown): boolean {
  return isUnoKind(kind)
}

export const isUnoSeatAllowed: (kind: unknown) => boolean = () => false

export const isUnoState = (state: unknown): state is UnoRoom => isUnoStateShape(state)

export function isUnoStateBlocked(state: unknown): boolean {
  return isUnoState(state)
}

export function unoOngoingFilter(): string {
  return unoExclusionSql
}

export const unoHasCreateVersion: (cmd: Command) => boolean = () => false
export const unoHasRoomVersion: (cmd: Command) => boolean = () => false
