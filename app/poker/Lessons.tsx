import {useState} from 'react'
import {Lightbulb} from 'lucide-react'
import type {Lesson} from '../../lib/poker/lessons'
import {useHintDisplay} from '../Settings'
import {Cards} from '../daifugo/Cards'

export function PokerLesson({lesson:l,solved}:{lesson:Lesson;solved:()=>void}){
  const [picked,pick]=useState<number>()
  const [on,hint,tell]=useHintDisplay(false)
  const complete=picked===l.answer
  return <section className="df-lesson pk-lesson">
    <h3>{l.title}</h3>
    <p>{l.note}</p>
    <div className="df-example"><small>{l.caption}</small><Cards cards={l.field}/></div>
    <b>{l.question}</b>
    <div className="df-answers">{l.answers.map((answer,i)=>
      <button key={answer} className="sub" disabled={complete} aria-pressed={picked===i}
        onClick={()=>{pick(i);if(i===l.answer)solved()}}>{answer}</button>)}</div>
    {!complete&&on&&<button className="link" onClick={()=>tell(!hint)}><Lightbulb size={17}/>ヒント</button>}
    {hint&&!complete&&<p>{l.hint}</p>}
    {picked!==undefined&&<p role="status" className={complete?'df-correct':''}>{complete?'正解！ '+l.why:'もう一度選んでみましょう。'}</p>}
  </section>
}
