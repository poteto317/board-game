import type {Entry, Player} from '../player/identity.ts'
import {failure, type Command, type Row} from '../roomHttp.ts'
import {isUnoKind, isUnoStateShape, unoExclusionSql} from './exclusion.ts'
export {isUnoKind}
import {isUnoEnabled} from './enabled.ts'
import {unoPrefix, validUnoEntry} from './result.ts'
import {
  createUno as createUnoRaw,
  joinUno as joinUnoRaw,
  unoRequest as unoRequestRaw,
  unoSnapshot as unoSnapshotRaw,
  type UnoRoom,
  type UnoSnapshot
} from './room.ts'

export function createUno(cmd: Command, id: string, profile?: Player, invited?: Player): UnoRoom | null {
  return isUnoEnabled() ? createUnoRaw(cmd, id, profile, invited) : null
}

export function joinUno(state: UnoRoom, id: string, profile: Player | undefined, now: number): void {
  if (!isUnoEnabled()) return
  joinUnoRaw(state, id, profile, now)
}

export function unoRequest(
  db: D1Database,
  row: Row,
  state: UnoRoom,
  cmd: Command,
  id: string,
  profile: Player | undefined,
  now: number
): Promise<Response> {
  return isUnoEnabled() ? unoRequestRaw(db, row, state, cmd, id, profile, now) : Promise.resolve(failure('missing', 404))
}

export function unoSnapshot(row: Row, state: UnoRoom, id: string): UnoSnapshot | null {
  return isUnoEnabled() ? unoSnapshotRaw(row, state, id) : null
}

export function isUnoRecordKey(key: string): boolean {
  return isUnoEnabled() && key.startsWith(unoPrefix)
}

export function validUnoRecordEntry(item: Entry): boolean {
  return isUnoEnabled() && validUnoEntry(item)
}

export function isUnoKindBlocked(kind: unknown): boolean {
  return !isUnoEnabled() && isUnoKind(kind)
}

export function isUnoSeatAllowed(kind: unknown): boolean {
  return isUnoEnabled() && kind === 'uno'
}

export const isUnoState = (state: unknown): state is UnoRoom => isUnoStateShape(state)

export function isUnoStateBlocked(state: unknown): boolean {
  return !isUnoEnabled() && isUnoState(state)
}

export function unoOngoingFilter(): string {
  return isUnoEnabled() ? '' : unoExclusionSql
}

export function unoHasCreateVersion(cmd: Command): boolean {
  return isUnoEnabled() && cmd.un === 1
}

export function unoHasRoomVersion(cmd: Command): boolean {
  return isUnoEnabled() && cmd.un === 1
}
