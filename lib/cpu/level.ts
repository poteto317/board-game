import type {Side} from '../common.ts'

export const levels=['easy','normal','hard'] as const
export type Level=typeof levels[number]
// Games with numbered levels name their strategy in a field of their own.
// A strength never has more than one of them.
export const strategyFields=['reversiId','chessId','gomokuId','goId'] as const
export type Strength={level:Level}&Partial<Record<typeof strategyFields[number],string>>
export type Opponent=Strength&{human:Side}
export const levelNames:Record<Level,string>={easy:'やさしい',normal:'ふつう',hard:'強い'}
