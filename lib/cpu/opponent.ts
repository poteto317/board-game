import {levels,levelNames,strategyFields,type Strength,type Opponent} from './level.ts'
import {isChessProfile} from './chessLevels.ts'
import {isGomokuProfile} from './gomokuLevels.ts'
import {isGoProfile} from './goLevels.ts'
import {ladderOf} from './ladder.ts'
import {isProfile} from './reversiLevels.ts'

export function isStrength(value:unknown,kind?:string):value is Strength{
  const cpu=value as Strength|undefined
  return !!cpu&&levels.includes(cpu.level)&&
    (cpu.reversiId===undefined||kind==='reversi'&&isProfile(cpu.reversiId,cpu.level))&&
    (cpu.chessId===undefined||kind==='chess'&&isChessProfile(cpu.chessId,cpu.level))&&
    (cpu.gomokuId===undefined||kind==='gomoku'&&isGomokuProfile(cpu.gomokuId,cpu.level))&&
    (cpu.goId===undefined||kind==='go'&&isGoProfile(cpu.goId,cpu.level))
}

export function isOpponent(value:unknown,kind?:string):value is Opponent{
  const cpu=value as Opponent
  return isStrength(cpu,kind)&&(cpu.human===0||cpu.human===1)
}

export function strengthOf(cpu:Strength):Strength{
  const field=strategyFields.find(f=>cpu[f])
  return {level:cpu.level,...(field?{[field]:cpu[field]}:{})}
}

// Only the original three CPUs have no ID of their own.
export function strategyId(cpu:Partial<Strength>){
  return strategyFields.map(f=>cpu[f]).find(id=>id!=null)
}

export function strengthKey(cpu:Partial<Strength>){
  return strategyId(cpu)??cpu.level
}

export function strengthName(kind:string,cpu:Partial<Strength>){
  if(!cpu.level)return ''
  return ladderOf(kind)?.name(cpu)??levelNames[cpu.level]
}
