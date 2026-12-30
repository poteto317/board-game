import type {Level} from '../cpu/level.ts'
import type {Mode, Summary} from '../results.ts'
import type {UnoResult} from './result.ts'
import type {Options as UnoOptions} from './room.ts'

export type {UnoResult}
export type UnoPanelKey = 'uno' | 'uno-cpu' | 'uno-learn' | 'un-friend'
export type UnconfirmedUno = {version: number; table: string; round: number; ply: number}

const emptySummary: Summary = {wins: 0, losses: 0, draws: 0, played: 0, rate: null}

export const unoEnabledFlag = false
export const unoPrefix = ''
export const unoRequestFlag: Record<string, 1> = {}
export const unoGuestKeyPattern = ''
export const unoRoomTitles: Partial<Record<'uno', string>> = {}
export const unoFriendInviteMap: Partial<Record<UnoPanelKey, 'uno'>> = {}
export const unoScopeKind: 'uno' | null = null

export const unoCreateFields: (options: UnoOptions) => Record<string, unknown> | null = () => null
export const unoPanelKey: (kind: 'menu' | 'cpu' | 'learn' | 'friend') => UnoPanelKey | null = () => null
export const isUnoGameKind: (kind: unknown) => kind is 'uno' = (kind: unknown): kind is 'uno' => { void kind; return false }
export const saveUno: (result: UnoResult) => boolean = () => false
export const readUno: (mode?: Mode) => UnoResult[] = () => []
export const unoSummary: (rows: UnoResult[], level?: Level) => Summary = () => emptySummary
export const unoRoomIsUno = <T,>(room: T): room is Extract<NonNullable<T>, {un: 1}> => { void room; return false }
export const unoPollResolved: (
  u: UnconfirmedUno | null,
  next: {table?: string; version?: number; round?: number; view?: unknown},
  locked: boolean
) => boolean = () => false
export const unoPollInterval: (snapshot: {view?: {turn?: number}; seat?: number} | null) => number | null = () => null
