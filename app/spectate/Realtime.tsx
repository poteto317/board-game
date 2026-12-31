import {useLayoutEffect,useRef} from 'react'
import {actors,courses,hz} from '../../lib/tag/catalog'
import type {Match} from '../../lib/tag/match'
import type {Field,Point} from '../../lib/hockey/physics'
import {painter} from '../hockey/draw'
import {colors,paint} from '../tag/draw'
import {MatchInfo,Seats,outcomeText,player,type View} from './MatchInfo'

function between<P extends Point>(a:P,b:P,t:number):P{
  return {...b,x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t}
}

// Interpolate between authorized positions only. No input samples, random
// streams, player clocks or client-side prediction are needed to watch.
function useFrames<T>(value:T,smooth:boolean,show:(a:T,b:T,t:number,time:number)=>void){
  const previous=useRef(value)
  useLayoutEffect(()=>{
    const before=previous.current
    previous.current=value
    const start=performance.now()
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame=0
    function tick(time:number){
      const t=reduce||!smooth||before===value?1:Math.min(1,Math.max(0,(time-start)/125))
      show(before,value,t,time)
      if(t<1)frame=requestAnimationFrame(tick)
    }
    tick(start)
    return ()=>cancelAnimationFrame(frame)
  },[value,smooth,show])
}

type Rink=ReturnType<typeof painter>
function drawField(a:Field,b:Field,t:number):Field{
  return {solo:false,puck:between(a.puck,b.puck,t),
    pads:[between(a.pads[0],b.pads[0],t),between(a.pads[1],b.pads[1],t)]}
}

export function Hockey({v}:{v:View<'hockey'>}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const rink=useRef<Rink>(undefined)
  const shown=useRef(v.field)
  const playing=v.status==='playing'&&v.phase==='play'
  useLayoutEffect(()=>{
    const el=canvas.current!,box=el.parentElement!
    const brush=painter(el)
    rink.current=brush
    function resize(){
      const {clientWidth:w,clientHeight:h}=box
      if(!w||!h)return
      brush.resize(w,h,w>h)
      brush.draw(shown.current,0,false)
    }
    const observer=new ResizeObserver(resize)
    observer.observe(box)
    resize()
    return ()=>{observer.disconnect();rink.current=undefined}
  },[])
  useFrames(v.field,playing,(a,b,t)=>{
    shown.current=drawField(a,b,t)
    rink.current?.draw(shown.current,1/60,playing)
  })
  const side=(i:number)=>i?'赤':'青'
  const score=v.score[0]+' 対 '+v.score[1]
  const status=v.status==='closed'&&v.outcome?.winner==null?'試合終了':
    v.outcome?outcomeText(v.outcome,side):v.status==='paused'?'一時停止中':v.phase==='goal'?'ゴール！':playing?'対戦中':'開始準備中'
  return <>
    <MatchInfo title={status} detail={score} over={!!v.outcome}/>
    <div className="watch-rink"><canvas ref={canvas} role="img" aria-label={'エアホッケーの台　'+score}/></div>
    <Seats items={v.score.map((n,i)=><><b className={i?'watch-red':'watch-blue'}>{side(i)}</b><strong>{n}点</strong></>)}/>
  </>
}

function glide(a:Match,b:Match,t:number){
  return {...b,runners:b.runners.map((r,i)=>between(a.runners[i],r,t))}
}

export function Tag({v}:{v:View<'tag'>}){
  const canvas=useRef<HTMLCanvasElement>(null)
  const {runners,it,tick,limit,options}=v.board
  const over=tick>=limit
  useFrames(v.board,!over,(a,b,t,time)=>{
    const ctx=canvas.current?.getContext('2d')
    if(ctx)paint(ctx,glide(a,b,t),-1,time,matchMedia('(prefers-reduced-motion: reduce)').matches)
  })
  const seconds=Math.ceil((limit-Math.max(0,tick))/hz)
  const title=over?'最後の鬼は'+player(it):tick<0?'まもなくスタート':'鬼は'+player(it)
  return <>
    <MatchInfo title={title} detail={courses[options.course].name+' ・ 残り'+seconds+'秒'} over={over}/>
    <canvas className="watch-tag" ref={canvas} role="img" width="1440" height="1152" aria-label={title}/>
    <Seats turn={it} items={runners.map((r,i)=><>
      <b style={{color:colors[i]}}>{player(i)} {actors[r.actor].name}</b>
      <span>{over?(i===it?'負け':'勝ち'):i===it?'鬼':'逃走中'}</span><small>タッチ {r.tags}回</small>
    </>)}/>
  </>
}
