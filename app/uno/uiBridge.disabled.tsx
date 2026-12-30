import type {ReactNode} from 'react'
import type {Options as UnoOptions} from '../../lib/uno/room'
import type {UnoResult} from '../../lib/uno/result'
import type {RoomKind} from '../../lib/roomKinds'
import type {GameSound} from '../sound'
import type {Table} from '../useFriends'
import type {Panel} from '../useTable'
import type {UnoPanel} from './Uno'
import type {LiveUno} from '../roomClient'

export const unoRecordHelpSuffix = ''
export const unoRecordNote = ''
export const unoFriendExitPrompt = ''
export const unoResultLabel = ''
export const unoResultsGridClass = ''

export const UnoCard: (props: {disabled: boolean; open: () => void}) => ReactNode = () => null
export const UnoOnline: (props: {room: LiveUno; t: Table; sound: GameSound; blocked: boolean; signedIn: boolean}) => ReactNode = () => null
export const renderUnoArt: (kind: RoomKind) => ReactNode = () => null
export const renderUnoPast: (record: UnoResult, key: string) => ReactNode = () => null
export const UnoHelpSection: () => ReactNode = () => null
export const UnoSoloEntry: (props: {open: () => void}) => ReactNode = () => null
export const UnoTutorialCourse: (props: {open: () => void}) => ReactNode = () => null
export const UnoFriendFields: (props: {selected?: RoomKind; disabled: boolean; settings: UnoOptions; change: (next: UnoOptions) => void}) => ReactNode = () => null
export const isUnoPanelName: (panel: unknown) => panel is UnoPanel = (panel: unknown): panel is UnoPanel => { void panel; return false }
export const UnoPanelView: (props: {panel: Panel; t: Table; sound: GameSound; blocked: boolean}) => ReactNode = () => null
