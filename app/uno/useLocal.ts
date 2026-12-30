import {useCallback,useEffect,useRef,useState} from 'react'
import type {Level} from '../../lib/cpu/level'
import {newResultId} from '../../lib/results'
import {decide} from '../../lib/uno/cpu'
import {deal,step,view,type Match,type Move} from '../../lib/uno/game'
import {resultFor,saveUno,type UnoResult} from '../../lib/uno/records'
import {usePausedTimer} from './usePausedTimer'

type LocalMode='cpu'|'shared'
export type LocalOptions={mode:LocalMode;count:2|3|4;people:number;level:Level}

const CPU_DELAY=850

export function useLocal(options:LocalOptions,paused:boolean){
  const {mode,count,people,level}=options
  const [state,setState]=useState<{id:string;match:Match;saved:UnoResult|null}>(()=>({
    id:newResultId(),match:deal(count,0),saved:null
  }))
  const [holder,setHolder]=useState<number|null>(null)
  const [hidden,setHidden]=useState(()=>typeof document!=='undefined'&&document.hidden)
  const idRef=useRef(state.id)
  const matchRef=useRef(state.match)

  useEffect(()=>{
    idRef.current=state.id
    const active=idRef
    const onVis=()=>setHidden(document.hidden)
    document.addEventListener('visibilitychange',onVis)
    return ()=>{
      active.current=''
      document.removeEventListener('visibilitychange',onVis)
    }
  },[state.id])

  const {match}=state
  const shared=mode==='shared'
  const botTurn=!match.order&&match.turn>=people
  const seat=shared&&!match.order&&!botTurn?match.turn:0
  const curtain=shared&&!match.order&&!botTurn&&holder!==seat

  const commit=useCallback((next:Match,prevId:string)=>{
    if(idRef.current!==prevId)return
    let saved:UnoResult|null=null
    if(next.order&&mode==='cpu'){
      saved=resultFor(next,0,'cpu',level,{id:prevId,at:Date.now()},false)
      saveUno(saved)
    }
    matchRef.current=next
    setState(old=>old.id===prevId?{id:prevId,match:next,saved}:old)
    if(shared&&next.turn!==seat)setHolder(null)
  },[mode,level,shared,seat])

  const act=useCallback((move:Move)=>{
    const current=matchRef.current
    if(current.order||current.turn>=people||curtain)return
    try{
      const next=step(current,current.turn,move)
      commit(next,state.id)
    }catch{}
  },[people,curtain,commit,state.id])

  // Pause/resume preserving remaining wait time (L-580 / L-108 / L-037).
  const blocked=paused||hidden||curtain||!!match.order||!botTurn
  usePausedTimer(blocked,state.id+':'+match.ply,CPU_DELAY,()=>{
    const current=matchRef.current
    if(current.order||current.turn<people)return
    const move=decide(view(current,current.turn),level)
    const next=step(current,current.turn,move)
    commit(next,state.id)
  })

  const names=Array.from({length:count},(_,i)=>
    i>=people?'CPU '+(i-people+1):shared?'プレイヤー '+(i+1):'あなた'
  )
  // seat: -1 hides the hand and "(あなた)" marker while a CPU acts in pass-and-play mode.
  const currentView=shared&&botTurn?{...view(match,0),seat:-1,hand:[],pendingDraw:null}:view(match,seat)
  return {
    view:currentView,names,seat,shared,botTurn,curtain,saved:state.saved,
    act,openHand:()=>setHolder(seat)
  }
}
