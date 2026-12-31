import {games,type Kind} from '../game.ts'
import type {Local} from '../local.ts'
import {coachKey} from '../coach/session.ts'
import type {Opponent} from '../cpu/level.ts'
import {isOpponent,strengthOf} from '../cpu/opponent.ts'
import {activeBook} from './book.ts'
import {packGame,unpackGame} from './suspended.ts'

const localKey='banbiyori-local-v1'
const cpuKey=(kind:Kind)=>'banbiyori-cpu-v1-'+kind
const practiceKey=(kind:Kind)=>'banbiyori-practice-v1-'+kind
const preferenceKey=(kind:Kind)=>'banbiyori-settings-v1-'+kind

// Only CPU preferences may fall back to device storage.
export function lastOpponent(kind:Kind):Opponent{
  const player=activeBook(),key=preferenceKey(kind)
  try{
    const raw=player?player.read(key):localStorage.getItem(key)
    const saved:unknown=raw?JSON.parse(raw):null
    if(isOpponent(saved,kind))return {...strengthOf(saved),human:saved.human}
  }catch{}
  return {level:'normal',human:0}
}
export function rememberOpponent(kind:Kind,cpu:Opponent){
  const player=activeBook(),key=preferenceKey(kind)
  if(!isOpponent(cpu,kind))throw Error('Invalid CPU settings')
  const raw=JSON.stringify({...strengthOf(cpu),human:cpu.human})
  if(player)player.write(key,raw)
  else try{localStorage.setItem(key,raw)}catch{}
}

function readGame(key:string){
  const raw=activeBook()?.read(key)
  return raw?unpackGame(key,raw):null
}
export function savedShared(){return readGame(localKey)}
export function savedPractice(kind:Kind){return readGame(practiceKey(kind))}
export function savedSoloGames(){
  return games.flatMap(kind=>[readGame(cpuKey(kind)),savedPractice(kind),readGame(coachKey(kind))])
    .filter((t):t is Local=>!!t&&!t.pos.outcome&&isOpponent(t.cpu,t.pos.kind))
    .sort((a,b)=>(b.updated??0)-(a.updated??0))
}
export function saveSuspended(t:Local){
  const player=activeBook()
  if(!player)return
  const kind=t.pos.kind
  const key=t.coach?coachKey(kind):t.practice?practiceKey(kind):t.cpu?cpuKey(kind):localKey
  player.write(key,t.pos.outcome?null:packGame(t))
}
