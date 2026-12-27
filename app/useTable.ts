'use client'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import {useMahjong,type MahjongPanel,type RoomOptions,type LiveMahjong} from './mahjong/useMahjong'
import type {MahjongSnapshot} from '../lib/mahjong/room'
import type {GoSize} from '../lib/go'
import { play, games, Illegal, type Kind, type GameKind, type Action, type Position } from '../lib/game'
import {coachKey,coachPrefix} from '../lib/coach/session'
import {continueCoach,cpuTurn,localTurn,practice,restart,start,startCoach,surrender,takeBack,type Local} from '../lib/local'
import {isOpponent,type Opponent} from '../lib/cpu/level'
import {startThinking} from './cpuTurn'
import {localResult,newResultId,onlineResult} from '../lib/results'
import {activeBook} from '../lib/player/book'
import {profileHeader} from '../lib/player/identity'
import {packGame,suspendedKey,unpackGame} from '../lib/player/suspended'
import {useResults} from './useResults'
import {cancelSeat,clearRoom,loadRoom,rememberRoom,rememberTicket,ticketFor,type Resume,type RoomTarget} from '../lib/roomResume'
import type { Snapshot } from '../lib/rooms'
import {validId,type FriendRoomAction} from '../lib/friends/types'

export type Live = Snapshot & { token:string }
export type Panel = MahjongPanel|'tutorial'|'learn'|'friends'|'notifications'|'chooseFriend'|'account'|'daily'|'weakness'|'drill'|'practice'|'results'|'cpu-list'|'cpu'|'coach'|'pick'|'help'|'install'|'rules'|'join'|'leave'|'resign'|null
const localKey='banbiyori-local-v1'
const cpuKey=(kind:Kind)=>'banbiyori-cpu-v1-'+kind
const practiceKey=(kind:Kind)=>'banbiyori-practice-v1-'+kind
export const preferenceKey=(kind:Kind)=>'banbiyori-settings-v1-'+kind
export function lastOpponent(kind:Kind):Opponent{
  const saved=read<Opponent>(preferenceKey(kind))
  return isOpponent(saved)?saved:{level:'normal',human:0}
}
export function savedPractice(kind:Kind){
  const t=read<Local>(practiceKey(kind))
  return t?.practice&&t.pos?.kind===kind&&!t.pos.outcome&&isOpponent(t.cpu)&&Array.isArray(t.history)?t:null
}
function savedSoloGames(){
  return games.flatMap(kind=>[read<Local>(cpuKey(kind)),savedPractice(kind),read<Local>(coachKey(kind))])
    .filter((t):t is Local=>!!t?.pos&&!t.pos.outcome&&isOpponent(t.cpu)&&Array.isArray(t.history))
    .sort((a,b)=>(b.updated??0)-(a.updated??0))
}
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('')
}
function read<T>(key:string):T|null {
  const player=activeBook()
  if(player){
    const raw=player.read(key)
    if(!raw)return null
    if(suspendedKey(key))return unpackGame(key,raw) as T|null
    try{return JSON.parse(raw) as T}catch{return null}
  }
  try{
    const raw=localStorage.getItem(key)
    if(!raw)return null
    if(key.startsWith(coachPrefix))return unpackGame(key,raw) as T|null
    const value=JSON.parse(raw)
    if(suspendedKey(key)&&value?.coach!==undefined)return null
    return value as T|null
  }catch{return null}
}
function store(key:string,data:unknown) {
  const player=activeBook()
  if(player){
    player.write(key,data===null?null:suspendedKey(key)?packGame(data as Local):JSON.stringify(data))
    return
  }
  try{
    if(data===null)localStorage.removeItem(key)
    else localStorage.setItem(key,key.startsWith(coachPrefix)?packGame(data as Local):JSON.stringify(data))
  }catch{}
}
export class RoomError extends Error{
  code:string
  constructor(code:string,message:string){super(message);this.code=code}
}
async function request(op:string,ticket:string,fields:Record<string,unknown>):Promise<Live|LiveMahjong>{
  const controller = new AbortController()
  const timeout=setTimeout(()=>controller.abort(),11500)
  try{
    const player=activeBook()
    const headers=new Headers({'Content-Type':'application/json'})
    if(player)headers.set(profileHeader,player.state.profile.tag)
    const res=await fetch('/api/room',{method:'POST',cache:'no-store',signal:controller.signal,headers,
      body:JSON.stringify({...fields,op,token:player?undefined:ticket,edition:2,mj:1})})
    const data=await res.json() as (Snapshot|MahjongSnapshot) & {error:string;message:string}
    if(player&&[401,403].includes(res.status)&&['changed','signed_out','no_profile'].includes(data.error)){
      player.close()
      throw new RoomError('session','ログインを確認してください。')
    }
    if(!res.ok)throw new RoomError(data.error,data.message||'通信できませんでした。')
    if(!['cancel','cancelInvite','declineInvite'].includes(op)&&!data.game)throw new Error()
    return {...data,token:ticket}
  }catch(e){
    if(e instanceof RoomError)throw e
    throw new RoomError('network','通信できません。接続を確認してもう一度お試しください。')
  }finally{clearTimeout(timeout)}
}
function setRoomURL(code?:string,inviteId?:string){
  const url=new URL(location.href)
  if(inviteId)url.searchParams.set('match',inviteId)
  else url.searchParams.delete('match')
  if(code&&!inviteId)url.searchParams.set('room',code)
  else url.searchParams.delete('room')
  if(location.href!==url.href)history.replaceState(history.state,'',url)
}
export function useTable() {
  const results=useResults()
  const {record}=results
  const [selected,setSelected]=useState<Kind>('reversi')
  const [goSize,setGoSize]=useState<GoSize>(9)
  const [live,setLive]=useState<Live|null>(null)
  const [local,setLocal]=useState<Local|null>(null)
  const [panel,setPanel]=useState<Panel>(null)
  const [code,setCode]=useState('')
  const [roomFailed,flagRoom]=useState(false)
  const [resume,setResume]=useState<Resume|null>(null)
  const [savedLocal,setSavedLocal]=useState<Local|null>(null)
  const [solos,setSolos]=useState<Local[]>([])
  const [quick,setQuick]=useState(false)
  const [cpuFailed,setCpuFailed]=useState(false)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [offline,setOffline]=useState(false)
  const [error,setError]=useState('')
  const lock=useRef(false)
  const epoch=useRef(0)
  const previous=useRef<Live|LiveMahjong|null>(null)
  const mj=useMahjong(!!panel||busy)
  const {accept:acceptMahjong,refresh:refreshMahjong,leave:leaveMahjong}=mj
  const pos=live?.game??local?.pos??null
  function show(p:Panel){if(lock.current)return;setPanel(p);setError('')}
  function open(kind:GameKind,solo=false){
    if(kind==='mahjong'){setQuick(solo);show(solo?'mj-cpu':'mj');return}
    setSelected(kind);setQuick(solo);show(solo?'cpu':'pick')
  }
  const home=useCallback(()=>{
    epoch.current++
    leaveMahjong();previous.current=null
    setLive(null);setLocal(null);setPanel(null);setError('');setOffline(false);setRoomURL()
    setResume(loadRoom().resume);setSavedLocal(read<Local>(localKey))
    setSolos(savedSoloGames());setCpuFailed(false)
  },[leaveMahjong])
  const saveLocal=useCallback((t:Local)=>{
    // A game resumed from a previous release may not have an ID yet.
    const next={...t,id:t.id??newResultId(),...(t.cpu?{updated:Date.now()}:{})}
    if(next.pos.outcome)record(localResult(next))
    const key=t.coach?coachKey(t.pos.kind):t.practice?practiceKey(t.pos.kind):t.cpu?cpuKey(t.pos.kind):localKey
    store(key,t.pos.outcome?null:next)
    setLocal(next);setPanel(null);setError('');setCpuFailed(false)
  },[record])
  function startLocal(cpu?:Opponent){
    if(cpu)store(preferenceKey(selected),cpu)
    saveLocal(start(selected,selected==='go'?goSize:undefined,cpu))
    setRoomURL()
  }
  function startCoached(cpu:Opponent,n:GoSize){
    saveLocal(startCoach(selected,selected==='go'?n:undefined,cpu))
    setRoomURL()
  }
  function advanceCoach(){
    if(local?.coach?.note&&!local.pos.outcome&&!panel)saveLocal(continueCoach(local))
  }
  function startPractice(position:Position,cpu:Opponent){
    const next=practice(position,cpu)
    home()
    setSelected(position.kind)
    saveLocal(next)
  }
  function undo(){
    if(local?.history.length)saveLocal(takeBack(local))
  }
  function replay(){
    if(local)saveLocal(restart(local))
  }
  const thinking=cpuTurn(local)
  // Cancel before paint when the board changes or a dialog opens.
  useLayoutEffect(()=>{
    if(!local||!thinking||panel||cpuFailed)return
    return startThinking(local,saveLocal,()=>{
      setCpuFailed(true)
      setError('CPUの手を計算できませんでした。もう一度お試しください。')
    })
  },[local,thinking,panel,saveLocal,cpuFailed])
  const accept=useCallback((next:Live|LiveMahjong)=>{
    const old=previous.current
    if(old?.token===next.token && old.code===next.code && old.version>next.version)return
    if(old?.token===next.token&&old.round!==next.round)setPanel(null)
    if(old!==next)previous.current=next
    setOffline(false)
    flagRoom(!rememberRoom(next))
    if('table' in next){acceptMahjong(next);return}
    setLive(curr=>curr?.version===next.version && curr.code===next.code?curr:next)
    if(next.game.outcome)record(onlineResult(next))
  },[record,acceptMahjong])
  const run=useCallback(async(task:()=>Promise<void>,target:RoomTarget)=>{
    if(lock.current)return
    const id=epoch.current
    lock.current=true;setError('');setBusy(true)
    try{await task()}catch(e){
      if(epoch.current!==id)return
      // A mahjong move may have reached the room even if its reply was
      // lost. A read started before this failure cannot confirm the rack.
      if(target===previous.current&&target.table){
        epoch.current++
        setOffline(true)
      }
      if(e instanceof RoomError&&['missing','denied','inviteGone'].includes(e.code)){
        clearRoom(target)
        setResume(loadRoom().resume)
        if(new URL(location.href).searchParams.has('match'))setRoomURL()
      }
      setError(e instanceof Error?e.message:'もう一度お試しください。')
    }finally{lock.current=false;setBusy(false)}
  },[])
  const connect=useCallback((op:'create'|'join'|'read'|'invite'|FriendRoomAction,key:string,fields:Record<string,unknown>&RoomTarget)=>run(async()=>{
    const current=epoch.current
    const next=await request(op,key,fields)
    if(epoch.current!==current)return
    if(op==='declineInvite'||op==='cancelInvite'){
      clearRoom(fields)
      setResume(loadRoom().resume)
      return
    }
    previous.current=null;accept(next);setPanel(null);setRoomURL(next.code,next.invitation?.id)
  },{...fields,token:key}),[accept,run])
  function invite(friendId:string,kind:GameKind,options?:RoomOptions){
    return connect('invite','',{friendId,kind,...options,size:kind==='go'?goSize:undefined})
  }
  function invited(op:FriendRoomAction,inviteId:string){
    return connect(op,'',{inviteId})
  }
  function join(){
    if(!/^\d{6}$/.test(code)){setError('6桁の部屋番号を入力してください。');return}
    const key=ticketFor(code)||token()
    // Persist the ticket before joining so a lost response can be retried from this device.
    rememberTicket(code,key)
    void connect('join',key,{code})
  }
  function resumeMahjong(s:Parameters<typeof mj.resume>[0]){
    show(null)
    if(!mj.resume(s))setError('中断した麻雀が変更されたため、一覧を更新しました。')
  }
  function createMahjong(options:RoomOptions){void connect('create',token(),{kind:'mahjong',...options})}
  function create(){void connect('create',token(),{kind:selected,size:selected==='go'?goSize:undefined})}
  function resumeRoom(){
    if(!resume)return
    setRoomURL(resume.code,resume.inviteId)
    if(resume.inviteId)void invited('openInvite',resume.inviteId)
    else void connect('read',resume.token??'',{code:resume.code,table:resume.table})
  }
  function submitMahjong(op:'move'|'cancel'|'resign'|'next'|'rematch',key?:string){
    const now=mj.live
    if(!now||now!==previous.current)return
    return run(async()=>{
      const id=epoch.current
      const next=op==='cancel'&&now.invitation?
        await request('cancelInvite',now.token,{inviteId:now.invitation.id}):
        await request(op,now.token,{code:now.code,version:now.version,table:now.table,key})
      if(epoch.current!==id)return
      setPanel(null)
      if(op==='cancel'){
        cancelSeat(now);home()
      }else accept(next)
    },now)
  }
  function submit(op:'move'|'cancel'|'rematch'|'resign',action?:Action) {
    if(!live)return
    return run(async()=>{
      const id=epoch.current
      const next=await request(op,live.token,{code:live.code,version:live.version,action})
      if(epoch.current!==id)return
      setPanel(null)
      if(op==='cancel'){
        cancelSeat(live);home()
      }else accept(next)
    },live)
  }
  function move(a:Action){
    if(!pos||busy||pos.outcome||local?.coach?.note)return
    try{
      if(live){
        if(!live.paired||(!pos.go?.review&&live.side!==pos.turn))return
        if(pos.go)play(pos,a,live.side)
        void submit('move',a)
      }else if(local&&!thinking)saveLocal(localTurn(local,a))
    }catch(e){
      if(!(e instanceof Illegal))throw e
      setError(e.message||'その手は指せません。')
    }
  }
  function resign(){
    if(live)void submit('resign')
    else if(local)saveLocal(surrender(local))
  }
  useEffect(()=>{
    // Only the active mount may restore browser state or follow an invitation.
    let active=true
    queueMicrotask(()=>{
      if(!active)return
      setReady(true);refreshMahjong();setSolos(savedSoloGames())
      const {resume:last,finished}=loadRoom(),saved=read<Local>(localKey)
      if(finished)record(onlineResult(finished))
      if(last&&last.expires>Date.now())setResume(last)
      else if(last)clearRoom(last)
      if(saved?.pos&&!saved.pos.outcome)setSavedLocal(saved)
      const url=new URL(location.href)
      const id=url.searchParams.get('room'),inviteId=url.searchParams.get('match')
      if(activeBook()&&validId(inviteId)){
        void connect('openInvite','',{inviteId})
        return
      }
      if(activeBook()&&url.searchParams.get('friends')==='1'){
        const settings=url.searchParams.get('notifications')==='1'
        url.searchParams.delete('notifications')
        url.searchParams.delete('friends')
        history.replaceState(history.state,'',url)
        setPanel(settings?'notifications':'friends')
        return
      }
      if(id&&/^\d{6}$/.test(id)){
        setCode(id)
        setPanel('join')
        if(last?.code===id && last.expires>Date.now())void connect('read',last.token??'',{code:id,table:last.table})
      }
    })
    return ()=>{active=false}
  },[connect,record,refreshMahjong])
  const online=live??mj.live
  const room=online?.code,key=online?.token,table=mj.live?.table
  useEffect(()=>{
    // A resumed member seat has no guest ticket. Poll it using the
    // platform identity just like a newly created signed-in seat.
    if(!room||key===undefined||(!key&&!activeBook()))return
    let disposed=false,timer:number,fetching=false,failures=0,readNext=false
    const poll=async()=>{
      if(disposed||fetching||document.hidden)return
      fetching=true;clearTimeout(timer)
      const id=epoch.current
      try{
        const prev=previous.current
        // Another participant may have advanced the CPUs, or our response
        // may be lost. Read the new revision before attempting another tick.
        const tick=!!prev&&'table' in prev&&prev.tick&&!lock.current&&!readNext
        readNext=tick
        const next=await request(tick?'tick':'read',key,{code:room,table,version:prev?.version})
        readNext=false
        if(disposed||epoch.current!==id)return
        if(previous.current?.version!==next.version){accept(next);setError('')}
        else setOffline(false)
        failures=0
      }catch(e){
        if(disposed||epoch.current!==id)return
        if(e instanceof RoomError&&['denied','missing'].includes(e.code)){
          const ended=previous.current?.invitation&&!previous.current.paired
          clearRoom({code:room,token:key,table})
          home();setError(ended?'招待は終了しました。相手が見送ったか、招待の期限が切れています。':e.message);return
        }
        const conflict=e instanceof RoomError&&e.code==='conflict'
        if(table||!conflict)setOffline(true)
        if(!conflict)failures++
      }finally{
        fetching=false
        const snapshot=previous.current
        const delay=failures?Math.min(10000,failures*1800):snapshot&&'table' in snapshot?snapshot.tick?450:snapshot.view?.options.length?2400:1250:
          snapshot?.paired&&snapshot.side===snapshot.game.turn&&!snapshot.game.outcome?3200:1450
        if(!disposed&&!document.hidden)timer=window.setTimeout(poll,delay)
      }
    }
    timer=window.setTimeout(poll,950)
    const wake=()=>{if(!document.hidden)void poll()}
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    return ()=>{disposed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)}
  },[room,key,accept,table,home])
  function retryRoom(){if(online)flagRoom(!rememberRoom(online))}
  return {pos,live,local,mj,online,roomFailed,retryRoom,resumeMahjong,active:!!pos||mj.active,createMahjong,submitMahjong,results,selected,goSize,setGoSize,code,setCode,open,home,startLocal,startCoached,advanceCoach,startPractice,undo,show,panel,move,resign,
    join,create,invite,invited,submit,resume,resumeRoom,savedLocal,saveLocal,error,setError,busy,ready,offline,
    replay,solos,quick,thinking,cpuFailed,retryCpu:()=>{setError('');setCpuFailed(false)}}
}
