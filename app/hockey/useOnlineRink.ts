import {useLayoutEffect,useRef,useState} from 'react'
import {Prediction,sample} from '../../lib/hockey/prediction'
import {fps,ticks} from '../../lib/hockey/sync'
import type {Match} from '../../lib/hockey/match'
import type {Body,Field,Hit} from '../../lib/hockey/physics'
import type {LiveHockey} from '../roomClient'
import {channel,type Link} from './channel'
import {surface} from './surface'
import type {GameSound} from './useRink'

// Ease small corrections between received snapshots without feeding display
// positions into the next collision or changing the player's input.
function blend(a:Body,b:Body,t:number){
  return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
}
function motion(a:Field,b:Field,dt:number):Field{
  const [self,other]=b.pads
  return {solo:false,puck:blend(a.puck,b.puck,1-Math.exp(-dt*65)),
    pads:[blend(a.pads[0],self,1-Math.exp(-dt*85)),blend(a.pads[1],other,1-Math.exp(-dt*18))]}
}

type Display={count:number;phase:Match['phase'];waiting:boolean}

export function useOnlineRink(initial:LiveHockey,sound:GameSound,blocked:boolean,home:()=>void){
  const canvas=useRef<HTMLCanvasElement>(null)
  const runtime=useRef<ReturnType<typeof channel>|null>(null)
  const audio=useRef(sound)
  const [link,publish]=useState<Link>({room:initial,connection:'connected'})
  const [wide,setWide]=useState(false)
  const [display,show]=useState<Display>({count:0,phase:initial.rink.phase,waiting:false})

  useLayoutEffect(()=>{audio.current=sound},[sound])
  useLayoutEffect(()=>{
    const p=new Prediction(initial)
    let room=initial,field=p.view.field,count=0,phase=p.view.phase,waiting=false
    let last=performance.now(),lastAdvance=last,cursor=room.elapsed,raf=0
    let holding=false,sinceHit=1
    const active=()=>!holding&&!document.hidden&&room.status==='playing'
    const surfaceView=surface(canvas.current!,'online',()=>field,active,pause,setWide)
    const {input,draw,controls,reduce,paint}=surfaceView
    function pause(){
      input.clear()
      net.submit('pause')
    }
    const hit:Hit=(x,y,speed,kind)=>{
      if(!reduce.matches)draw.flash(x,y,speed,kind)
      if(speed>95&&sinceHit>.055&&audio.current.enabled){
        audio.current.tap(kind==='pad',Math.min(.8,speed/1600))
        sinceHit=0
      }
    }
    function render(now:number){
      raf=0
      const dt=Math.min(.1,Math.max(0,(now-last)/1000))
      last=now
      sinceHit+=dt
      if(active()){
        cursor+=dt*fps
        // On joining a running clock, fill only the missed opening frames.
        // Do not extrapolate through an unbounded stall or a paused tab.
        for(let i=0;i<4&&p.position<Math.floor(cursor)&&!p.full;i++){
          const [target]=controls.targets(p.view.field,surfaceView.wide(),ticks)
          p.tick(sample(target),hit)
        }
        if(p.full)cursor=Math.min(cursor,p.position)
      }
      const next=p.view
      const delay=room.frame-cursor
      const countdown=delay>0?Math.ceil(delay/fps):next.phase==='ready'?Math.max(1,Math.ceil(next.wait)):0
      const stalled=p.full&&now-lastAdvance>2200
      if(phase!==next.phase||count!==countdown||waiting!==stalled){
        if(next.phase==='ready'&&phase!=='ready')draw.clear()
        phase=next.phase
        count=countdown
        waiting=stalled
        show({phase,count,waiting})
      }
      const play=active()&&phase==='play'&&!waiting
      field=play?motion(field,next.field,dt):next.field
      paint(field,dt,play)
      if(active())raf=requestAnimationFrame(render)
    }
    function wake(){
      if(!raf&&!document.hidden)raf=requestAnimationFrame(render)
    }
    const net=channel(initial,p,{
      home,
      publish(update){
        holding=update.connection==='failed'||update.pending==='pause'||update.pending==='quit'
        publish(update)
        wake()
      },
      receive(next,ping){
        const changed=room.round!==next.round||room.run!==next.run||room.status!==next.status
        if(changed||room.frame!==next.frame)lastAdvance=performance.now()
        if(!changed&&room.rink.phase==='play'&&next.rink.phase==='goal'&&audio.current.enabled)audio.current.tap(true)
        if(changed){
          input.clear()
          draw.clear()
          last=lastAdvance
          field=p.view.field
        }
        room=next
        if(room.status==='playing'&&!holding){
          const aligned=p.align(cursor,ping,changed)
          if(aligned===null)pause()
          else cursor=aligned
        }
        wake()
      }
    })
    runtime.current=net
    if(document.hidden)pause()
    else wake()
    document.addEventListener('visibilitychange',wake)
    return ()=>{
      runtime.current=null
      cancelAnimationFrame(raf)
      document.removeEventListener('visibilitychange',wake)
      net.dispose()
      surfaceView.dispose()
    }
  },[initial,home])
  useLayoutEffect(()=>{
    if(blocked)runtime.current?.submit('pause')
  },[blocked])
  return {canvas,wide,display,link,retrySeat:()=>runtime.current?.retrySeat(),
    submit:(intent:Parameters<ReturnType<typeof channel>['submit']>[0])=>runtime.current?.submit(intent)}
}
