import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react'
import {newResultId} from '../../lib/results'
import {decide} from '../../lib/daifugo/cpu'
import {explain as explainCpu,teach,type Commentary} from '../../lib/daifugo/explain'
import type {Move,Round} from '../../lib/daifugo/model'
import {readRules,recordResult,saveRules} from '../../lib/daifugo/records'
import type {DaifugoSnapshot,Options} from '../../lib/daifugo/room'
import {deal,step} from '../../lib/daifugo/round'
import type {Rules} from '../../lib/daifugo/rules'
import {cpuDelay} from './timing'
import {view} from '../../lib/daifugo/view'

export type DfPanel='df'|'df-cpu'|'df-coach'|'df-shared'|'df-room'|'df-friend'|'df-guide'|'df-learn'|'df-rules'|'df-leave'|'df-resign'|'df-log'
export type LiveDaifugo=DaifugoSnapshot&{token:string}
export type LocalMode='cpu'|'coach'|'shared'
type Session={id:string;mode:LocalMode;options:Options;round:number;match:Round}
export function useDaifugo(blocked:boolean){
  const [session,set]=useState<Session|null>(null)
  const ref=useRef<Session|null>(null)
  const [live,showLive]=useState<LiveDaifugo|null>(null)
  const [holder,reveal]=useState<number|null>(null)
  const [comment,explain]=useState<Commentary>()
  const [rules,select]=useState(readRules)
  const [failed,warn]=useState(false)
  const [fast,speed]=useState(false)
  const [error,notify]=useState('')
  const match=session?.match
  const active=!!(live||session)
  const options=live?.options??session?.options
  const shared=session?.mode==='shared'
  const thinking=!!(session&&!session.match.order&&session.match.turn>=session.options.people)
  const seat=live?.seat??(shared&&match&&!thinking&&!match.order?match.turn:0)
  const curtain=shared&&!match?.order&&!thinking&&holder!==seat
  const current=useMemo(()=>live?.view??(match?view(match,seat):undefined),[live,match,seat])
  const leave=useCallback(()=>{
    ref.current=null
    set(null);showLive(null);reveal(null);explain(undefined);notify('');speed(false)
  },[])
  const accept=useCallback((data:LiveDaifugo)=>{
    showLive(data)
    if(data.record&&!recordResult(data.record))warn(true)
  },[])
  function configure(next:Rules){
    select(next)
    warn(!saveRules(next))
  }
  function update(s:Session,note?:Commentary){
    ref.current=s
    set(s);explain(note);notify('')
    const {mode,match:m,id,options:o}=s
    if(mode==='shared'&&holder!==m.turn)reveal(null)
    if(mode==='cpu'&&(m.order||m.resigned.includes(0))){
      const quit=m.resigned.includes(0)
      if(!recordResult({id,at:Date.now(),mode,quit,rules:o.rules,level:o.level,count:o.count,
        place:quit?null:m.order!.indexOf(0)+1}))warn(true)
    }
  }
  function start(mode:LocalMode,o:Options,prior?:Session){
    const last=prior?.match
    const round=deal(o.count,o.rules,last?.order,undefined,last?(last.starter+1)%o.count:undefined)
    update({id:newResultId(),mode,options:o,round:(prior?.round??0)+1,match:round})
    reveal(null)
  }
  function act(move:Move){
    if(!session||ref.current!==session||!match||thinking||comment||curtain||match.order)return
    try{
      const note=session.mode==='coach'&&move.key!=='resign'?teach(view(match,seat),move):undefined
      update({...session,match:step(match,seat,move)},note)
    }catch{notify('この手は出せません。札を選び直してください。')}
  }
  function advance(){
    if(!session||ref.current!==session||!session.match.order)return
    start(session.mode,session.options,session)
  }
  useLayoutEffect(()=>{
    if(!session||!thinking||blocked||comment||error)return
    const timer=window.setTimeout(()=>{
      if(ref.current!==session)return
      try{
        const {match:m,options:o,mode}=session
        const v=view(m,m.turn)
        const advice=decide(v,o.level)
        const next=step(m,m.turn,advice.move)
        update({...session,match:next},mode==='coach'?explainCpu(v,advice):undefined)
      }catch{notify('CPUの手を計算できませんでした。')}
    },cpuDelay(session.match,fast))
    return ()=>clearTimeout(timer)
  })
  const names=live?.names??(session?Array.from({length:session.options.count},(_,i)=>
    i>=session.options.people?'CPU '+(i-session.options.people+1):shared?'プレイヤー '+(i+1):'あなた'):[])
  return {live,session,names,leave,accept,active,options,current,seat,comment,thinking,shared,curtain,rules,configure,
    failed,fast,speed,error,act,start,advance,retry:()=>notify(''),go:()=>explain(undefined),openHand:()=>reveal(seat)}
}
