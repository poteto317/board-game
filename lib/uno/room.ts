import {levels,type Level} from '../cpu/level.ts'
import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {failure,type Command,type Row} from '../roomHttp.ts'
import {cardRequest} from '../cardRoom.ts'
import {decide} from './cpu.ts'
import {InvalidMove,deal,resignMatch,step,validCount,validMove,view,type Match,type UnoView} from './game.ts'
import {resultFor,type UnoResult} from './result.ts'

export type Options={count:2|3|4;people:number;level:Level}
type Base={
  un:1;table:string;game:{kind:'uno';outcome?:true};round:number;options:Options;votes:number[]
}
export type UnoRoom=Base&{
  participants:{id:string;name:string}[];hostPlayer?:Player;guestPlayer?:Player;invited?:Player
  resultId:string;finished?:number;retired:Record<number,number>;match?:Match
}
export type UnoSnapshot=Base&{
  code:string;version:number;expires:number;names:string[];seat:number;paired:boolean;tick:boolean
  invitation?:{id:string;to:Player};opponent?:Player;view?:UnoView;record?:UnoResult
}

export function createUno(cmd:Command,id:string,profile?:Player,invited?:Player):UnoRoom|null{
  const {count,people}=cmd
  if(cmd.level!==undefined&&!levels.includes(cmd.level))return null
  const level:Level=cmd.level??'normal'
  if(!validCount(count)||typeof people!=='number'||!Number.isInteger(people)||
    people<2||people>count||(invited&&people!==2))return null
  return {
    un:1,table:newResultId(),resultId:newResultId(),game:{kind:'uno'},round:1,votes:[],retired:{},
    hostPlayer:profile,invited,participants:[{id,name:profile?.name??'ゲスト1'}],
    options:{count,people,level}
  }
}

function checkEnd(r:UnoRoom,now:number){
  if(r.match?.order&&!r.finished){
    r.game.outcome=true
    r.finished=now
  }
}

export function joinUno(r:UnoRoom,id:string,profile:Player|undefined,now:number){
  const {people,count}=r.options
  r.participants.push({id,name:profile?.name??'ゲスト'+(r.participants.length+1)})
  if(r.participants.length===people){
    r.match=deal(count,0)
    checkEnd(r,now)
  }
}

function bot(r:UnoRoom){
  return !!r.match&&!r.match.order&&!r.match.resigned.includes(r.match.turn)&&r.match.turn>=r.options.people
}

export function unoSnapshot(row:Row,r:UnoRoom,id:string):UnoSnapshot{
  const seat=r.participants.findIndex(p=>p.id===id)
  if(seat<0)throw new InvalidMove('Not a participant')
  const {un,table,game,round,options,votes,match}=r
  const {count,people,level}=options
  const names=r.participants.map(p=>p.name)
  if(match)for(let i=people;i<count;i++)names.push('CPU '+(i-people+1))
  const quit=r.retired[seat]!==undefined
  const at=quit?r.retired[seat]:r.finished
  const record:UnoResult|undefined=at!==undefined&&match?resultFor(match,seat,'online',level,{id:r.resultId,at},quit):undefined
  return {
    un,table,game,round,options,votes,code:row.code,version:row.revision,expires:row.expires,
    names:names.map((name,i)=>(i+1)+'番 '+name),seat,paired:!!match,tick:bot(r),
    view:match?view(match,seat):undefined,record,
    invitation:row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined,
    opponent:row.invitation?(seat===0?r.guestPlayer:r.hostPlayer):undefined
  }
}

function nextGame(r:UnoRoom,seat:number){
  const m=r.match!
  if(!m.order||m.resigned.length>0)throw new InvalidMove('Cannot rematch')
  r.votes.push(seat)
  if(r.votes.length<r.options.people)return
  r.match=deal(m.count,(m.starter+1)%m.count)
  r.round++
  r.votes=[]
  r.resultId=newResultId()
  delete r.game.outcome
  delete r.finished
}

function apply(r:UnoRoom,seat:number,cmd:Command,now:number){
  const m=r.match!
  try{
    if(cmd.op==='resign'){
      if(m.order||m.resigned.includes(seat))throw new InvalidMove('Cannot resign')
      const humans=Array.from({length:r.options.people},(_,i)=>i).filter(i=>!m.resigned.includes(i))
      r.match=resignMatch(m,seat,humans)
      r.retired[seat]=now
    }else if(cmd.op==='move'){
      if(m.turn!==seat||m.resigned.includes(seat))return failure('turn',403)
      if(!validMove(cmd.move))throw new InvalidMove('Invalid move')
      r.match=step(m,seat,cmd.move)
    }else if(cmd.op==='tick'&&bot(r)){
      r.match=step(m,m.turn,decide(view(m,m.turn),r.options.level))
    }else if(cmd.op==='next'){
      nextGame(r,seat)
    }else return failure('invalid')
    checkEnd(r,now)
  }catch(e){
    if(e instanceof InvalidMove)return failure('invalid')
    throw e
  }
}

export async function unoRequest(
  db:D1Database,row:Row,r:UnoRoom,cmd:Command,id:string,profile:Player|undefined,now:number
){
  if(cmd.un!==1)return failure('update',409)
  return cardRequest(db,row,r,cmd,id,profile,now,{join:joinUno,snapshot:unoSnapshot,apply})
}
