import {games,initial,play,type Kind,type Position} from '../game.ts'
import {isOpponent,type Opponent} from '../cpu/level.ts'
import {goSizes,type GoSize} from '../go.ts'
import type {Local} from '../local.ts'
import type {Line} from '../replay.ts'

type Packed={
  kind:Kind;size?:GoSize;id:string;line:Line;offsets:number[]
  cpu?:Opponent;practice?:boolean;updated?:number
}

export const suspendedKey=(key:string)=>/^banbiyori-(?:local-v1|(?:cpu|practice)-v1-(?:reversi|chess|gomoku|go|shogi))$/.test(key)

// Rebuild the undo window from the line on load. Repeatedly uploading
// every previous position would make long games grow quadratically.
export function packGame(game:Local){
  const {pos,id,line,offsets,cpu,practice,updated}=game
  return JSON.stringify({kind:pos.kind,size:pos.go?.n,id,line,offsets,cpu,practice,updated})
}
export function validSave(key:string,data:Packed){
  if(!data||!games.includes(data.kind)||!data.id||!/^[a-f0-9]{32}$/.test(data.id)||
    (data.kind==='go'?!goSizes.some(s=>s===data.size):data.size!==undefined))return false
  const {kind,line,offsets,cpu,practice}=data
  if(cpu!==undefined&&!isOpponent(cpu)||practice!==undefined&&(practice!==true||!cpu))return false
  const expected=cpu?'banbiyori-'+(practice?'practice':'cpu')+'-v1-'+kind:'banbiyori-local-v1'
  return expected===key&&line?.version===1&&Array.isArray(line.steps)&&line.steps.length<=10000&&
    (practice?line.start?.kind===kind:line.start===undefined)&&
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
    for(const [i,step] of line.steps.entries()){
      if(offsets[history.length]===i)history.push(pos)
      pos=play(pos,step,step.by??pos.turn)
    }
    if(pos.outcome||pos.kind!==kind||!Array.isArray(pos.cells)||history.length!==offsets.length)return null
    return {id,pos,line,history,offsets,cpu,practice,updated}
  }catch{return null}
}
