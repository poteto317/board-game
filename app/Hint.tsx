import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ChevronRight,Lightbulb,RotateCcw,X} from 'lucide-react'
import {sideName,type Position} from '../lib/game'
import {hintLine,hintName,type Hint} from '../lib/hint/types'
import {Board} from './ReviewBoard'
import {Modal} from './Modal'
import type {useHint} from './useHint'

type Advice=ReturnType<typeof useHint>
type Props={pos:Position;reverse:boolean}

export function HintButton({hint,enabled}:{hint:Advice;enabled:boolean}){
  const showing=!!hint.current
  return <button className="hint-button" disabled={!enabled} aria-pressed={showing}
    aria-label={showing?'ヒントを閉じる':'ヒント'} onClick={showing?hint.hide:hint.ask}>
    {showing?<X size={17}/>:<Lightbulb size={17}/>}ヒント
  </button>
}

export function HintPanel({hint,pos,reverse}:Props&{hint:Advice}){
  const [show,setShow]=useState(false)
  const advice=hint.current?.result
  const card=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    // On compact phones, keep the advice, board and hand / confirmation
    // controls together. Leave the scroll position alone when they fit.
    const table=card.current?.closest<HTMLElement>('.game-layout')
    if(!table||getComputedStyle(table).flexDirection!=='column')return
    const delta=table.getBoundingClientRect().bottom+8-window.innerHeight
    if(delta<=0)return
    const match=table.closest('.match')
    const top=(selector:string)=>(match?.querySelector(selector)?.getBoundingClientRect().top??0)-6
    const row=top('.turn-row')
    if(row<=0)return
    const stops=[top('.match-heading'),top('.seats')]
    window.scrollBy(0,Math.min(row,stops.find(y=>y>=delta)??delta))
  },[advice])
  if(hint.current?.error)return <div className="hint-wait">ヒントを表示できませんでした。
    <button className="hint-link" onClick={hint.ask}><RotateCcw size={15}/>再試行</button></div>
  if(!advice)return <div className="hint-wait">次の一手を考えています…</div>
  const name=hintName(pos,advice.move)
  return <div className="hint-card" ref={card}>
    <div className="hint-row">
      <strong className="hint-move" aria-label={'おすすめの手　'+name}>{name}</strong>
      <button className="hint-link" aria-haspopup="dialog" onClick={()=>setShow(true)}>手順を見る<ChevronRight size={16}/></button>
    </div>
    <p className="hint-reason"><b>{advice.goal}</b>　{advice.reason}</p>
    {show&&createPortal(<HintPreview pos={pos} reverse={reverse} advice={advice} close={()=>setShow(false)}/>,document.body)}
  </div>
}

// This read-only board deliberately receives neither the table nor move().
function HintPreview({pos,reverse,advice,close}:Props&{advice:Hint;close:()=>void}){
  const {moves,frames}=useMemo(()=>hintLine(pos,advice),[pos,advice])
  const [step,select]=useState(1)
  const current=frames[step],idx=Math.max(0,step-1)
  const move=moves[idx],before=frames[idx]
  const response=before.turn!==pos.turn
  const label=['着手前','おすすめ',frames[1].turn===pos.turn?'続けて':'応手例','次の狙い']
  return <Modal title="ヒントの手順" className="replay-dialog hint-dialog" icon={<Lightbulb size={22}/>} close={close}>
    <div className={'replay-view hint-view '+pos.kind}>
      <div className="replay-board">
        <Board pos={current} reverse={reverse}
          marks={{view:response?'reply':'better',move,better:move,reply:move}}/>
      </div>
      <div className="hint-view-info">
        <div className="hint-steps" role="group" aria-label="表示する局面">
          {frames.map((_,i)=><button key={i} aria-pressed={i===step} onClick={()=>select(i)}>{label[i]}</button>)}
        </div>
        <div className="hint-line" aria-live="polite" data-response={response}>
          <strong>{step?sideName(pos.kind,before.turn):'次の一手'}　{hintName(before,move)}</strong>
          <span>{current.outcome?current.outcome.reason:current.go?.review?'地の確認へ':
            step===0?'今の盤面におすすめの手を表示中':step===1?advice.goal:response?'相手がこう応じた場合の例':'続けて狙う手'}</span>
        </div>
        <p>{advice.reason}</p>
        <button className="primary hint-return" onClick={close}>対局に戻る</button>
        <small>手順は一例です。実際の対局は進みません。</small>
      </div>
    </div>
  </Modal>
}
