import type {Side} from '../common.ts'

export const levels=['easy','normal','hard'] as const
export type Level=typeof levels[number]
// Games with numbered levels name their strategy. A strategy never has both.
export type Strength={level:Level;reversiId?:string;chessId?:string}
export type Opponent=Strength&{human:Side}
export const levelNames:Record<Level,string>={easy:'やさしい',normal:'ふつう',hard:'強い'}
