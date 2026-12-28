import {bet} from './bet.ts'
import {validCards} from './cards.ts'
import {bigSeat,chips,requireMove,total,validMove,type Entry,type Move,type Position,type Round} from './model.ts'
import {advance,copyPosition,markDraw,opening,settle} from './progress.ts'
import {sameResult,validResult,type PokerResult} from './result.ts'
import type {View} from './view.ts'

// Seats, stages, amounts paid and forced actions follow from the prior
// position. Store only the choices, never an opponent's private move.
type Choice='call'|'check'|'fold'|{to:number}|{draw:number}
export type Tape={
  version:1;result:PokerResult;seat:number;dealer:number;start:number[]
  hand:number[];after?:number[];board:number[];shown:(number[]|null)[];moves:Choice[]
}
export type Replay={frames:View[];moves:(Move|null)[]}

function choice(e:Entry):Choice{
  switch(e.key){
    case 'bet':case 'raise':return {to:e.to}
    case 'draw':return {draw:e.amount}
    case 'check':case 'call':case 'fold':return e.key
    default:throw Error('Unexpected blind')
  }
}

export function capture(r:Round,seat:number,result:PokerResult):Tape|undefined{
  if(!r.result||!r.hands[seat]||r.result.delta[seat]!==result.delta)return
  const changed=r.log.some(e=>e.seat===seat&&e.key==='draw'&&e.amount>0)
  const hand=changed?r.beforeDraw?.[seat]:r.hands[seat]
  if(!hand)return // An older table may have discarded the original cards.
  const shown=r.hands.map((h,i)=>r.result!.showdown&&!r.folded[i]&&i!==seat?h:null)
  return {version:1,result,seat,dealer:r.dealer,start:r.start,hand,...(changed?{after:r.hands[seat]}:{}),
    board:r.board,shown,moves:r.log.slice(2).map(choice)}
}

const fields=['version','result','seat','dealer','start','hand','after','board','shown','moves']
const cards=(a:unknown,size:number):a is number[]=>validCards(a)&&a.length===size
function checkTape(t:Tape,expected?:PokerResult){
  const {result,seat,hand,after,board,shown,start,moves}=t
  requireMove(t.version===1&&Object.keys(t).every(k=>fields.includes(k))&&validResult(result))
  requireMove(!expected||sameResult(result,expected))
  const {count,variant,mode,bots}=result
  requireMove(Number.isInteger(seat)&&seat>=0&&seat<count-(bots??0)&&(mode==='online'||seat===0))
  requireMove(Array.isArray(start)&&start.length===count&&total(start)===chips*count)
  const size=variant==='draw'?5:2
  requireMove(cards(hand,size)&&validCards(board)&&board.length<=(variant==='draw'?0:5))
  requireMove(Array.isArray(shown)&&shown.length===count&&shown[seat]===null)
  requireMove(Array.from(shown).every(h=>h===null||cards(h,size)))
  requireMove(after===undefined||variant==='draw'&&cards(after,5)&&
    after.every((c,i)=>c===hand[i]||!hand.includes(c)))
  requireMove(validCards(board.concat(after??hand,...shown.map(h=>h??[]))))
  requireMove(Array.isArray(moves)&&moves.length<=1024)
}

// Discards may reappear only if a later seat drew after the stock ran
// short. With six seats a refill is possible and can happen just once.
function checkReuse(t:Tape,log:Entry[]){
  if(!t.after)return
  let left=52-t.result.count*5
  const draws=log.filter(e=>e.key==='draw')
  const refill=draws.findIndex(e=>(left-=e.amount)<0)
  const owner=draws.findIndex(e=>e.seat===t.seat)
  for(const [i,h] of t.shown.entries()){
    if(!h)continue
    const reused=h.filter(c=>t.hand.includes(c)).length
    if(!reused)continue
    const at=draws.findIndex(e=>e.seat===i)
    requireMove(refill>owner&&at>=refill&&reused<=draws[at].amount)
  }
}

function play(p:Position,c:Choice,t:Tape):Move|null{
  const own=p.turn===t.seat
  const object=typeof c==='object'&&c!==null
  requireMove(!object||!Array.isArray(c)&&Object.keys(c).length===1)
  if(p.stage==='draw'){
    requireMove(object&&'draw' in c)
    markDraw(p,c.draw)
    if(!own)return null
    const cards=t.after?t.hand.filter(x=>!t.after!.includes(x)):[]
    requireMove(cards.length===c.draw&&!!t.after===(c.draw>0))
    return {key:'draw',cards}
  }
  const move=object&&'to' in c?{key:'raise',to:c.to}:{key:c}
  requireMove(validMove(move))
  bet(p,move)
  return own?move:null
}

// The validator uses the same transitions without retaining every frame.
// Treat persisted records as untrusted, including nested arrays and tags.
function reconstruct(t:Tape,expected?:PokerResult,keep=true):Replay{
  checkTape(t,expected)
  const {seat,shown,result,board}=t
  const p=opening(result.variant,t.dealer,t.start)
  const frames:View[]=[],moves:(Move|null)[]=[]
  const hidden=shown.map(()=>null)
  const current=()=>p.exchanged[seat]&&t.after?t.after:t.hand
  function frame(position:Position,visible:(number[]|null)[]=hidden):View{
    return {...position,seat,hand:current(),shown:visible,result:position.result}
  }
  function proceed(actor:number){
    const showdown=advance(p,actor,n=>{
      const cards=board.slice(p.board.length,p.board.length+n)
      requireMove(cards.length===n)
      return cards
    })
    if(showdown===undefined){
      if(keep)frames.push(frame(copyPosition(p)))
      return
    }
    requireMove(shown.every((h,i)=>!!h===(showdown&&i!==seat&&!p.folded[i])))
    const visible=shown.map((h,i)=>i===seat&&showdown&&!p.folded[i]?current():h)
    settle(p,showdown,visible)
    if(keep)frames.push(frame(p,visible))
  }
  if(keep&&!t.moves.length)frames.push(frame(copyPosition(p)))
  proceed(bigSeat(p))
  for(const c of t.moves){
    requireMove(!p.result)
    const actor=p.turn
    const move=play(p,c,t)
    if(keep)moves.push(move)
    proceed(actor)
  }
  requireMove(p.result&&p.result.delta[seat]===result.delta&&p.board.length===board.length)
  requireMove(!t.after||p.exchanged[seat])
  checkReuse(t,p.log)
  return {frames,moves}
}

export function replay(data:unknown,expected?:PokerResult):Replay|null{
  try{return reconstruct(data as Tape,expected)}catch{return null}
}
export function validTape(data:unknown,expected?:PokerResult):data is Tape{
  try{reconstruct(data as Tape,expected,false);return true}catch{return false}
}
