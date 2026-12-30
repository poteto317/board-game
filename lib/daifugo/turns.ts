import {question} from './choices.ts'
import {note,type Round} from './model.ts'
import {cutName,type Rule} from './rules.ts'
import {active,around,others} from './ranks.ts'

function drawQueue(r:Round){
  while(r.queue.length){
    const job=r.queue.shift()!
    const ask=question(r,job)
    if(ask){
      r.ask=ask
      r.turn=job.seat
      return true
    }
  }
  return false
}

function clear(r:Round,override?:number,cause?:Rule){
  const owner=r.owner!
  const leader=override??(r.ace!==undefined&&active(r,r.ace)?r.ace:owner)
  const cleared=cause?{rule:cause,owner,cards:r.pile!.cards}:undefined
  note(r,override??owner,(cause?cutName(cause)+'で':'')+'場が流れました',undefined,cleared)
  r.discard.push(...r.pile!.cards)
  delete r.pile
  delete r.owner
  delete r.ace
  r.lock={}
  r.back=false
  r.passed=[]
  r.turn=around(r,leader).find(i=>active(r,i))!
  if(r.salvagers.length){
    r.queue=r.salvagers.map(seat=>({seat,kind:'salvage',count:1}))
    r.salvagers=[]
    if(drawQueue(r))r.flow={actor:leader,skip:0}
  }
}

function next(r:Round,actor:number,skip=0){
  const candidates=others(r,actor).filter(i=>!r.passed.includes(i))
  // Meeting the last player to put down cards ends the trick. If that
  // player went out, everyone still in play gets a chance to respond.
  for(const i of candidates){
    if(i===r.owner)break
    if(skip>0){skip--;continue}
    r.turn=i
    return
  }
  clear(r)
}
export function passTurn(r:Round){
  note(r,r.turn,'パス')
  if(active(r,r.turn))r.passed.push(r.turn)
  next(r,r.turn)
}
export function proceed(r:Round){
  if(r.order||r.ask||drawQueue(r)||!r.flow)return
  const {actor,skip,cut,lead,next:pick}=r.flow
  delete r.flow
  if(!r.pile){
    r.turn=around(r,actor).find(i=>active(r,i))!
  }else if(cut||!active(r,actor)&&r.rules.includes('clear')){
    clear(r,lead,cut??'clear')
  }else if(pick!==undefined&&active(r,pick)&&!r.passed.includes(pick)){
    r.turn=pick
  }else next(r,actor,skip)
}

export function afterResign(r:Round,seat:number){
  if(r.order)return
  if(r.flow)proceed(r)
  else if(r.pile)next(r,seat)
  else{
    delete r.must
    r.turn=others(r,seat)[0]
  }
}
