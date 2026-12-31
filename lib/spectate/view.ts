import {active} from '../daifugo/ranks.ts'
import {latestClear,seatState,strength} from '../daifugo/view.ts'
import type {Position} from '../game.ts'
import {timedOut} from '../hockey/session.ts'
import {indicators,remaining,type Round as MahjongRound} from '../mahjong/model.ts'
import {view as memoryBoard} from '../memory/game.ts'
import {resolvePair} from '../memory/session.ts'
import {visible} from '../speed/match.ts'
import {catchUp} from '../tag/session.ts'
import type {Row} from '../roomHttp.ts'
import {started,type Room} from './policy.ts'

// Spectators never receive a seat snapshot. Select fields here even for
// completed games: player results and replays may include private cards.
function position(p:Position):Position{
  const {kind,turn,cells,ply,flips,line,check,fen,go,shogi,last,outcome,passed}=p
  return {kind,turn,cells,ply,flips,line,check,fen,outcome,passed,
    last:last&&{to:last.to,from:typeof last.from==='number'?last.from:undefined},
    go:go&&{n:go.n,passes:go.passes,captures:go.captures,review:go.review},
    shogi:shogi&&{hands:shogi.hands,history:[],checks:''}}
}

function mahjong(r:MahjongRound,people:number,done:boolean){
  const {turn,dealer,number,honba,sticks,points,hands,result}=r
  return {kind:'mahjong' as const,turn,dealer,number,honba,sticks,points,people,done,
    responding:!!r.pending,indicators:indicators(r),left:remaining(r),
    seats:hands.map(({river,melds,riichi})=>({river,melds,riichi})),
    result:result&&{reason:result.reason,winner:result.win?.seat,quit:result.quit}}
}

export function publicView(row:Row,r:Room,now:number){
  if(!started(row,r))return {kind:'waiting' as const,game:r.game.kind}
  if('pk' in r){
    const {variant,stage,turn,stack,paid,folded,board,result}=r.match!
    return {kind:r.game.kind,variant,stage,turn,stack,paid,folded,board,people:r.options.people,
      delta:result?.delta}
  }
  if('df' in r){
    const m=r.match!,cut=latestClear(m)
    return {kind:r.game.kind,turn:m.turn,cards:m.pile?.cards??cut?.cards??[],order:m.order,people:r.options.people,
      cleared:cut&&{rule:cut.rule,owner:cut.owner},
      strength:strength(m),seats:m.hands.map((h,i)=>({status:seatState(m,i),count:active(m,i)?h.length:0}))}
  }
  if('participants' in r)return mahjong(r.match!.round,r.people,r.match!.done)
  if('sp' in r){
    // Both rows of four are face-up, but only from the starting signal.
    // A resignation can create a deal that was never put into play.
    const dealt=r.starts!==null&&r.starts<=(r.finished?.at??now)
    const phase=r.finished?'over':dealt?'playing':'countdown'
    return {kind:r.game.kind,phase,board:dealt&&r.match?visible(r.match):null,outcome:r.game.outcome}
  }
  if('mm' in r){
    // The two-second reveal expires even when neither player polls again.
    const current=resolvePair(r,now)
    return {kind:r.game.kind,board:memoryBoard(current.match),outcome:current.game.outcome}
  }
  if('bl' in r){
    const {balls,players,turn,groups,hand,shots,fouls,over,winner}=r.match
    const {before,shot,n}=r.last??{}
    return {kind:r.game.kind,board:{balls,players,turn,groups,hand,shots,fouls,over,winner},
      last:before&&shot&&n!==undefined?{before,shot,n}:undefined,outcome:r.game.outcome}
  }
  if('bw' in r){
    const {rolls,turn,pins,fresh,over,n}=r.match
    const last=r.last
    return {kind:r.game.kind,board:{rolls,turn,pins,fresh,over,n},
      last:last&&{before:last.before,shot:last.shot,n:last.n,mark:last.mark,knocked:last.knocked},outcome:r.game.outcome}
  }
  if('hk' in r){
    const {field,score,phase}=r.rink
    const status=timedOut(r,now)?'paused' as const:r.status
    return {kind:r.game.kind,field,score,phase,status,outcome:r.game.outcome}
  }
  if('tg' in r){
    // r is a request-local copy. Do not commit a tick, a result or input.
    catchUp(r,now)
    const {options,runners,tick,limit,it,previous,lock}=r.match!
    return {kind:r.game.kind,board:{options,runners,tick,limit,it,previous,lock}}
  }
  return {kind:r.game.kind,board:position(r.game)}
}

export type PublicView=ReturnType<typeof publicView>
export type Broadcast={round:number;view:PublicView}
