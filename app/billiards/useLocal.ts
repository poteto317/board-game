import {useEffect,useState} from 'react'
import {search} from '../../lib/billiards/cpu'
import {placed,rack,shoot,type Game,type Move} from '../../lib/billiards/game'
import {practice} from '../../lib/billiards/lesson'
import type {Last} from '../../lib/billiards/session'
import {resultFor,saveBilliards,type BilliardsResult} from '../../lib/billiards/records'
import type {Level} from '../../lib/cpu/level'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'
import type {GameSound} from '../hockey/useRink'
import {usePlayback} from './usePlayback'

export type Mode='solo'|'cpu'|'shared'|'lesson'
export type Options={mode:Mode;level:Level}
type Position={game:Game;last?:Last;result?:BilliardsResult}

function initial({mode}:Options):Position{
  return {game:mode==='lesson'?practice().game:rack(mode==='solo'?1:2)}
}

function play(mode:Mode,from:Position,move:Move):Position{
  const done=shoot(from.game,move)
  if(!done)return from
  const before=placed(from.game.balls,move)
  // A missed practice shot restores the layout so it can be tried again.
  const game=mode==='lesson'&&done.game.balls[1]?{...practice().game,shots:done.game.shots}:done.game
  return {game,last:{before,shot:move,n:done.game.shots}}
}

export function useLocal(options:Options,paused:boolean,sound:GameSound){
  const {mode,level}=options
  const [position,setPosition]=useState(()=>initial(options))
  const {game,last,result}=position
  const {shown,playing}=usePlayback(last,game.balls,paused,sound)
  const cpu=mode==='cpu'&&game.turn===1
  const over=game.over||mode==='lesson'&&!game.balls[1]

  function commit(move:Move){
    const next=play(mode,position,move)
    if(next===position)return
    if(mode==='cpu'&&next.game.over&&activeBook()){
      next.result=resultFor(next.game,0,level,{id:newResultId(),at:Date.now()},next.game)
      saveBilliards(next.result)
    }
    // A choice made for an older table is dropped.
    setPosition(old=>old===position?next:old)
  }

  // The search belongs to one position. Hiding the page or opening a dialog
  // cancels it and it starts over when both return.
  useEffect(()=>{
    if(paused||playing||over||!cpu)return
    let timer:number|undefined
    let work=search(game,level)
    const cancel=()=>window.clearTimeout(timer)
    function think(since:number){
      const slice=performance.now()
      let step=work.next()
      while(!step.done&&performance.now()-slice<8)step=work.next()
      if(!step.done){timer=window.setTimeout(think,0,since);return}
      const move=step.value
      timer=window.setTimeout(()=>{if(!document.hidden)commit(move)},Math.max(0,700-(performance.now()-since)))
    }
    function arm(){
      cancel()
      if(document.hidden)return
      work=search(game,level)
      timer=window.setTimeout(()=>think(performance.now()),50)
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
    // commit only reads the position this effect belongs to.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[paused,playing,over,cpu,position,level])

  const locked=paused||playing||cpu||over
  function select(move:Move){
    if(!locked&&!document.hidden)commit(move)
  }
  return {game,shown,playing,locked,over,select,result}
}
