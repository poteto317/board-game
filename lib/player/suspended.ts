import {games,initial,play,type Kind,type Position} from '../game.ts'
import {matchesDecision} from '../cpu/decision.ts'
import type {Opponent} from '../cpu/level.ts'
import {isOpponent} from '../cpu/opponent.ts'
import {goSizes,type GoSize} from '../go.ts'
import type {Local} from '../local.ts'
import type {Line} from '../replay.ts'
import {afterMove,checkpoint,coachKey,validCheckpoint,type Coach,type SavedCoach} from '../coach/session.ts'

type Packed={
  kind:Kind;size?:GoSize;id:string;line:Line;offsets:number[]
  cpu?:Opponent;practice?:boolean;updated?:number;coach?:SavedCoach
}

export const suspendedKey=(key:string)=>/^banbiyori-(?:local-v1|(?:cpu|practice|coach)-v1-(?:reversi|chess|gomoku|go|shogi))$/.test(key)

// Rebuild the undo window from the line on load. Repeatedly uploading
// every previous position would make long games grow quadratically.
export function packGame(game:Local){
  const {pos,id,line,offsets,cpu,practice,updated}=game
  return JSON.stringify({kind:pos.kind,size:pos.go?.n,id,line,offsets,cpu,practice,updated,coach:checkpoint(game.coach)})
}
export function validSave(key:string,data:Packed){
  if(!data||!games.includes(data.kind)||!data.id||!/^[a-f0-9]{32}$/.test(data.id)||
    (data.kind==='go'?!goSizes.some(s=>s===data.size):data.size!==undefined))return false
  const {kind,line,offsets,cpu,practice,coach}=data
  if(cpu!==undefined&&!isOpponent(cpu,kind)||practice!==undefined&&(practice!==true||!cpu))return false
  if(coach!==undefined&&(!practice||!validCheckpoint(kind,coach)))return false
  const expected=coach?coachKey(kind):cpu?'banbiyori-'+(practice?'practice':'cpu')+'-v1-'+kind:'banbiyori-local-v1'
  return expected===key&&line?.version===1&&Array.isArray(line.steps)&&line.steps.length<=10000&&
    (practice&&!coach?line.start?.kind===kind:line.start===undefined)&&
    (!coach?.paused||line.steps.length>0)&&
    (!coach?.method||matchesDecision(kind,line.steps.at(-1)!,coach.method,line.steps.length-1,line.steps.at(-2)?.control==='pass'))&&
    Array.isArray(offsets)&&offsets.length<=100&&offsets.every((i,n)=>
      Number.isSafeInteger(i)&&i>=0&&i<line.steps.length&&(!n||i>offsets[n-1]))
}

export function unpackGame(key:string,raw:string):Local|null{
  try{
    const data:Packed=JSON.parse(raw)
    if(!validSave(key,data))return null
    const {kind,size,id,line,offsets,cpu,practice,updated}=data
    let pos=line.start??initial(kind,size)
    const history:Position[]=[]
    let coach:Coach|undefined=data.coach?{}:undefined
    for(const [i,step] of line.steps.entries()){
      if(offsets[history.length]===i)history.push(pos)
      const actor=step.by??pos.turn
      if(data.coach&&step.by!==undefined&&(!pos.go?.review||step.by!==cpu!.human))return null
      const next=play(pos,step,actor)
      if(data.coach?.paused&&i===line.steps.length-1){
        coach=afterMove(pos,next,step,actor,cpu!.human,data.coach.method,data.coach.reply)
        if(!coach.note)return null
      }
      pos=next
    }
    if(pos.outcome||pos.kind!==kind||!Array.isArray(pos.cells)||history.length!==offsets.length)return null
    return {id,pos,line,history,offsets,cpu,practice,updated,...(coach?{coach}:{})}
  }catch{return null}
}
