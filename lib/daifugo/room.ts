import {levels,type Level} from '../cpu/level.ts'
import type {Player} from '../player/identity.ts'
import {newResultId} from '../results.ts'
import {failure,reply,type Command,type Row} from '../roomHttp.ts'
import {commitTable} from '../roomTable.ts'
import {decide} from './cpu.ts'
import {InvalidMove,requireMove,type Round} from './model.ts'
import type {DaifugoResult} from './records.ts'
import {deal,step,validCount,validMove} from './round.ts'
import {validRules,type Rules} from './rules.ts'
import {view,type View} from './view.ts'

export type Options={rules:Rules;count:number;people:number;level:Level}
type Base={
  df:1; table:string; game:{kind:'daifugo';outcome?:true}; round:number
  options:Options; votes:number[]
}
export type DaifugoRoom=Base&{
  participants:{id:string;name:string}[];hostPlayer?:Player;guestPlayer?:Player;invited?:Player
  resultId:string;finished?:number;retired:Record<number,number>;match?:Round
}
export type DaifugoSnapshot=Base&{
  code:string;version:number;expires:number;names:string[];seat:number;paired:boolean;tick:boolean
  invitation?:{id:string;to:Player};opponent?:Player;view?:View;record?:DaifugoResult
}

export function createDaifugo(cmd:Command,id:string,profile?:Player,invited?:Player):DaifugoRoom|null{
  const {count,people,rules,level}=cmd
  if(typeof count!=='number'||!validCount(count)||typeof people!=='number'||!Number.isInteger(people)||
    people<2||people>count||invited&&people!==2||!level||!levels.includes(level)||!validRules(rules))return null
  return {df:1,table:newResultId(),resultId:newResultId(),game:{kind:'daifugo'},round:1,votes:[],retired:{},
    hostPlayer:profile,invited,participants:[{id,name:profile?.name??'ゲスト1'}],options:{count,people,level,rules}}
}
function checkEnd(r:DaifugoRoom,now:number){
  if(r.match?.order&&!r.finished){
    r.game.outcome=true
    r.finished=now
  }
}
export function joinDaifugo(r:DaifugoRoom,id:string,profile:Player|undefined,now:number){
  const {people,count,rules}=r.options
  r.participants.push({id,name:profile?.name??'ゲスト'+(r.participants.length+1)})
  if(r.participants.length===people){
    r.match=deal(count,rules)
    checkEnd(r,now)
  }
}
function bot(r:DaifugoRoom){
  return !!r.match&&!r.match.order&&r.match.turn>=r.options.people
}

export function daifugoSnapshot(row:Row,r:DaifugoRoom,id:string):DaifugoSnapshot{
  const seat=r.participants.findIndex(p=>p.id===id)
  requireMove(seat>=0)
  const {df,table,game,round,options,votes,match}=r
  const {count,people,rules,level}=options
  const names=r.participants.map(p=>p.name)
  if(match)for(let i=people;i<count;i++)names.push('CPU '+(i-people+1))
  const at=r.retired[seat]??r.finished
  const quit=!!r.retired[seat]
  const record:DaifugoResult|undefined=at&&match?{id:r.resultId,at,mode:'online',count,rules,level,quit,
    place:quit?null:match.order!.indexOf(seat)+1}:undefined
  return {df,table,game,round,options,votes,code:row.code,version:row.revision,expires:row.expires,
    names:names.map((name,i)=>(i+1)+'番 '+name),seat,paired:!!match,tick:bot(r),view:match?view(match,seat):undefined,record,
    invitation:row.invitation&&r.invited?{id:row.invitation,to:r.invited}:undefined,
    opponent:row.invitation?(seat===0?r.guestPlayer:r.hostPlayer):undefined}
}

function nextGame(r:DaifugoRoom,seat:number){
  const m=r.match!
  requireMove(m.order&&!m.resigned.length)
  r.votes.push(seat)
  if(r.votes.length<r.options.people)return
  r.match=deal(m.count,m.rules,m.order,undefined,(m.starter+1)%m.count)
  r.round++
  r.votes=[]
  r.resultId=newResultId()
  delete r.game.outcome
  delete r.finished
}

export async function daifugoRequest(db:D1Database,row:Row,r:DaifugoRoom,cmd:Command,id:string,profile:Player|undefined,now:number){
  if(cmd.df!==1)return failure('update',409)
  if(cmd.table!==undefined&&cmd.table!==r.table)return cmd.op==='read'?failure('missing',404):failure('conflict',409)
  const seat=r.participants.findIndex(p=>p.id===id)
  if(seat<0){
    if(cmd.op!=='join'||row.invitation||cmd.table!==undefined)return failure('denied',403)
    if(r.match||r.participants.length>=r.options.people)return failure('full',409)
    joinDaifugo(r,id,profile,now)
    const updated=await commitTable(db,row,r,now)
    return updated?reply(daifugoSnapshot(updated,r,id)):failure('conflict',409)
  }
  if(cmd.op==='join'||cmd.op==='read')return reply(daifugoSnapshot(row,r,id))
  if(cmd.table!==r.table||cmd.version!==row.revision)return failure('conflict',409)
  if(cmd.op==='cancel'&&!r.match&&seat===0&&!row.invitation){
    const result=await db.prepare("DELETE FROM rooms WHERE code=? AND host=? AND revision=? AND json_extract(state,'$.table')=?")
      .bind(row.code,id,row.revision,r.table).run()
    return result.meta.changes===1?reply({closed:true}):failure('conflict',409)
  }
  const m=r.match
  if(!m)return failure('invalid')
  try{
    if(cmd.op==='move'||cmd.op==='resign'){
      if(m.turn!==seat)return failure('turn',403)
      if(cmd.op==='resign'){
        r.match=step(m,seat,{key:'resign'})
        r.retired[seat]=now
      }else{
        requireMove(validMove(cmd.move)&&cmd.move.key!=='resign')
        r.match=step(m,seat,cmd.move)
      }
    }else if(cmd.op==='tick'&&bot(r)){
      // One action per revision, so even a long run of CPUs stays visible
      // and has a bounded amount of work per HTTP request.
      r.match=step(m,m.turn,decide(view(m,m.turn),r.options.level).move)
    }else if(cmd.op==='next'){
      if(r.votes.includes(seat))return reply(daifugoSnapshot(row,r,id))
      nextGame(r,seat)
    }else return failure('invalid')
    checkEnd(r,now)
  }catch(e){
    if(e instanceof InvalidMove)return failure('invalid')
    throw e
  }
  const protect=cmd.op==='next'&&!!row.friendship
  const updated=await commitTable(db,row,r,now,protect)
  if(!updated&&protect&&await db.prepare('SELECT 1 FROM rooms WHERE code=? AND revision=?').bind(row.code,row.revision).first())
    return failure('noRematch',409)
  return updated?reply(daifugoSnapshot(updated,r,id)):failure('conflict',409)
}
