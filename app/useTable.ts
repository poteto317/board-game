'use client'
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react'
import {pollDelayFor} from './roomPoll'
import {isUnoGameKind,unoCreateFields,unoPanelKey,unoPollResolved,unoRoomIsUno,type UnconfirmedUno} from '../lib/uno/clientBridge'
import type {TagPanel} from './tag/Tag'
import type {BilliardsPanel} from './billiards/Billiards'
import type {Move as BilliardsMove} from '../lib/billiards/game'
import type {UnoPanel} from './uno/Uno'
import type {Options as UnoOptions} from '../lib/uno/room'
import type {Move as UnoMove} from '../lib/uno/game'
import type {BowlingPanel} from './bowling/Bowling'
import type {Shot as BowlingShot} from '../lib/bowling/game'
import type {MemoryPanel} from './memory/Memory'
import type {SpeedPanel} from './speed/Speed'
import type {HockeyPanel} from './hockey/Hockey'
import {usePoker,type PokerPanel,type LivePoker} from './poker/usePoker'
import type {Options as PkOptions} from '../lib/poker/room'
import type {Move as PokerMove} from '../lib/poker/model'
import {useDaifugo,type DfPanel,type LiveDaifugo} from './daifugo/useDaifugo'
import type {Options as DfOptions} from '../lib/daifugo/room'
import type {Move} from '../lib/daifugo/model'
import {canRenewVote} from '../lib/tableVote'
import {useMahjong,type MahjongPanel,type RoomOptions,type LiveMahjong} from './mahjong/useMahjong'
import type {GoSize} from '../lib/go'
import { play, Illegal, type Kind, type GameKind, type Action, type Position } from '../lib/game'
import {continueCoach,cpuTurn,localTurn,practice,restart,start,startCoach,surrender,takeBack,type Local} from '../lib/local'
import type {Opponent} from '../lib/cpu/level'
import {startThinking} from './cpuTurn'
import {localResult,newResultId,onlineResult} from '../lib/results'
import {activeBook} from '../lib/player/book'
import {RoomError,request,type LiveUno,type LiveBowling,type LiveBilliards,type LiveMemory,type LiveSpeed,type LiveHockey,type LiveTag,type Connection} from './roomClient'
import type {RoomKind} from '../lib/roomKinds'
import {rememberOpponent,savedShared,savedSoloGames,saveSuspended} from '../lib/player/localGames'
import {useResults} from './useResults'
import {cancelSeat,clearRoom,isTableRoom,keepTableSeat,tableVotePending,hockeyVotePending,speedVotePending,keepPokerSeat,pokerVotePending,keepUnoSeat,rejectUnoRematch,unoVotePending,loadRoom,rememberRoom,rememberTicket,roomSummary,ticketFor,watchSeatRemoval,type RoomSummary,type RoomTarget} from '../lib/roomResume'
import type { Snapshot } from '../lib/rooms'
import {validId,type FriendRoomAction} from '../lib/friends/types'

