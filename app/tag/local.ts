import type {Level} from '../../lib/cpu/level.ts'
import {newResultId,type Finish} from '../../lib/results.ts'
import {actorIds,hz,type ActorId,type Options} from '../../lib/tag/catalog.ts'
import {brain,think} from '../../lib/tag/cpu.ts'
import {createMatch,initialIt,step,type Match} from '../../lib/tag/match.ts'
import type {Input} from '../../lib/tag/motion.ts'

export type Engine={
  initial:Match;seat:number;level:Level|'online';names:string[]
  frame:(input:Input,elapsed:number,now:number)=>Match
  release?:()=>void;finish:()=>Finish|undefined
}
export type Setup={actor:ActorId;players:number;level:Level;options:Options}

export function local({actor,players,level,options}:Setup):Engine{
  const bag=actorIds.filter(id=>id!==actor)
  const choices=[actor]
  while(choices.length<players)choices.push(...bag.splice(Math.floor(Math.random()*bag.length),1))
  const m=createMatch(options,choices,initialIt(players)),bots=choices.map(()=>brain())
  let lag=0,end:Finish|undefined
  return {
    initial:m,seat:0,level,names:choices.map((_,i)=>i?'CPU '+i:'あなた'),
    frame(input,elapsed){
      lag+=elapsed*hz
      while(lag>=1&&m.tick<m.limit){
        step(m,bots.map((bot,i)=>i?think(bot,m,i,level):input))
        lag--
      }
      if(m.tick===m.limit&&!end)end={id:newResultId(),at:Date.now()}
      return m
    },
    finish:()=>end
  }
}
