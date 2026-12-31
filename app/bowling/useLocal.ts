import {useState} from 'react'
import {search} from '../../lib/bowling/cpu'
import {bowl,scatter,start,type Game,type Shot} from '../../lib/bowling/game'
import {practice} from '../../lib/bowling/lesson'
import type {Last} from '../../lib/bowling/session'
import {resultFor,saveBowling,type BowlingResult} from '../../lib/bowling/records'
import type {Level} from '../../lib/cpu/level'
import {activeBook} from '../../lib/player/book'
import {newResultId} from '../../lib/results'
import type {GameSound} from '../hockey/useRink'
import {useCpuSearch} from '../useCpuSearch'
import {usePlayback} from './usePlayback'

export type Mode='solo'|'cpu'|'shared'|'lesson'
export type Options={mode:Mode;level:Level;people:number}
type Position={game:Game;last?:Last;cleared?:boolean;result?:BowlingResult}

function initial({mode,people}:Options):Position{
  return {game:mode==='lesson'?practice().game:start(mode==='shared'?people:mode==='cpu'?2:1)}
}

function play(mode:Mode,from:Position,chosen:Shot):Position{
  // The practice throw is exact, so following the hint always succeeds.
  const shot=mode==='lesson'?chosen:scatter(chosen)
  const done=bowl(from.game,shot)
  if(!done)return from
  const {knocked,mark}=done
  const last={before:from.game.pins,shot,n:done.game.n,knocked,mark}
  if(mode!=='lesson')return {game:done.game,last}
  // A missed practice ball stands the pins up again.
  return {game:{...practice().game,n:done.game.n},last,cleared:mark==='strike'}
}

export function useLocal(options:Options,paused:boolean,sound:GameSound){
  const {mode,level}=options
  const [position,setPosition]=useState(()=>initial(options))
  const {game,last,result,cleared}=position
  const {visible,recent,frame,playing}=usePlayback(game,last,paused,sound)
  const cpu=mode==='cpu'&&game.turn===1
  const over=game.over||!!cleared

  function commit(shot:Shot){
    const next=play(mode,position,shot)
    if(next===position)return
    if(mode==='cpu'&&next.game.over&&activeBook()){
      next.result=resultFor(next.game,0,level,{id:newResultId(),at:Date.now()})
      saveBowling(next.result)
    }
    // A choice made for an older lane is dropped.
    setPosition(old=>old===position?next:old)
  }

  useCpuSearch(cpu&&!paused&&!playing&&!over,position,()=>search(game,level),commit)

  const locked=paused||playing||cpu||over
  function select(shot:Shot){
    if(!locked&&!document.hidden)commit(shot)
  }
  return {game,visible,recent,mark:last?.mark??null,knocked:last?.knocked,frame,playing,locked,over,select,result}
}
