import {useRef,useState} from 'react'
import {useHintDisplay} from '../Settings'
import {ArrowLeft,ArrowRight,Check,Lightbulb,RotateCcw} from 'lucide-react'
import type {Attempt} from '../../lib/training/track'
import {grade,topicNames,type Problem,type Topic} from '../../lib/mahjong/study'
import {name} from '../../lib/mahjong/tiles'
import {Rack} from './Controls'
import {defaultNames,Felt,Melds} from './Felt'
import {Comparison} from './Review'

const cue:Record<Topic,string>={
  speed:'組になりにくい牌から切って、テンパイに近づこう。',
  guard:'リーチした人の河を見て、その人にロンされない牌を探そう。',
  width:'テンパイまでの近さを保ち、次に手が進む牌を多く残そう。'
}
type Props={p:Problem;record:(outcome:Attempt,retry:boolean)=>void;next?:()=>void;back:()=>void}
export function Quiz({p,record,next,back}:Props){
  const [pick,choose]=useState<{tile:string;index:number}>()
  const [enabled,hint,reveal]=useHintDisplay(false)
  const usedHint=useRef(false)
  const [result,set]=useState<Attempt>()
  const [retry,again]=useState(false)
  const v=p.position
  const solved=result==='hint'||result==='solo'
  const showing=solved||result==='reveal'
  const names=defaultNames(v.seat).map((n,i)=>i===v.seat?n:'相手 '+(i<v.seat?i+1:i))
  function answer(){
    if(!pick||result)return
    const outcome=grade(p,pick.tile)?usedHint.current?'hint':'solo':'miss'
    record(outcome,retry)
    set(outcome)
  }
  function reset(){
    choose(undefined)
    set(undefined)
    usedHint.current=false
    reveal(false)
    again(true)
  }
  return <div className="mj-quiz">
    <div className="mj-prompt"><b>{p.played?'あなたの対局':'例題'}・{topicNames[p.topic]}</b>
      {enabled&&<button disabled={!!result} className="link" onClick={()=>{usedHint.current=true;reveal(true)}}><Lightbulb size={17}/>ヒント</button>}
    </div>
    <p>{cue[p.topic]}</p>
    <Felt v={v} names={names}/>
    <Melds melds={v.own.melds}/>
    <Rack v={v} selected={pick?.index} pick={choose} hint={hint||showing?p.best.option:undefined} locked={!!result}/>
    {result?<div className={'mj-feedback '+(solved?'good':'miss')} role="status">
      <b>{solved?<><Check size={17}/>{retry?'解き直しで正解！':result==='hint'?'ヒントで正解！':'正解！'}</>:
        showing?'おすすめの手':name(pick!.tile)+'より良い選択があります。'}</b>
      {showing?<Comparison p={p} choice={pick?.tile}/>:cue[p.topic]}
    </div>:<div className="mj-prompt" aria-live="polite">
      <span>{pick?name(pick.tile)+'を切る':hint?'金色の枠が候補です':'切る牌を選ぼう'}</span>
      <button className="primary" disabled={!pick} onClick={answer}>答える</button>
    </div>}
    <div className="mj-actions">
      {result&&!solved&&<button className="primary" onClick={reset}><RotateCcw size={16}/>もう一度考える</button>}
      {result==='miss'&&<button className="sub" onClick={()=>set('reveal')}>答えを見る</button>}
      {solved&&next&&<button className="primary" onClick={next}>次の問題<ArrowRight size={16}/></button>}
      <button className="link" onClick={back}><ArrowLeft size={17}/>練習に戻る</button>
    </div>
  </div>
}
