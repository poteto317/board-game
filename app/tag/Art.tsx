import {useLayoutEffect,useRef} from 'react'
import {Clock3,Play,UsersRound} from 'lucide-react'
import type {ActorId,CourseId} from '../../lib/tag/catalog'
import {portrait,poster} from './animals'
import {hazard,landscape} from './landscape'

export function TagArt(){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{poster(ref.current!.getContext('2d')!)},[])
  return <span className="cover tag" aria-hidden="true">
    <canvas ref={ref} width={1080} height={630} style={{width:'100%',height:'100%',objectFit:'cover',position:'absolute',inset:0}}/>
  </span>
}
export function ActorArt({id}:{id:ActorId}){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const c=ref.current!.getContext('2d')!
    c.clearRect(0,0,160,160)
    portrait(c,id,80,92,141)
  },[id])
  return <canvas className="tg-face" aria-hidden="true" ref={ref} width={160} height={160}/>
}
export function MapArt({id}:{id:CourseId}){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{landscape(ref.current!.getContext('2d')!,id)},[id])
  return <canvas className="tg-preview" aria-hidden="true" ref={ref} width={360} height={288}/>
}

export function TrapArt({kind}:{kind:'pit'|'web'}){
  const ref=useRef<HTMLCanvasElement>(null)
  useLayoutEffect(()=>{
    const c=ref.current!.getContext('2d')!
    c.clearRect(0,0,90,90)
    hazard(c,{x:45,y:43,r:36,kind})
  },[kind])
  return <canvas aria-hidden="true" ref={ref} width={90} height={90}/>
}

export function TagCard({open,disabled}:{open:()=>void;disabled:boolean}){
  return <button className="game-card tag" aria-label="鬼ごっこ" onClick={open} disabled={disabled}>
    <TagArt/>
    <span className="game-label">
      <span className="game-details"><strong>鬼ごっこ</strong>
        <span className="meta"><span><UsersRound/>1〜4人</span><i/><span><Clock3/>30〜90秒</span></span>
      </span>
      <span className="play"><Play fill="currentColor" size={21}/></span>
    </span>
  </button>
}
