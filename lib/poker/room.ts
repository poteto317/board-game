import {levels,type Level} from '../cpu/level.ts'
import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {failure,type Command,type Row} from '../roomHttp.ts'
import {cardRequest} from '../cardRoom.ts'
import {decide} from './cpu.ts'
import {InvalidMove,requireMove,validCount,validMove,validVariant,type Round,type Variant} from './model.ts'
import {capture,type Tape} from './replay.ts'
import type {PokerResult} from './result.ts'
import {deal,nextHand,step} from './round.ts'
import {view,type View} from './view.ts'

export type Options={variant:Variant;count:number;people:number;level:Level}
type Base={
  pk:1;table:string;game:{kind:'poker';outcome?:true};round:number;options:Options;votes:number[]
}
export type PokerRoom=Base&{
  participants:{id:string;name:string}[];hostPlayer?:Player;guestPlayer?:Player;invited?:Player
  resultId:string;finished?:number;match?:Round
}
export type PokerSnapshot=Base&{
  code:string;version:number;expires:number;names:string[];seat:number;paired:boolean;tick:boolean
  invitation?:{id:string;to:Player};opponent?:Player;view?:View;record?:PokerResult;replay?:Tape
}

export function createPoker(cmd:Command,id:string,profile?:Player,invited?:Player):PokerRoom|null{
  const {variant,count,people,level}=cmd
  if(!validVariant(variant)||!validCount(count)||!validCount(people)||people>count||
    invited&&people!==2||!level||!levels.includes(level))return null
  return {pk:1,table:newResultId(),resultId:newResultId(),game:{kind:'poker'},round:1,votes:[],
    hostPlayer:profile,invited,participants:[{id,name:profile?.name??'ゲスト1'}],options:{count,people,level,variant}}
}
function checkEnd(r:PokerRoom,now:number){
  if(r.match?.result&&!r.finished){
    r.game.outcome=true
    r.finished=now
  }
}
export function joinPoker(r:PokerRoom,id:string,profile:Player|undefined,now:number){
  const {people,count,variant}=r.options
  r.participants.push({id,name:profile?.name??'ゲスト'+(r.participants.length+1)})
  if(r.participants.length===people){
    r.match=deal(count,variant)
    checkEnd(r,now)
  }
}
function bot(r:PokerRoom){
  return !!r.match&&!r.match.result&&r.match.turn>=r.options.people
}

export function pokerSnapshot(row:Row,r:PokerRoom,id:string):PokerSnapshot{
  const seat=r.participants.findIndex(p=>p.id===id)
  requireMove(seat>=0)
  const {pk,table,game,round,options,votes,match}=r
  const {count,people,variant,level}=options
  const names=r.participants.map(p=>p.name)
  if(match)for(let i=people;i<count;i++)names.push('CPU '+(i-people+1))
  const record:PokerResult|undefined=r.finished&&match?.result?
    {id:r.resultId,at:r.finished,mode:'online',count,variant,level,bots:count-people,delta:match.result.delta[seat]}:undefined
  return {pk,table,game,round,options,votes,code:row.code,version:row.revision,expires:row.expires,
    replay:record&&match&&id.startsWith('member:')?capture(match,seat,record):undefined,
    names:names.map((name,i)=>(i+1)+'番 '+name),seat,paired:!!match,tick:bot(r),view:match?view(match,seat):undefined,record,
    invitation:row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined,
    opponent:row.invitation?(seat===0?r.guestPlayer:r.hostPlayer):undefined}
}

function vote(r:PokerRoom,seat:number){
  requireMove(r.match?.result)
  r.votes.push(seat)
  if(r.votes.length<r.options.people)return
  r.match=nextHand(r.match)
  r.round++
  r.votes=[]
  r.resultId=newResultId()
  delete r.game.outcome
  delete r.finished
}

function apply(r:PokerRoom,seat:number,cmd:Command,now:number){
  const m=r.match!
  try{
    if(cmd.op==='move'){
      if(m.turn!==seat)return failure('turn',403)
      requireMove(validMove(cmd.move))
      r.match=step(m,seat,cmd.move)
    }else if(cmd.op==='tick'&&bot(r)){
      r.match=step(m,m.turn,decide(view(m,m.turn),r.options.level).move)
    }else if(cmd.op==='next')vote(r,seat)
    else return failure('invalid')
    checkEnd(r,now)
  }catch(e){
    if(e instanceof InvalidMove)return failure('invalid')
    throw e
  }
}
export async function pokerRequest(db:D1Database,row:Row,r:PokerRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.pk!==1)return failure('update',409)
  return cardRequest(db,row,r,cmd,id,profile,now,{join:joinPoker,snapshot:pokerSnapshot,apply})
}
