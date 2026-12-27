import {useHintDisplay} from '../Settings'
import {useState} from 'react'
import {Check,Lightbulb,RotateCcw} from 'lucide-react'
import type {Lesson} from '../../lib/mahjong/lessons'
import {Faces} from './Tile'

export function MahjongLesson({lesson,solved}:{lesson:Lesson;solved:()=>void}){
  const [pick,answer]=useState<number>()
  const [enabled,hint,reveal]=useHintDisplay(false)
  const correct=pick===lesson.correct
  const message=correct?'正解！':pick===undefined?'ここに注目':'もう少し！'
  function choose(i:number){
    if(correct)return
    answer(i)
    if(i===lesson.correct)solved()
  }
  return <div className="mj-lesson" data-lesson={lesson.id}>
    <div className="mj-topic">{lesson.chapter}</div>
    <h3>{lesson.title}</h3>
    <p>{lesson.text}</p>
    <div className="mj-example">{lesson.groups.map((group,i)=><Faces key={i} items={group}/>)}</div>
    <div className="mj-prompt">
      <strong>{lesson.prompt}</strong>
      {enabled&&!correct&&<button className="link" aria-pressed={hint} onClick={()=>reveal(!hint)}><Lightbulb size={17}/>ヒント</button>}
    </div>
    <div className="mj-answers">
      {lesson.answers.map((a,i)=><button key={i} onClick={()=>choose(i)} disabled={correct}
        className={pick===i?correct?'good':'miss':hint&&i===lesson.correct?'clue':''} aria-pressed={pick===i}>
        {!!a.faces.length&&<Faces items={a.faces}/>}{a.label}
      </button>)}
    </div>
    {(pick!==undefined||hint)&&<div className={'mj-feedback '+(correct?'good':pick===undefined?'clue':'miss')} role="status">
      <b>{correct?<Check size={17}/>:pick===undefined?<Lightbulb size={17}/>:<RotateCcw size={16}/>}{message}</b>
      {lesson.why}{!correct&&' 上の選択肢から選んでみよう。'}
    </div>}
  </div>
}
