import {deckSize,randomIndex,shuffle,sorted,type RandomIndex} from './cards.ts'
import {answer} from './choices.ts'
import {preview,put} from './effects.ts'
import {exchange,prepare} from './exchange.ts'
import {legal} from './legal.ts'
import {emptyPosition,requireMove,type Move,type Round} from './model.ts'
import {active,lose,settle} from './ranks.ts'
import {validRules,type Rules} from './rules.ts'
import {afterResign,passTurn,proceed} from './turns.ts'

function permutation(values:number[],size:number){
  return Array.isArray(values)&&values.length===size&&sorted([...values]).every((v,i)=>v===i)
}
export const validCount=(n:number)=>Number.isInteger(n)&&n>=3&&n<=6
export function deal(count:number,rules:Rules,previous:number[]=[],deck?:number[],first?:number):Round{
  requireMove(validCount(count)&&validRules(rules)&&(!previous.length||permutation(previous,count)))
  const size=deckSize(rules)
  const cards=deck??shuffle(size)
  requireMove(permutation(cards,size))
  const starter=first??randomIndex(count)
  requireMove(Number.isInteger(starter)&&starter>=0&&starter<count)
  const length=rules.includes('blind')?size-size%count:size
  const hands:number[][]=Array.from({length:count},()=>[])
  for(let i=0;i<length;i++)hands[i%count].push(cards[i])
  const r:Round={...emptyPosition(count,rules),starter,previous:previous.slice(),hands:hands.map(sorted),
    hidden:cards.slice(length),used:[],discard:[],queue:[],trades:[],salvagers:[]}
  prepare(r)
  return r
}

export function validMove(value:unknown):value is Move{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const m=value as Move
  return Object.keys(m).every(k=>['key','cards','target','decline'].includes(k))&&
    typeof m.key==='string'&&m.key.length>0&&m.key.length<=100&&
    (m.cards===undefined||Array.isArray(m.cards)&&m.cards.length<=6&&m.cards.every(c=>Number.isInteger(c)&&c>=0&&c<=53))&&
    (m.target===undefined||Number.isInteger(m.target)&&m.target>=0&&m.target<6)&&
    (m.decline===undefined||typeof m.decline==='boolean')
}

export function step(current:Round,seat:number,move:Move,pick:RandomIndex=randomIndex):Round{
  requireMove(validMove(move)&&!current.order&&current.turn===seat&&active(current,seat))
  const r=structuredClone(current)
  r.ply++
  if(move.key==='resign'){
    requireMove(Object.keys(move).length===1)
    const trading=r.ask?.kind==='exchange'
    delete r.ask
    r.resigned.push(seat)
    lose(r,seat,'投了')
    settle(r,seat)
    if(!r.order&&trading)exchange(r)
    else afterResign(r,seat)
    return r
  }
  if(r.ask)answer(r,move)
  else{
    requireMove(move.cards===undefined&&move.target===undefined)
    if(move.key==='pass'){
      requireMove(r.pile&&move.decline===undefined)
      passTurn(r)
      return r
    }
    const x=legal(r,r.hands[seat]).find(p=>p.key===move.key)
    requireMove(x&&(move.decline===undefined||preview(r,x).optional))
    put(r,x,pick,move.decline)
  }
  proceed(r)
  return r
}
