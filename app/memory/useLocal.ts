import {useCallback,useLayoutEffect,useMemo,useState} from 'react'
import {choose,observe,type Recall} from '../../lib/memory/cpu'
import {lessonStep,practiceDeck} from '../../lib/memory/lesson'
import {deal,flip,settle,start,view,type Game,type Size} from '../../lib/memory/game'
import {resultFor,saveMemory,type MemoryResult} from '../../lib/memory/records'
import type {Level} from '../../lib/cpu/level'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'

export type Mode='solo'|'cpu'|'shared'|'lesson'
export type Options={mode:Mode;size:Size;level:Level;people:number}
type Position={game:Game;memory:Recall;result?:MemoryResult}
function initial(options:Options):Position{
  const {mode,size,people}=options
  const cards=mode==='lesson'?practiceDeck():deal(size)
  const game=start(cards,mode==='shared'?people:mode==='cpu'?2:1)
  return {game,memory:[]}
}

export function useLocal(options:Options,paused:boolean){
  const {mode,level}=options
  const [position,setPosition]=useState(()=>initial(options))
  const {game,memory,result}=position
  const board=useMemo(()=>view(game),[game])
  const resolving=board.open.length===2
  const cpu=mode==='cpu'&&board.turn===1
  const step=mode==='lesson'?lessonStep(board):undefined
  const hint=step?.hint

  const advance=useCallback((next:Game)=>{
    if(game===next)return
    const visible=view(next)
    const following:Position={game:next,memory:mode==='cpu'?observe(memory,visible,level):[]}
    if(mode==='cpu'&&visible.over&&activeBook()){
      following.result=resultFor(visible,0,level,{id:newResultId(),at:Date.now()})
      saveMemory(following.result)
    }
    setPosition(old=>old===position?following:old)
  },[game,memory,mode,level,position])

  // Each timeout belongs to exactly one position. Hiding the page or opening
  // a dialog cancels it; returning gives both players the full viewing time.
  useLayoutEffect(()=>{
    if(paused||board.over||!resolving&&!cpu)return
    let timer:number|undefined
    function cancel(){window.clearTimeout(timer)}
    function arm(){
      cancel()
      if(document.hidden)return
      timer=window.setTimeout(()=>{
        if(document.hidden)return
        advance(resolving?settle(game):flip(game,choose(board,memory)))
      },resolving?board.match?900:1350:750)
    }
    arm()
    document.addEventListener('visibilitychange',arm)
    window.addEventListener('pagehide',cancel)
    window.addEventListener('pageshow',arm)
    return ()=>{
      cancel()
      document.removeEventListener('visibilitychange',arm)
      window.removeEventListener('pagehide',cancel)
      window.removeEventListener('pageshow',arm)
    }
  },[paused,board,resolving,cpu,advance,game,memory])
  const locked=paused||resolving||cpu||board.over
  function select(i:number){
    if(locked||document.hidden||hint!==undefined&&i!==hint)return
    advance(flip(game,i))
  }
  return {board,locked,select,step,result}
}
