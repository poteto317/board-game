import {useState} from 'react'
import {Lightbulb} from 'lucide-react'
import type {Lesson} from '../../lib/daifugo/lessons'
import {useHintDisplay} from '../Settings'
import {Cards} from './Cards'

export function DaifugoLesson({lesson:l,solved}:{lesson:Lesson;solved:()=>void}){
  const [picked,pick]=useState<number>()
  const [on,hint,tell]=useHintDisplay(false)
  const complete=picked===l.answer
  return <section className="df-lesson">
    <h3>{l.title}</h3>
    <p>{l.note}</p>
    {l.field.length>0&&<div className="df-example"><small>場の札</small><Cards cards={l.field}/></div>}
    <b>{l.question}</b>
    <div className="df-answers">{l.answers.map((cards,i)=>
      <button key={i} className="sub" disabled={complete} aria-pressed={picked===i}
        onClick={()=>{pick(i);if(i===l.answer)solved()}}>
        {cards.length?<Cards cards={cards}/>:'パス'}</button>)}</div>
    {!complete&&on&&<button className="link" onClick={()=>tell(!hint)}><Lightbulb size={17}/>ヒント</button>}
    {hint&&!complete&&<p>{l.hint}</p>}
    {picked!==undefined&&<p role="status" className={complete?'df-correct':''}>{complete?'正解！ '+l.why:'もう一度選んでみましょう。'}</p>}
  </section>
}
