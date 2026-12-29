import {timeout,type RinkMove} from '../../lib/hockey/session.ts'
import type {Prediction} from '../../lib/hockey/prediction.ts'
import {activeBook} from '../../lib/player/book.ts'
import {hockeySeat,type SeatState} from '../../lib/hockey/seat.ts'
import {onlineHockeyResult,saveHockey,hockeySaved} from '../../lib/hockey/records.ts'
import {sameResult} from '../../lib/hockey/result.ts'
import {afterReply,confirmedExit,type Control,type Intent} from './intent.ts'
import {RoomError,request,type LiveHockey} from '../roomClient.ts'

export type Link=Partial<SeatState>&{
  room:LiveHockey
  fetchingFilm?:boolean
  pending?:Intent
  error?:string
  connection:'connected'|'retrying'|'failed'
}
type Listener={publish:(s:Link)=>void;receive:(s:LiveHockey,ping:number)=>void;home:()=>void}

// Exactly one outstanding exchange per arena. The renderer writes targets to
// Prediction independently of network speed. Control requests take priority.
export function channel(initial:LiveHockey,prediction:Prediction,listener:Listener){
  const owner=activeBook()
  const seat=hockeySeat()
  let room=initial,pending:Control|undefined
  let busy=false,disposed=false,recover=false
  let summary=false,fetching=''
  let connection:Link['connection']='connected'
  let timer=0,error='',backoff=0,readyUntil=0
  const valid=()=>!disposed&&activeBook()===owner&&owner?.state.sync!=='expired'
  const publish=()=>listener.publish({room,pending:pending?.type,error,connection,fetchingFilm:fetching===room.finished?.id,...seat.state})
  function schedule(ms:number){
    clearTimeout(timer)
    if(!disposed&&connection!=='failed'&&room.status!=='closed'&&(!document.hidden||pending))
      timer=window.setTimeout(exchange,ms)
  }
  function remember(snapshot:LiveHockey){
    seat.receive(snapshot)
    const id=snapshot.finished?.id
    if(snapshot.filmDeferred&&id&&fetching!==id&&!hockeySaved(id).film)void retrieve(snapshot)
  }
  function accept(next:LiveHockey,ping:number){
    if(!prediction.receive(next))throw new RoomError('missing','対戦中の部屋が変わりました。')
    if(room.round!==next.round){
      pending=undefined
      error=''
    }
    room=next
    remember(room)
    listener.receive(room,ping)
  }
  // On re-entry or after timeouts, restore the scoreboard and controls first.
  // Only the finished match that requested the late download may use it.
  async function retrieve(end:LiveHockey){
    const result=onlineHockeyResult(end)
    if(!owner||!result)return
    fetching=result.id
    try{
      const {table,code,token}=end
      const next=await request('read',token,{code,table},45000)
      if(activeBook()!==owner||owner.state.sync==='expired'||!('hk' in next)||!next.film||
        next.table!==table||next.seat!==end.seat||next.round!==end.round||
        !sameResult(onlineHockeyResult(next),result))return
      saveHockey(result,next.film,end.seat)
    }catch{
      // If the room expired or the transfer failed, keep the score alone.
    }finally{
      if(fetching===result.id){
        fetching=''
        if(valid())publish()
      }
    }
  }
  function submit(intent:Intent){
    if(!valid()||connection==='failed'||pending?.type==='quit'||pending?.type===intent)return
    if(intent==='pause'&&(room.game.outcome||
      room.status!=='playing'&&!room.ready.includes(room.seat)&&pending?.type!=='ready'))return
    if(pending&&intent!=='pause'&&intent!=='quit')return
    if(intent==='ready')readyUntil=Date.now()+timeout
    pending={type:intent,round:room.round,run:room.run}
    error=''
    publish()
    if(!busy)schedule(0)
  }
  function action():RinkMove{
    const {round,run}=room
    // A lost acknowledgement must not renew consent after the server's
    // readiness window. Require a new tap even if our read saw an old vote.
    if(pending?.type==='ready'&&Date.now()>=readyUntil)pending=undefined
    if(pending)return pending
    if(room.status==='playing')return {type:'play',round,run,...prediction.packet()}
    return {type:'watch',round,run}
  }
  async function exchange(){
    if(busy||!valid()||connection==='failed')return
    busy=true
    const start=performance.now()
    const {token,code,table}=room
    const move=recover?undefined:action()
    if(move?.type==='again')seat.vote(room)
    try{
      // A member recovering an unseen result may have to download the entire
      // film. Use the normal room timeout for that read, but keep inputs fast.
      const limit=move||!owner||room.finished?3600:undefined
      const data=await request(move?'rink':'read',token,{code,table,move,known:room.finished?.id,summary:summary||undefined},limit)
      if(!valid())return
      if(!('hk' in data))throw new RoomError('missing','対戦中の部屋が変わりました。')
      const leaving=confirmedExit(pending,room,data)
      pending=afterReply(pending,move,room,data)
      accept(data,performance.now()-start)
      summary=false
      recover=false
      backoff=0
      connection='connected'
      if(leaving){
        listener.home()
        return
      }
    }catch(e){
      if(!valid())return
      const problem=e instanceof RoomError?e.code:'network'
      if(problem==='noRematch'){
        seat.forget(room)
        error='再戦できません。フレンド一覧を確認してください。'
        pending=undefined
      }else if(problem==='conflict'){
        // A pause, goal or new round raced this packet. Never replay an
        // action against a different run without checking its new state.
        recover=true
        backoff=80
      }else if(['missing','denied','invalid','update','session'].includes(problem)){
        error=e instanceof Error?e.message:'この部屋には接続できません。'
        connection='failed'
        pending=undefined
        seat.forget(room)
      }else{
        connection='retrying'
        if(!move&&owner&&!room.finished)summary=true
        recover=true
        backoff=Math.min(2000,backoff*2+300)
      }
    }finally{
      busy=false
      if(valid()){
        publish()
        const gap=room.status==='playing'?125:room.status==='over'?1200:900
        schedule(backoff||(pending?0:Math.max(0,gap-(performance.now()-start))))
      }
    }
  }
  function wake(){
    if(!document.hidden&&valid()&&!busy)schedule(0)
  }
  function hide(event:PageTransitionEvent){
    if(!owner&&event.persisted)dispose()
  }
  function dispose(){
    disposed=true
    clearTimeout(timer)
    window.removeEventListener('online',wake)
    window.removeEventListener('pagehide',hide)
    document.removeEventListener('visibilitychange',wake)
  }
  window.addEventListener('online',wake)
  window.addEventListener('pagehide',hide)
  document.addEventListener('visibilitychange',wake)
  function retrySeat(){
    if(!valid()||connection==='failed')return
    seat.retry(room)
    publish()
  }
  remember(initial)
  publish()
  schedule(0)
  return {dispose,submit,retrySeat}
}
