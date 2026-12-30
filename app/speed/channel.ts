import type {SpeedMove} from '../../lib/speed/session.ts'
import {activeBook} from '../../lib/player/book.ts'
import {RoomError,type LiveSpeed} from '../roomClient.ts'

type Events={show:(state:LiveSpeed)=>void;error:(e:RoomError,dead:boolean)=>void}
type Send=(move?:SpeedMove)=>Promise<LiveSpeed>

// An in-flight read may be overtaken by a play. A second play waits for a
// fresh board and a new gesture, never for a queue of speculative taps.
export function channel(initial:LiveSpeed,send:Send,events:Events){
  const owner=activeBook()
  let state=initial,epoch=0,writing=false,reading=false,closed=false,unsure=false
  let claim:string|undefined
  function live(){
    return !closed&&activeBook()===owner&&owner?.state.sync!=='expired'
  }
  function fail(error:unknown){
    const e=error instanceof RoomError?error:new RoomError('network','再接続しています…')
    closed=['missing','denied','replaced','session','update','inviteGone'].includes(e.code)
    unsure=true
    events.error(e,closed)
  }
  function receive(next:LiveSpeed){
    if(next.sp!==1||next.table!==state.table||next.code!==state.code||next.seat!==state.seat)
      return fail(new RoomError('missing','この部屋は終了しました。'))
    if(next.version<state.version||next.round<state.round||next.version===state.version&&next.now<state.now)return
    if(next.generation!==state.generation&&next.generation!==claim)
      return fail(new RoomError('replaced','別の画面で操作を開始しました。'))
    if(next.generation===claim)claim=undefined
    state=next
    unsure=false
    events.show(next)
  }
  async function poll(){
    if(!live()||reading||writing)return
    const current=epoch
    reading=true
    try{
      const next=await send()
      if(live()&&current===epoch)receive(next)
    }catch(e){
      if(live()&&current===epoch)fail(e)
    }finally{
      if(current===epoch)reading=false
    }
  }
  async function act(move:SpeedMove){
    if(!live()||writing||unsure||move.round!==state.round||move.generation!==state.generation)return
    epoch++
    reading=false
    writing=true
    if(move.type==='take')claim=move.key
    try{
      const next=await send(move)
      if(live())receive(next)
    }catch(e){
      if(live())fail(e)
    }finally{writing=false}
  }
  return {act,poll,close(){closed=true;epoch++}}
}
