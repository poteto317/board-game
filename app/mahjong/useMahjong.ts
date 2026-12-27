import {useCallback,useLayoutEffect,useRef,useState,useMemo} from 'react'
import type {Level} from '../../lib/cpu/level'
import {newMatch,type Match} from '../../lib/mahjong/match'
import type {Format,Seat} from '../../lib/mahjong/model'
import type {MahjongSnapshot} from '../../lib/mahjong/room'
import {branch} from '../../lib/mahjong/record'
import {actor,begin,continueSession,frameViews,cpuStep,finish,isHuman,move,skipFrame,undo,
  type Session,type Settings} from '../../lib/mahjong/session'
import {activeBook} from '../../lib/player/book'
import {archive,clearSession,loadSession,save,savedVersion,storageKey} from '../../lib/mahjong/storage'
import {modes} from '../../lib/mahjong/validation'

export type LiveMahjong=MahjongSnapshot&{token:string}
export type MahjongPanel='mj'|'mj-hand'|'mj-yaku'|'mj-cpu'|'mj-coach'|'mj-shared'|'mj-room'|'mj-friend'|'mj-rules'|'mj-learn'|'mj-results'|'mj-study'|'mj-daily'|'mj-drill'|'mj-leave'|'mj-resign'
export type RoomOptions={format:Format;level:Level;people:number}
export const modeName={cpu:'CPU対戦',coach:'解説付き練習',shared:'1台での対戦',practice:'牌譜からの練習',online:'オンライン'}
const saves=()=>modes.flatMap(m=>loadSession(m)??[]).sort((a,b)=>b.updated-a.updated)
function persist(s:Session){
  if(!activeBook())return true
  if(!s.match.done||s.frames.length)return save(s)
  // Do not remove a resumable table if archiving it failed.
  return archive(finish(s))&&clearSession(s)
}

export function useMahjong(blocked:boolean){
  const [session,setSession]=useState<Session|null>(null)
  const [live,setLive]=useState<LiveMahjong|null>(null)
  const [saved,setSaved]=useState<Session[]>([])
  const [holder,reveal]=useState<Seat|null>(null)
  const [saveFailed,warn]=useState(false)
  const [stale,changed]=useState(false)
  const version=useRef<string|null>(null)
  const [cpuFailed,fail]=useState(false)
  const current=useRef<Session|null>(null)
  const refresh=useCallback(()=>setSaved(saves()),[])
  const leave=useCallback(()=>{
    current.current=null;version.current=null;changed(false)
    setSession(null);setLive(null);reveal(null);warn(false);fail(false);refresh()
  },[refresh])

  const display=useCallback((s:Session,stored:boolean)=>{
    current.current=s
    version.current=savedVersion(s.mode)
    setSession(s);fail(false);changed(false);warn(!stored)
  },[])
  const isCurrent=useCallback(()=>{
    if(!current.current||version.current===savedVersion(current.current.mode))return true
    changed(true)
    return false
  },[])
  // Another page may have made a shared hand private while this page
  // was inactive or the reference guide was covering the table.
  const mode=session?.mode
  useLayoutEffect(()=>{
    if(!mode||stale)return
    const check=()=>{isCurrent()}
    const stored=(event:StorageEvent)=>{
      if(event.key===null||event.key===storageKey(mode))check()
    }
    const wake=()=>{if(!document.hidden)check()}
    window.addEventListener('storage',stored)
    window.addEventListener('pageshow',check)
    window.addEventListener('focus',check)
    document.addEventListener('visibilitychange',wake)
    return ()=>{
      window.removeEventListener('storage',stored)
      window.removeEventListener('pageshow',check)
      window.removeEventListener('focus',check)
      document.removeEventListener('visibilitychange',wake)
    }
  },[mode,stale,isCurrent])
  const update=useCallback((s:Session)=>{
    if(isCurrent())display(s,persist(s))
  },[display,isCurrent])
  function resume(s:Session){
    const latest=loadSession(s.mode)
    if(!latest||latest.id!==s.id){refresh();return false}
    reveal(null)
    display(latest,true)
    return true
  }
  function start(settings:Settings,format:Format,from?:Match){
    setLive(null);reveal(null)
    const s=begin(settings,from??newMatch(format))
    display(s,persist(s))
  }
  const accept=useCallback((next:LiveMahjong)=>{
    setLive(next)
    if(next.record&&activeBook())warn(!archive(next.record))
  },[])
  const who=session?actor(session):undefined
  const shared=session?.mode==='shared'
  const thinking=!!session&&!session.frames.length&&who!==undefined&&!isHuman(session,who)
  const curtain=!!session&&shared&&!session.match.round.result&&(thinking||holder!==who)
  const seat=session?(shared?(who??session.seat):session.seat):live?.seat??0
  const active=!!session||!!live
  useLayoutEffect(()=>{
    if(!session||!thinking||blocked||cpuFailed||stale)return
    const handle=setTimeout(()=>{
      if(current.current!==session)return
      try{update(cpuStep(session))}catch{fail(true)}
    },session.match.round.pending?170:session.mode==='coach'?270:490)
    return ()=>clearTimeout(handle)
  },[session,thinking,blocked,cpuFailed,stale,update])

  function act(key:string){
    if(!session||session!==current.current||curtain||session.frames.length||session.match.round.result)return
    if(key!=='resign'&&(blocked||who!==seat||thinking))return
    const next=move(session,seat,key)
    if(shared)reveal(null)
    update(next)
  }
  function retry(){
    if(session)update(session)
    if(live?.record&&activeBook())warn(!archive(live.record))
  }
  function next(kind:'undo'|'frame'|'next'|'again'){
    if(!session||session!==current.current)return
    if(kind==='again'){
      if(!isCurrent()||saveFailed)return
      const {mode,seat,people,level}=session
      const from=mode==='practice'?branch(session.match.log,session.anchor):undefined
      start({mode,seat,people,level},session.match.format,from)
      return
    }
    if(kind==='next')reveal(null)
    update(kind==='undo'?undo(session):kind==='next'?continueSession(session):skipFrame(session))
  }
  const frame=useMemo(()=>session?frameViews(session):null,[session])
  const ply=session?.match.log.steps.length??live?.version
  return {active,session,frame,live,saved,seat,curtain,thinking,ply,stale,saveFailed,cpuFailed,refresh,leave,
    resume,start,act,accept,next,retry,showHand:()=>reveal(seat),retryCPU:()=>fail(false)}
}