export type Live = Snapshot & { token:string }
export type Panel = UnoPanel|'un-friend'|BowlingPanel|'bw-friend'|BilliardsPanel|'bl-friend'|MemoryPanel|'mm-friend'|SpeedPanel|'sp-friend'|TagPanel|'tg-friend'|HockeyPanel|'hk-friend'|PokerPanel|DfPanel|MahjongPanel|'jigsaw'|'settings'|'tutorial'|'learn'|'friends'|'notifications'|'chooseFriend'|'account'|'daily'|'weakness'|'drill'|'practice'|'results'|'cpu-list'|'cpu'|'coach'|'pick'|'help'|'install'|'rules'|'join'|'leave'|'resign'|null
function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)),n=>n.toString(16).padStart(2,'0')).join('')
}
async function agreeNext(now:LiveDaifugo|LivePoker|LiveUno,isCurrent:()=>boolean){
  const {code,table,token,seat}=now
  const book=activeBook()
  const valid=()=>isCurrent()&&book===activeBook()
  let sent=now
  for(;;){
    try{
      return await request('next',token,{code,table,version:sent.version})
    }catch(e){
      if(!(e instanceof RoomError&&e.code==='conflict')||!valid())throw e
      const latest=await request('read',token,{code,table})
      if(!valid()||!('df' in latest||'pk' in latest||unoRoomIsUno(latest))||latest.game.kind!==now.game.kind||
        latest.code!==code||latest.table!==table||latest.seat!==seat)throw e
      if(latest.round!==now.round||latest.votes.includes(seat))return latest
      if(!canRenewVote(sent,latest))throw e
      sent=latest
    }
  }
}
function setRoomURL(code?:string,inviteId?:string){
  const url=new URL(location.href)
  if(inviteId)url.searchParams.set('match',inviteId)
  else url.searchParams.delete('match')
  if(code&&!inviteId)url.searchParams.set('room',code)
  else url.searchParams.delete('room')
  if(location.href!==url.href)history.replaceState(history.state,'',url)
}
// Invalidate replies before a guest page can enter the back/forward cache.
// Visibility can return before React has replaced the old polling effect.
function useRoomLifetime(){
  const epoch=useRef(0)
  const suspended=useRef(false)
  const invalidate=useCallback(()=>{epoch.current++},[])
  useLayoutEffect(()=>{
    suspended.current=false
    function discard(){
      suspended.current=true
      invalidate()
    }
    function hide(event:PageTransitionEvent){
      if(event.persisted)discard()
    }
    if(!activeBook())window.addEventListener('pagehide',hide)
    return ()=>{
      window.removeEventListener('pagehide',hide)
      discard()
    }
  },[invalidate])
  return {epoch,suspended,invalidate}
}

