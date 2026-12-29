import {newResultId} from '../../lib/results.ts'
import type {Input} from '../../lib/tag/motion.ts'
import type {Move} from '../../lib/tag/session.ts'
import {RoomError,type LiveTag,type Connection,type request} from '../roomClient.ts'

export type LobbyAction=Exclude<Move,{type:'take'|'run'}>|{type:'invite';friendId:string}|{type:'cancel';inviteId:string}
const stale=()=>new RoomError('replaced','別の画面で操作を開始しました。ホームから入り直してください。')
const missing=()=>new RoomError('missing','この部屋は終了しました。')

// One queue for the lobby and the arena. A tab owns a single generation.
// An acknowledged input is never replayed, even if its HTTP reply was lost.
export function channel(initial:LiveTag,send:typeof request,valid:()=>boolean){
  let latest=initial,tail=Promise.resolve()
  const key=newResultId(),address={code:initial.code,table:initial.table}
  const check=()=>{if(!valid())throw stale()}
  function serial(fn:()=>Promise<LiveTag|null>){
    const result=tail.then(()=>{check();return fn()})
    tail=result.then(()=>{},()=>{})
    return result
  }
  function accept(room:Connection,taking=false){
    check()
    if(!('tg' in room)||room.tg!==1||room.table!==initial.table||room.code!==initial.code||room.token!==initial.token||
        room.round!==initial.round||room.version<latest.version||latest.match&&room.seat!==latest.seat)throw missing()
    // Before the start, an earlier participant leaving may shift seat numbers.
    // Only this authenticated participant can see their generation.
    if(room.generation!==(taking?key:latest.generation)){
      if(!taking||room.generation!==initial.generation)throw stale()
      if(!room.finished)throw new RoomError('network','操作の接続をやり直しています。')
    }
    latest=room
    return room
  }
  async function read(taking=false){
    check()
    return accept(await send('read',initial.token,address,latest.match?2300:6000),taking)
  }
  async function post(move:Move|LobbyAction,version=latest.version,settings=latest.settings){
    const taking=move.type==='take',cancel=move.type==='cancel',invite=move.type==='invite'
    const leaving=move.type==='close'||move.type==='leave'
    const fields={...address,version,settings,generation:latest.generation}
    try{
      const result=await send(cancel?'cancelInvite':invite?'tagInvite':'tag',initial.token,
        cancel?{...fields,inviteId:move.inviteId}:invite?{...fields,friendId:move.friendId}:{...fields,move},
        move.type==='run'?1800:6000)
      check()
      if(cancel)return read()
      if(leaving&&'closed' in result)return null
      return accept(result,taking)
    }catch(e){
      if(!(e instanceof RoomError)||e.code!=='network'&&e.code!=='conflict')throw e
      // The server may already have committed the command. Read the seat
      // before deciding whether another input can safely be issued.
      let actual:LiveTag
      try{actual=await read(taking)}catch(recovery){
        if(leaving&&recovery instanceof RoomError&&['missing','denied'].includes(recovery.code))return null
        throw recovery
      }
      if(taking||actual.finished||move.type==='run')return actual
      if(move.type==='start'&&actual.match||
         move.type==='actor'&&actual.roster[actual.seat].actor===move.actor||
         move.type==='ready'&&actual.roster[actual.seat].ready===move.ready||
         move.type==='options'&&actual.options.course===move.course&&actual.options.seconds===move.seconds||
         cancel&&!actual.pending.some(o=>o.id===move.inviteId))return actual
      throw e
    }
  }
  return {
    latest:()=>latest,
    enter:()=>serial(()=>latest.finished?Promise.resolve(latest):post({type:'take',key})),
    watch:()=>serial(()=>read()),
    issue:(move:LobbyAction)=>{
      const {version,settings}=latest
      return serial(()=>post(move,version,settings))
    },
    // If the last stop was lost, the read still reports a live input.
    // Send the latest control until a stop is confirmed or it expires.
    control:(input:Input)=>serial(()=>!input.x&&!input.y&&!latest.inputActive?
      read():post({...input,type:'run',seq:latest.ack+1}))
  }
}
