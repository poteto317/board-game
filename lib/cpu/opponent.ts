import {levels,levelNames,type Strength,type Opponent} from './level.ts'
import {isProfile,reversiName} from './reversiLevels.ts'

export function isStrength(value:unknown,kind?:string):value is Strength{
  const cpu=value as Strength|undefined
  return !!cpu&&levels.includes(cpu.level)&&(cpu.reversiId===undefined||
    (kind==='reversi'&&isProfile(cpu.reversiId,cpu.level)))
}

export function isOpponent(value:unknown,kind?:string):value is Opponent{
  const cpu=value as Opponent
  return isStrength(cpu,kind)&&(cpu.human===0||cpu.human===1)
}

export function strengthOf({level,reversiId}:Strength):Strength{
  return reversiId?{level,reversiId}:{level}
}

export function strengthKey(cpu:Partial<Strength>){
  return cpu.reversiId??cpu.level
}

export function strengthName(kind:string,cpu:Partial<Strength>){
  if(!cpu.level)return ''
  return kind==='reversi'?reversiName(cpu):levelNames[cpu.level]
}