export function useTable(externalDialog=false) {
  const results=useResults()
  const {record}=results
  const [selected,setSelected]=useState<Kind>('reversi')
  const [goSize,setGoSize]=useState<GoSize>(9)
  const [tag,setTag]=useState<LiveTag|null>(null)
  const [uno,setUno]=useState<LiveUno|null>(null)
  const [bowling,setBowling]=useState<LiveBowling|null>(null)
  const [billiards,setBilliards]=useState<LiveBilliards|null>(null)
  const [memory,setMemory]=useState<LiveMemory|null>(null)
  const [speed,setSpeed]=useState<LiveSpeed|null>(null)
  const [hockey,setHockey]=useState<LiveHockey|null>(null)
  const [live,setLive]=useState<Live|null>(null)
  const [local,setLocal]=useState<Local|null>(null)
  const [panel,setPanel]=useState<Panel>(null)
  const [coachPreset,setCoachPreset]=useState<Opponent>()
  const [coachSize,setCoachSize]=useState<GoSize>(9)
  const [code,setCode]=useState('')
  const [roomFailed,flagRoom]=useState(false)
  const [resume,setResume]=useState<RoomSummary|null>(null)
  useEffect(()=>watchSeatRemoval(()=>setResume(null)),[])
  const [savedLocal,setSavedLocal]=useState<Local|null>(null)
  const [solos,setSolos]=useState<Local[]>([])
  const [quick,setQuick]=useState(false)
  const [cpuFailed,setCpuFailed]=useState(false)
  const [ready,setReady]=useState(false)
  const [busy,setBusy]=useState(false)
  const [offline,setOffline]=useState(false)
  const [error,setError]=useState('')
  const lock=useRef(false)
  const {epoch,suspended,invalidate}=useRoomLifetime()
  const previous=useRef<Exclude<Connection,LiveTag>|null>(null)
  const unconfirmedVote=useRef<LiveMemory|LiveBilliards|LiveBowling|null>(null)
  const unconfirmedUno=useRef<UnconfirmedUno|null>(null)
  const dialogOpen=!!panel||externalDialog
  const pk=usePoker(dialogOpen||busy)
  const {accept:acceptPoker,leave:leavePoker}=pk
  const df=useDaifugo(dialogOpen||busy)
  const {accept:acceptDaifugo,leave:leaveDaifugo}=df
  const mj=useMahjong(dialogOpen||busy)
  const {accept:acceptMahjong,refresh:refreshMahjong,leave:leaveMahjong}=mj
  const pos=live?.game??local?.pos??null
  function show(p:Panel){if(lock.current)return;setPanel(p);setError('')}
  function openUno(){const key=unoPanelKey('menu');if(key)show(key)}
  function openUnoCpu(){const key=unoPanelKey('cpu');if(key)show(key)}
  function openUnoLearn(){const key=unoPanelKey('learn');if(key)show(key)}
  function open(kind:GameKind,solo=false){
    if(kind==='poker'){setQuick(solo);show(solo?'pk-cpu':'pk');return}
    if(kind==='daifugo'){setQuick(solo);show(solo?'df-cpu':'df');return}
    if(kind==='mahjong'){setQuick(solo);show(solo?'mj-cpu':'mj');return}
    setSelected(kind);setQuick(solo);show(solo?'cpu':'pick')
  }
  const home=useCallback(()=>{
    invalidate()
    unconfirmedVote.current=null
    unconfirmedUno.current=null
    leavePoker();leaveDaifugo();leaveMahjong();previous.current=null
    setTag(null);setUno(null);setBowling(null);setBilliards(null);setMemory(null);setSpeed(null);setHockey(null);setLive(null);setLocal(null);setPanel(null);setError('');setOffline(false);setRoomURL()
    setCode('')
    setResume(roomSummary());setSavedLocal(savedShared())
    setSolos(savedSoloGames());setCpuFailed(false)
  },[invalidate,leaveMahjong,leaveDaifugo,leavePoker])
  const saveLocal=useCallback((t:Local)=>{
    // A game resumed from a previous release may not have an ID yet.
    const next={...t,id:t.id??newResultId(),...(t.cpu?{updated:Date.now()}:{})}
    if(next.pos.outcome)record(localResult(next))
    saveSuspended(next)
    setLocal(next);setPanel(null);setError('');setCpuFailed(false)
  },[record])
  function startLocal(cpu?:Opponent){
    if(cpu)rememberOpponent(selected,cpu)
    saveLocal(start(selected,selected==='go'?goSize:undefined,cpu))
    setRoomURL()
  }
  // A lesson has its own board size. Changing it leaves normal games alone.
  function openCoachSetup(preset?:Opponent,size:GoSize=9){
    if(lock.current)return
    setCoachPreset(preset)
    setCoachSize(size)
    show('coach')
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
    if(!local||!thinking||dialogOpen||cpuFailed)return
    return startThinking(local,saveLocal,()=>{
      setCpuFailed(true)
      setError('CPUの手を計算できませんでした。もう一度お試しください。')
    })
  },[local,thinking,dialogOpen,saveLocal,cpuFailed])
  const accept=useCallback((next:Connection)=>{
    const old=previous.current
    const sameTable=old&&'table' in old&&'table' in next?old.table===next.table:true
    if(old?.token===next.token && old.code===next.code && sameTable && old.version>next.version)return
    if(old?.token===next.token&&(old.round!==next.round||!sameTable))setPanel(null)
    // A resignation is confirmed for a specific position. Discard a stale
    // confirmation if a recovered response or another device advanced it.
    if(old&&'df' in old&&'df' in next&&(old.table!==next.table||old.seat!==next.seat||
      old.round!==next.round||old.view?.ply!==next.view?.ply)){
      setPanel(p=>p==='df-resign'?null:p)
    }
    // After a guest leaves the table, only the renewed seat may be
    // restored. Keep later votes from rebuilding the finished hand.
    if(('pk' in next&&pokerVotePending(next)||unoRoomIsUno(next)&&unoVotePending(next))&&!activeBook()&&
      (!old||('pk' in old||unoRoomIsUno(old))&&old.game.outcome&&!old.view)){
      next={...next,view:undefined,record:undefined}
    }
    setOffline(false)
    if('tg' in next){
      flagRoom(!rememberRoom(next))
      setTag(next)
      return
    }
    unconfirmedVote.current=null
    unconfirmedUno.current=null
    if(old!==next)previous.current=next
    if('sp' in next){
      flagRoom(!rememberRoom(next))
      setSpeed(next)
      return
    }
    if('hk' in next){
      // The paired arena manages its own seat across rounds.
      flagRoom(!next.paired&&!rememberRoom(next))
      setHockey(next)
      return
    }
    flagRoom(!rememberRoom(next))
    if(unoRoomIsUno(next)){setUno(next);return}
    if('bw' in next){setBowling(next);return}
    if('bl' in next){setBilliards(next);return}
    if('mm' in next){setMemory(next);return}
    if('pk' in next){acceptPoker(next);return}
    if('df' in next){acceptDaifugo(next);return}
    if('table' in next){acceptMahjong(next);return}
    setLive(curr=>curr?.version===next.version && curr.code===next.code?curr:next)
    if(next.game.outcome)record(onlineResult(next))
  },[record,acceptMahjong,acceptDaifugo,acceptPoker])
  const run=useCallback(async(task:()=>Promise<void>,target:RoomTarget)=>{
    if(lock.current||suspended.current)return
    const id=epoch.current
    lock.current=true;setError('');setBusy(true)
    try{await task()}catch(e){
      if(epoch.current!==id)return
      // A table action may have reached the room even if its reply was
      // lost. Ignore polls that started before this failure.
      const current=previous.current
      if(current&&target===current&&unoRoomIsUno(current)&&e instanceof RoomError&&e.code==='noRematch'){
        flagRoom(!rejectUnoRematch(current))
      }else if(current&&target===current&&isTableRoom(current)&&e instanceof RoomError&&e.code==='noRematch'){
        // A definitive refusal does not advance the server revision. Undo
        // the provisional seat now, even if subsequent polls are unchanged.
        flagRoom(!rememberRoom(current))
      }else if(target===current&&target.table){
        const unknownOutcome=!(e instanceof RoomError)||['network','unavailable'].includes(e.code)
        // Definitive UNO rejections (400/403/409) must not mark the room offline or start re-read reconciliation.
        if(!unoRoomIsUno(current)||unknownOutcome){
          invalidate()
          if(isTableRoom(current)&&current.game.outcome)unconfirmedVote.current=current
          if(unoRoomIsUno(current))unconfirmedUno.current={version:current.version,table:current.table,round:current.round,ply:current.view?.ply??-1}
          setOffline(true)
        }
      }
      if(e instanceof RoomError&&['missing','denied','inviteGone'].includes(e.code)){
        clearRoom(target)
        setResume(roomSummary())
        if(new URL(location.href).searchParams.has('match'))setRoomURL()
      }
      setError(e instanceof Error?e.message:'もう一度お試しください。')
    }finally{lock.current=false;setBusy(false)}
  },[epoch,suspended,invalidate])
  const connect=useCallback((op:'create'|'join'|'read'|'invite'|FriendRoomAction,key:string,fields:Record<string,unknown>&RoomTarget)=>run(async()=>{
    const current=epoch.current
    // A completed hockey match may have a large replay. Open the room
    // first on re-entry, then let its arena retrieve any missing detail.
    const summary=activeBook()&&['read','join','acceptInvite','openInvite'].includes(op)
    const retryable=fields.kind==='speed'||fields.kind==='tag'
    const creating=retryable&&(op==='create'||op==='invite')
    const accepting=retryable&&op==='acceptInvite'
    const command=creating?{...fields,key:newResultId()}:summary?{...fields,summary:true}:fields
    const owner=activeBook()
    const valid=()=>epoch.current===current&&activeBook()===owner
    let next:Connection
    try{next=await request(op,key,command)}catch(e){
      // An acceptance is bound to the recipient and the same invitation.
      // The server returns the original seat if the first request succeeded.
      if(!(e instanceof RoomError)||!valid()||!(creating||accepting)||
          !(['network','unavailable'].includes(e.code)||accepting&&e.code==='conflict'))throw e
      next=await request(op,key,command)
    }
    if(!valid())return
    if(op==='declineInvite'||op==='cancelInvite'){
      clearRoom(fields)
      setResume(roomSummary())
      return
    }
    // A guest may return to a game still in progress, but cannot retrieve
    // a record after leaving the table. Live polling still shows the finish.
    if(!activeBook()&&(op==='join'||op==='read')&&next.game.outcome&&!pokerVotePending(next)&&!unoVotePending(next)&&!hockeyVotePending(next)&&!speedVotePending(next)&&!tableVotePending(next)){
      clearRoom(next)
      home()
      setError('この部屋の対局は終了しました。')
      return
    }
    previous.current=null;accept(next);setPanel(null)
    // Guest seats live only in this page. Never reopen an old joining form
    // from browser history after the ticket has been discarded.
    if(('sp' in next||unoRoomIsUno(next)||isTableRoom(next))&&!owner)setRoomURL()
    else if('tg' in next)setRoomURL(owner&&!next.privateRoom?next.code:undefined)
    else setRoomURL(next.code,next.invitation?.id)
  },{...fields,token:key}),[accept,epoch,home,run])
  function invite(friendId:string,kind:RoomKind,options?:RoomOptions|DfOptions|PkOptions|UnoOptions){
    return connect('invite','',{friendId,kind,...options,size:kind==='go'?goSize:undefined})
  }
  function invited(op:FriendRoomAction,inviteId:string,kind?:RoomKind){
    return connect(op,'',{inviteId,...(kind==='tag'||kind==='speed')?{kind}:{}})
  }
  function join(){
    if(!/^\d{6}$/.test(code)){setError('6桁の部屋番号を入力してください。');return}
    const key=ticketFor(code)||token()
    // Reuse the same ticket in this page if the join response is lost.
    rememberTicket(code,key)
    void connect('join',key,{code})
  }
  function resumeMahjong(s:Parameters<typeof mj.resume>[0]){
    show(null)
    if(!mj.resume(s))setError('中断した麻雀が変更されたため、一覧を更新しました。')
  }
  function createUno(options:UnoOptions){
    const fields=unoCreateFields(options)
    if(!fields)return
    void connect('create',token(),fields)
  }
  function submitUno(op:'move'|'resign'|'next',move?:UnoMove){
    return submitTable(uno,op,{move})
  }
  function createBowling(){void connect('create',token(),{kind:'bowling'})}
  function submitBowling(op:'move'|'resign'|'rematch',move?:BowlingShot){
    return submitTable(bowling,op,{move})
  }
  function createBilliards(){void connect('create',token(),{kind:'billiards'})}
  function submitBilliards(op:'move'|'resign'|'rematch',move?:BilliardsMove){
    return submitTable(billiards,op,{move})
  }
  function createMemory(){void connect('create',token(),{kind:'memory'})}
  function submitMemory(op:'move'|'resign'|'rematch',move?:number){
    return submitTable(memory,op,{move})
  }
  function createSpeed(){void connect('create',token(),{kind:'speed'})}
  function createTag(){void connect('create',token(),{kind:'tag'})}
  function createHockey(){void connect('create',token(),{kind:'hockey'})}
  function createPoker(options:PkOptions){void connect('create',token(),{kind:'poker',...options})}
  function createDaifugo(options:DfOptions){void connect('create',token(),{kind:'daifugo',...options})}
  function createMahjong(options:RoomOptions){void connect('create',token(),{kind:'mahjong',...options})}
  function create(){void connect('create',token(),{kind:selected,size:selected==='go'?goSize:undefined})}
  useEffect(()=>{
    if(!resume)return
    const timer=window.setTimeout(()=>setResume(roomSummary()),Math.min(86400000,Math.max(0,resume.expires-Date.now())))
    return ()=>window.clearTimeout(timer)
  },[resume])
  function resumeRoom(){
    if(!resume)return
    const {resume:current}=loadRoom()
    if(!current||resume.code!==current.code||resume.table!==current.table||resume.inviteId!==current.inviteId){
      setResume(roomSummary(current))
      return
    }
    if(current.game.kind!=='tag'&&(current.game.kind!=='speed'&&current.game.kind!=='memory'&&current.game.kind!=='billiards'&&current.game.kind!=='bowling'&&!isUnoGameKind(current.game.kind)||activeBook()))setRoomURL(current.code,current.inviteId)
    if(current.inviteId)void invited('openInvite',current.inviteId)
    else void connect('read',current.token??'',{code:current.code,table:current.table})
  }
  function submitPoker(op:'move'|'cancel'|'next',move?:PokerMove){
    return submitTable(pk.live,op,{move})
  }
  function submitDaifugo(op:'move'|'cancel'|'resign'|'next',move?:Move){
    return submitTable(df.live,op,{move})
  }
  function submitMahjong(op:'move'|'cancel'|'resign'|'next'|'rematch',key?:string){
    return submitTable(mj.live,op,{key})
  }
  function submitTable(now:LiveUno|LiveBowling|LiveBilliards|LiveMemory|LiveSpeed|LiveHockey|LiveDaifugo|LivePoker|LiveMahjong|null,op:string,fields:{move?:Move|PokerMove|UnoMove|BilliardsMove|BowlingShot|number;key?:string}){
    if(!now||now!==previous.current)return
    return run(async()=>{
      const id=epoch.current
      if(op==='rematch'&&isTableRoom(now))flagRoom(!keepTableSeat(now))
      if(op==='next'&&unoRoomIsUno(now)){
        flagRoom(!keepUnoSeat(now))
        let next:Connection
        try{
          next=await agreeNext(now,()=>epoch.current===id&&!suspended.current)
        }catch(e){
          // Definitive failures (400 invalid, !canRenewVote 409 conflict, etc.)
          // never trigger verifyUno reconciliation; roll back keepUnoSeat now.
          if(epoch.current===id&&now===previous.current&&!unoVotePending(now)&&e instanceof RoomError&&
            !['network','unavailable','missing','denied','inviteGone','noRematch'].includes(e.code)){
            flagRoom(!rejectUnoRematch(now))
          }
          throw e
        }
        if(epoch.current!==id)return
        setPanel(null)
        accept(next)
        return
      }
      if(op==='next'&&'pk' in now)keepPokerSeat(now)
      const next=op==='next'&&('df' in now||'pk' in now)?
        await agreeNext(now,()=>epoch.current===id&&!suspended.current):
        op==='cancel'&&now.invitation?
        await request('cancelInvite',now.token,{inviteId:now.invitation.id}):
        await request(op,now.token,{code:now.code,version:now.version,table:now.table,...fields})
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
      const {resume:last}=loadRoom(),saved=savedShared()
      setResume(roomSummary(last))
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
      if(activeBook()&&!id&&url.searchParams.get('jigsaw')==='1'){
        url.searchParams.delete('jigsaw')
        history.replaceState(history.state,'',url)
        setPanel('jigsaw')
        return
      }
      if(id&&/^\d{6}$/.test(id)){
        setCode(id)
        setPanel('join')
        if(last?.code===id)void connect('read',last.token??'',{code:id,table:last.table})
      }
    })
    return ()=>{active=false}
  },[connect,refreshMahjong])
  const online=live??mj.live??df.live??pk.live??hockey??speed??memory??billiards??bowling??uno
  // Once everyone is seated the real-time game owns the only polling loop.
  const room=speed?.paired||hockey?.paired?undefined:online?.code,key=online?.token,table=online&&'table' in online?online.table:undefined
  useEffect(()=>{
    // A resumed member seat has no guest ticket. Poll it using the
    // platform identity just like a newly created signed-in seat.
    if(!room||key===undefined||(!key&&!activeBook()))return
    let disposed=false,timer:number,fetching=false,failures=0,readNext=false
    const poll=async()=>{
      if(disposed||suspended.current||fetching||document.hidden)return
      fetching=true;clearTimeout(timer)
      const id=epoch.current
      try{
        const prev=previous.current
        // Another participant may have advanced the CPUs, or our response
        // may be lost. Read the new revision before attempting another tick.
        const tick=!!prev&&'tick' in prev&&prev.tick&&!lock.current&&!readNext&&!unconfirmedUno.current
        readNext=tick
        const next=await request(tick?'tick':'read',key,{code:room,table,version:prev?.version})
        readNext=false
        if(disposed||epoch.current!==id)return
        // A waiting tab can wake after a different screen has claimed
        // this seat. Only an explicit entry may claim it back.
        if(prev&&'sp' in prev&&!prev.paired&&'sp' in next&&prev.table===next.table&&
          prev.seat===next.seat&&prev.generation!==next.generation){
          home()
          setError('別の画面で操作を開始しました。')
          return
        }
        // Reconcile a failed replay once, after a fresh read. A request
        // dropped before delivery leaves the server version unchanged.
        const verifyVote=prev&&prev===unconfirmedVote.current&&!lock.current
        const verifyUno=unoPollResolved(unconfirmedUno.current,next,lock.current)
        if(previous.current?.version!==next.version||verifyVote||verifyUno){
          if(verifyUno&&!activeBook()&&unoRoomIsUno(next)&&next.game.outcome&&!unoVotePending(next))flagRoom(!rejectUnoRematch(next))
          accept(next);setError('')
        }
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
        const delay=pollDelayFor(snapshot,failures,!!snapshot&&isTableRoom(snapshot))
        if(!disposed&&!suspended.current&&!document.hidden)timer=window.setTimeout(poll,delay)
      }
    }
    timer=window.setTimeout(poll,950)
    const wake=()=>{if(!document.hidden)void poll()}
    document.addEventListener('visibilitychange',wake)
    window.addEventListener('online',wake)
    return ()=>{disposed=true;clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)}
  },[room,key,accept,table,home,epoch,suspended])
  function cancelWaiting(){
    if(!online||online.paired)return
    return 'table' in online?submitTable(online,'cancel',{}):submit('cancel')
  }
  function retryRoom(){const room=online??tag;if(room)flagRoom(!rememberRoom(room))}
  return {pos,live,local,mj,df,pk,uno,openUno,openUnoCpu,openUnoLearn,createUno,submitUno,billiards,createBilliards,submitBilliards,bowling,createBowling,submitBowling,memory,createMemory,submitMemory,speed,createSpeed,tag,createTag,hockey,createHockey,cancelWaiting,createPoker,submitPoker,submitDaifugo,createDaifugo,online,roomFailed,retryRoom,resumeMahjong,active:!!pos||!!uno||!!bowling||!!billiards||!!memory||!!speed||!!tag||!!hockey||mj.active||df.active||pk.active,createMahjong,submitMahjong,results,selected,goSize,setGoSize,code,setCode,open,home,startLocal,openCoachSetup,coachPreset,coachSize,startCoached,advanceCoach,startPractice,undo,show,panel,move,resign,
    join,create,invite,invited,submit,resume,resumeRoom,savedLocal,saveLocal,error,setError,busy,ready,offline,
    replay,solos,quick,thinking,cpuFailed,retryCpu:()=>{setError('');setCpuFailed(false)}}
}
