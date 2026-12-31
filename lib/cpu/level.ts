import type {Side} from '../common.ts'

export const levels=['easy','normal','hard'] as const
export type Level=typeof levels[number]
export type Strength={level:Level;reversiId?:string}
export type Opponent=Strength&{human:Side}
export const levelNames:Record<Level,string>={easy:'やさしい',normal:'ふつう',hard:'強い'}

export function isOpponent(value:unknown):value is Opponent{
  const cpu=value as Opponent|undefined
  return !!cpu&&levels.includes(cpu.level)&&(cpu.human===0||cpu.human===1)
}
