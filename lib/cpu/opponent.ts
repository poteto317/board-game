import {levels,levelNames,type Strength,type Opponent} from './level.ts'
import {isChessProfile} from './chessLevels.ts'
import {ladderOf} from './ladder.ts'
import {isProfile} from './reversiLevels.ts'

export function isStrength(value:unknown,kind?:string):value is Strength{
  const cpu=value as Strength|undefined
  return !!cpu&&levels.includes(cpu.level)&&
    (cpu.reversiId===undefined||kind==='reversi'&&isProfile(cpu.reversiId,cpu.level))&&
    (cpu.chessId===undefined||kind==='chess'&&isChessProfile(cpu.chessId,cpu.level))
}

export function isOpponent(value:unknown,kind?:string):value is Opponent{
  const cpu=value as Opponent
  return isStrength(cpu,kind)&&(cpu.human===0||cpu.human===1)
}

export function strengthOf({level,reversiId,chessId}:Strength):Strength{
  return {level,...(reversiId?{reversiId}:{}),...(chessId?{chessId}:{})}
}

// Only the original three CPUs have no ID of their own.
export function strategyId(cpu:Partial<Strength>){
  return cpu.reversiId??cpu.chessId
}

export function strengthKey(cpu:Partial<Strength>){
  return strategyId(cpu)??cpu.level
}

export function strengthName(kind:string,cpu:Partial<Strength>){
  if(!cpu.level)return ''
  return ladderOf(kind)?.name(cpu)??levelNames[cpu.level]
}
