import {useCallback,useLayoutEffect,useRef,useState} from 'react'
import {newResultId} from '../../lib/results'
import {activeBook} from '../../lib/player/book'
import {clearRoom,keepSpeedSeat,refreshSpeedSeat,speedVotePending,updateSpeedSeat} from '../../lib/roomResume'
import type {SpeedMove} from '../../lib/speed/session'
import {RoomError,request,type LiveSpeed} from '../roomClient'
import {channel} from './channel'

function interval(r:LiveSpeed){
  if(r.status==='standby')return 620
  if(r.status==='over')return r.votes.length?720:1700
  if(r.status==='countdown'&&r.starts)return Math.max(50,Math.min(235,r.starts-r.now))
  return 170
}

type Status='connecting'|'open'|'recover'|'closed'
type ButtonMove=Exclude<SpeedMove,{type:'take'}>

export function useOnline(initial:LiveSpeed){
  const [key]=useState(newResultId)
  const [room,setRoom]=useState(initial)
  const [state,setState]=useState<Status>('connecting')
  const [busy,setBusy]=useState(false)
  const [message,say]=useState('')
  const [warning,warn]=useState(false)
  const dispatch=useRef<(m:ButtonMove)=>void>(()=>{})

  useLayoutEffect(()=>{
    const owner=activeBook()
    let retired=false,closed=false,writing=false,recover=false,current=initial
    let timer:number|undefined,note:number|undefined
    const link=channel(initial,async move=>{
      const next=await request(move?'speed':'read',initial.token,{
        code:initial.code,table:initial.table,move
      },move?6000:4200)
      if(!('sp' in next))throw new RoomError('missing','部屋を確認できません。')
      return next
    },{
      show(next){
        const changed=next.version!==current.version||next.status!==current.status
        const owned=next.generation===key
        if(changed)warn(!updateSpeedSeat(current,next))
        if(next.round!==current.round)say('')
        if(changed||recover||next.status==='countdown')setRoom(next)
        current=next
        setState(owned?'open':'connecting')
        recover=false
      },
      error(e,dead){
        closed=dead
        recover=true
        if(e.code==='missing'||e.code==='denied'||e.code==='inviteGone')clearRoom(initial)
        setState(dead?'closed':'recover')
        clearTimeout(note)
        say(e.code==='conflict'?'台が変わりました。選び直してください。':e.message)
        if(!dead&&e.code!=='noRematch')note=window.setTimeout(()=>say(''),2100)
      }
    })

    function schedule(){
      clearTimeout(timer)
      if(retired||closed||document.hidden||writing)return
      timer=window.setTimeout(refresh,recover?450:current.generation!==key?50:interval(current))
    }
    async function write(move:SpeedMove){
      if(retired||closed||writing||document.hidden||recover||move.round!==current.round)return
      writing=true
      clearTimeout(timer)
      clearTimeout(note)
      say('')
      setBusy(true)
      if(move.type==='again')warn(!keepSpeedSeat(current))
      await link.act(move)
      writing=false
      if(!retired){setBusy(false);schedule()}
    }
    function refresh(){
      if(retired||closed||document.hidden||writing)return
      clearTimeout(timer)
      if(!recover&&current.generation!==key){
        void write({type:'take',generation:current.generation,key,round:current.round})
      }else void link.poll().finally(schedule)
    }
    function checkpoint(){
      if(!retired&&!closed&&owner&&activeBook()===owner&&owner.state.sync!=='expired')refreshSpeedSeat(current)
    }
    function stop(){
      checkpoint()
      retired=true
      link.close()
      clearTimeout(timer)
      clearTimeout(note)
    }
    function hide(){
      if(!owner)stop()
      else checkpoint()
    }
    function visibility(){
      if(document.hidden){clearTimeout(timer);checkpoint()}
      else refresh()
    }
    dispatch.current=m=>{void write(m)}
    document.addEventListener('visibilitychange',visibility)
    window.addEventListener('online',refresh)
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',refresh)
    refresh()
    return ()=>{
      stop()
      document.removeEventListener('visibilitychange',visibility)
      window.removeEventListener('online',refresh)
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',refresh)
    }
  },[initial,key])

  const saved=useCallback(()=>{
    if(room.finished&&!speedVotePending(room)&&!busy&&state==='open')warn(!clearRoom(room))
  },[room,busy,state])

  return {room,state,busy,message,warning,saved,disabled:busy||state!=='open',
    act:(m:ButtonMove)=>dispatch.current(m)}
}
