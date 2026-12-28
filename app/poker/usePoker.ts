import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {newResultId} from '../../lib/results'
import {decide} from '../../lib/poker/cpu'
import {describe,explain} from '../../lib/poker/coach'
import type {Move,Round} from '../../lib/poker/model'
import {activeBook} from '../../lib/player/book'
import {recordResult,type PokerResult} from '../../lib/poker/records'
import {capture} from '../../lib/poker/replay'
import type {Options,PokerSnapshot} from '../../lib/poker/room'
import {deal,nextHand,step} from '../../lib/poker/round'
import {view} from '../../lib/poker/view'

export type PokerPanel='pk'|'pk-drill'|'pk-room'|'pk-friend'|'pk-cpu'|'pk-coach'|'pk-shared'|'pk-learn'|'pk-guide'|'pk-leave'|'pk-roles'|'pk-log'
export type LivePoker=PokerSnapshot&{token:string}
export type LocalMode='cpu'|'coach'|'shared'
type Session={id:string;mode:LocalMode;options:Options;round:number;match:Round}
type Comment={seat:number;action:string;reason:string;cards?:number[]}

function lesson(s:Session,move:Move):Comment|undefined{
  if(s.mode!=='coach')return
  const seat=s.match.turn,prior=view(s.match,seat)
  return {seat,action:describe(prior,move),reason:explain(prior,move,seat===0),
    cards:seat===0&&move.key==='draw'?move.cards:undefined}
}

export function usePoker(blocked:boolean){
  const [session,set]=useState<Session|null>(null)
  const ref=useRef<Session|null>(null)
  const [live,showLive]=useState<LivePoker|null>(null)
  const [holder,reveal]=useState<number|null>(null)
  const [comment,show]=useState<Comment>()
  const [failed,warn]=useState(false)
  const [fast,speed]=useState(false)
  const [error,notify]=useState('')
  const match=session?.match
  const options=live?.options??session?.options
  const shared=session?.mode==='shared'
  const thinking=!!(session&&session.match.turn>=session.options.people)
  const curtain=shared&&!!match&&!match.result&&!thinking&&holder!==match.turn
  const seat=live?.seat??(shared?curtain||thinking||match?.result?-1:holder??-1:0)
  const current=useMemo(()=>live?.view??(match?view(match,seat):undefined),[live,match,seat])
  const leave=useCallback(()=>{
    ref.current=null
    set(null);showLive(null);reveal(null);show(undefined);notify('');speed(false);warn(false)
  },[])
  const accept=useCallback((data:LivePoker)=>{
    showLive(data)
    if(data.record){
      const wrongSeat=data.replay!==undefined&&data.replay?.seat!==data.seat
      if(!recordResult(data.record,wrongSeat?undefined:data.replay)||wrongSeat)warn(true)
    }
  },[])
  const update=useCallback((s:Session,note?:Comment)=>{
    ref.current=s
    set(s);show(note);notify('');reveal(null)
    const {mode,match:m,id,options:o}=s
    if(mode==='cpu'&&m.result&&activeBook()){
      const result:PokerResult={id,at:Date.now(),mode,variant:o.variant,
        count:o.count,level:o.level,delta:m.result.delta[0]}
      if(!recordResult(result,capture(m,0,result)))warn(true)
    }
  },[])
  function start(mode:LocalMode,o:Options){
    update({id:newResultId(),mode,options:o,round:1,match:deal(o.count,o.variant)})
  }
  function act(move:Move){
    if(!session||ref.current!==session||blocked||!match||thinking||comment||curtain||match.result)return
    try{
      update({...session,match:step(match,seat,move)},lesson(session,move))
    }catch{notify('この操作はできません。選択を確認してください。')}
  }
  function advance(){
    if(!session||ref.current!==session||blocked||comment||!session.match.result)return
    update({...session,id:newResultId(),round:session.round+1,match:nextHand(session.match)})
  }
  useLayoutEffect(()=>{
    if(!session||!thinking||blocked||comment||error)return
    const timer=window.setTimeout(()=>{
      if(ref.current!==session)return
      try{
        const m=session.match
        const {move}=decide(view(m,m.turn),session.options.level)
        update({...session,match:step(m,m.turn,move)},lesson(session,move))
      }catch{notify('CPUの手を計算できませんでした。')}
    },fast?130:900)
    return ()=>clearTimeout(timer)
  },[session,thinking,blocked,comment,error,fast,update])
  const names=live?.names??(session?Array.from({length:session.options.count},(_,i)=>
    i>=session.options.people?'CPU '+(i-session.options.people+1):shared?(i+1)+'番席':'あなた'):[])
  return {live,session,names,leave,accept,active:!!(live||session),options,current,comment,thinking,shared,curtain,
    failed,fast,speed,error,act,start,advance,retry:()=>notify(''),go:()=>show(undefined),openHand:()=>reveal(match?.turn??null)}
}
