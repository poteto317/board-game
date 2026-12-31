import {useState} from 'react'
import {search} from '../../lib/billiards/cpu'
import {placed,rack,shoot,type Game,type Move} from '../../lib/billiards/game'
import {practice} from '../../lib/billiards/lesson'
import type {Last} from '../../lib/billiards/session'
import {resultFor,saveBilliards,type BilliardsResult} from '../../lib/billiards/records'
import type {Level} from '../../lib/cpu/level'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'
import type {GameSound} from '../hockey/useRink'
import {useCpuSearch} from '../useCpuSearch'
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
  const {visible,recent,shown,playing}=usePlayback(game,last,paused,sound)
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

  useCpuSearch(cpu&&!paused&&!playing&&!over,position,()=>search(game,level),commit)

  const locked=paused||playing||cpu||over
  function select(move:Move){
    if(!locked&&!document.hidden)commit(move)
  }
  return {game,visible,recent,shown,playing,locked,over,select,result}
}
