import type {Level} from '../cpu/level.ts'
import type {Mode, Summary} from '../results.ts'
import {isUnoEnabled} from './enabled.ts'
import {readUno as readUnoRaw, saveUno as saveUnoRaw} from './records.ts'
import {unoPrefix as unoPrefixRaw, unoSummary as unoSummaryRaw, type UnoResult} from './result.ts'
import type {Options as UnoOptions} from './room.ts'

export type {UnoResult}
export type UnoPanelKey = 'uno' | 'uno-cpu' | 'uno-learn' | 'un-friend'
export type UnconfirmedUno = {version: number; table: string; round: number; ply: number}

const emptySummary: Summary = {wins: 0, losses: 0, draws: 0, played: 0, rate: null}
const panelMap: Record<'menu' | 'cpu' | 'learn' | 'friend', UnoPanelKey> = {
  menu: 'uno',
  cpu: 'uno-cpu',
  learn: 'uno-learn',
  friend: 'un-friend'
}

export const unoEnabledFlag = isUnoEnabled()
export const unoPrefix = unoEnabledFlag ? unoPrefixRaw : ''
export const unoRequestFlag: Record<string, 1> = unoEnabledFlag ? {un: 1} : {}
export const unoGuestKeyPattern = unoEnabledFlag ? 'uno|' : ''
export const unoRoomTitles: Partial<Record<'uno', string>> = unoEnabledFlag ? {uno: 'UNO'} : {}
export const unoFriendInviteMap: Partial<Record<UnoPanelKey, 'uno'>> = unoEnabledFlag ? {'un-friend': 'uno'} : {}
export const unoScopeKind: 'uno' | null = unoEnabledFlag ? 'uno' : null

export function unoCreateFields(options: UnoOptions): Record<string, unknown> | null {
  return isUnoEnabled() ? {kind: 'uno', ...options} : null
}

export function unoPanelKey(kind: 'menu' | 'cpu' | 'learn' | 'friend'): UnoPanelKey | null {
  return isUnoEnabled() ? panelMap[kind] : null
}

export function isUnoGameKind(kind: unknown): kind is 'uno' {
  return isUnoEnabled() && kind === 'uno'
}

export function saveUno(result: UnoResult): boolean {
  return isUnoEnabled() ? saveUnoRaw(result) : false
}

export function readUno(mode?: Mode): UnoResult[] {
  return isUnoEnabled() ? readUnoRaw(mode) : []
}

export function unoSummary(rows: UnoResult[], level?: Level): Summary {
  return isUnoEnabled() ? unoSummaryRaw(rows, level) : emptySummary
}

export function unoRoomIsUno<T>(room: T): room is Extract<NonNullable<T>, {un: 1}> {
  return isUnoEnabled() && !!room && typeof room === 'object' && 'un' in room
}

export function unoPollResolved(
  u: UnconfirmedUno | null,
  next: {table?: string; version?: number; round?: number; view?: unknown},
  locked: boolean
): boolean {
  if (!isUnoEnabled() || !u || locked || !next || typeof next !== 'object' || !('un' in next) ||
    typeof next.version !== 'number' || typeof next.round !== 'number') return false
  const ply = next.view && typeof next.view === 'object' && 'ply' in next.view && typeof next.view.ply === 'number'
    ? next.view.ply : -1
  return next.table === u.table && next.version >= u.version &&
    (next.round > u.round || (next.round === u.round && ply >= u.ply))
}

export function unoPollInterval(snapshot: {view?: {turn?: number}; seat?: number} | null): number | null {
  if (!isUnoEnabled() || !snapshot || !('un' in snapshot)) return null
  return snapshot.view?.turn === snapshot.seat ? 2400 : 950
}
