import {useLayoutEffect,useRef,useState} from 'react'
import {activeBook} from '../../lib/player/book'
import {clearRoom,refreshTagSeat,rememberRoom} from '../../lib/roomResume'
import {request,RoomError,type LiveTag} from '../roomClient'
import {channel,type LobbyAction} from './channel'
import {presentation} from './presentation'

type Game=ReturnType<typeof presentation>
type Issue=(action:LobbyAction)=>void

// Keep the connection alive across the lobby → countdown → results transition.
// Only this mounted room and the same signed-in player may consume a reply.
export function useLink(initial:LiveTag,home:()=>void){
  const [lobby,set]=useState(initial)
  const [engine,play]=useState<Game>()
  const [busy,lock]=useState(true)
  const [offline,fail]=useState(false)
  const [error,warn]=useState('')
  const [ended,end]=useState('')
  const checkpoint=useRef<(()=>void)|undefined>(undefined)
  const send=useRef<Issue|undefined>(undefined)
  useLayoutEffect(()=>{
    const owner=activeBook()
    let alive=true,entered=false,posting=false,polling=false,done=false
    let timer:number,game:Game|undefined,failures=0
    const valid=()=>alive&&owner===activeBook()&&owner?.state.sync!=='expired'
    const link=channel(initial,request,valid)
    checkpoint.current=()=>{if(valid()&&!done)refreshTagSeat(link.latest())}
    function consume(room:LiveTag|null,start:number){
      if(!valid())return
      failures=0
      fail(false)
      if(!room){
        done=true
        clearRoom(initial)
        home()
        return
      }
      // The server renews the room at each change. Checkpoint in the
      // lobby, on entry to a game and when leaving, never on every input.
      if(!game)refreshTagSeat(room)
      if(!room.match){
        set(room)
        return
      }
      const now=performance.now()
      if(!game){
        set(room)
        game=presentation(room,now)
        play(game)
      }
      game.receive(room,now,now-start)
      if(room.finished){
        done=true
        if(room!==initial)rememberRoom(room)
      }
    }
    function problem(e:unknown,action=false){
      if(!valid())return
      const code=e instanceof RoomError?e.code:'network'
      if(['missing','denied','update','replaced','session'].includes(code)){
        if(code==='missing'||code==='denied')clearRoom(initial)
        done=true
        end(e instanceof Error?e.message:'部屋を開けませんでした。')
      }else if(code==='network'||code==='unavailable'||!action){
        failures++
        fail(true)
      }else{
        // The channel may have re-read the latest choices after a conflict.
        consume(link.latest(),performance.now())
        warn(code==='conflict'?'部屋が更新されました。設定を確認してもう一度お試しください。':
          e instanceof Error?e.message:'もう一度お試しください。')
      }
    }
    function schedule(delay:number){
      clearTimeout(timer)
      if(valid()&&!document.hidden&&!done&&!posting&&!polling){
        timer=window.setTimeout(update,failures?Math.min(4000,650*failures):delay)
      }
    }
    async function update(){
      if(!valid()||done||posting||polling||document.hidden)return
      polling=true
      const start=performance.now()
      try{
        const input=game?.input()
        const room=await (!entered?link.enter():input?link.control(input):link.watch())
        if(!valid())return
        entered=true
        if(!posting)lock(false)
        consume(room,start)
      }catch(e){problem(e)}
      finally{
        polling=false
        schedule(game?Math.max(16,120-(performance.now()-start)):860)
      }
    }
    send.current=async action=>{
      if(!entered||posting||done||game||!valid())return
      posting=true
      clearTimeout(timer)
      lock(true)
      warn('')
      const start=performance.now()
      try{consume(await link.issue(action),start)}catch(e){problem(e,true)}
      finally{
        posting=false
        if(valid())lock(false)
        schedule(game?20:410)
      }
    }
    function wake(){
      if(document.hidden){clearTimeout(timer);game?.release?.();checkpoint.current?.()}
      else void update()
    }
    function hide(){
      checkpoint.current?.()
      clearTimeout(timer)
      game?.release?.()
      if(!owner)alive=false
    }
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',wake)
    window.addEventListener('online',wake)
    queueMicrotask(update)
    return ()=>{
      alive=false
      clearTimeout(timer)
      send.current=undefined
      checkpoint.current=undefined
      document.removeEventListener('visibilitychange',wake)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',wake)
      window.removeEventListener('online',wake)
    }
  },[initial,home])
  function goHome(){checkpoint.current?.();home()}
  return {lobby,engine,busy,offline,error,ended,goHome,issue:(move:LobbyAction)=>send.current?.(move)}
}
