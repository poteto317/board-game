import {useHintDisplay} from './Settings'
import {useEffect,useRef,useState} from 'react'
import {CheckCircle2,Hand,Lightbulb,Pointer,RotateCcw} from 'lucide-react'
import {legal,promotionNeeded,sideName,stone,type Action,type Position} from '../lib/game'
import {handOrder,shogiNames,shogiPromotion} from '../lib/shogi'
import {judge,type Lesson} from '../lib/tutorial/model'
import {GoTotals,Koma} from './JapaneseBoards'
import {Chessman,pieceNames} from './Pieces'
import {TutorialBoard} from './TutorialBoard'

type Selection=number|string|undefined
function HandPieces({pos,selected,enabled,choose,guided}:{
  pos:Position;selected:Selection;enabled:boolean;choose:(drop:string)=>void;guided?:string
}){
  const hand=pos.shogi!.hands[0],pieces=handOrder.filter(k=>hand[k])
  if(!pieces.length)return null
  return <div className="tutorial-hand" role="group" aria-label="先手の持ち駒">
    <span>持ち駒</span>{pieces.map(p=><button key={p} data-drop={p} disabled={!enabled} aria-pressed={selected===p}
      className={guided===p?'suggested':''} onClick={()=>choose(p)}>
      <Koma piece={'b'+p}/>{shogiNames[p]}
    </button>)}
  </div>
}

function Promotion({pos,action,choose,cancel}:{
  pos:Position;action:Action;choose:(a:Action)=>void;cancel:()=>void
}){
  const original=pos.cells[action.from!]
  const options=pos.shogi?['+','']:['q','r','b','n']
  return <div className="tutorial-promote" role="group" aria-label={pos.shogi?'成りますか？':'昇格する駒を選ぶ'}>
    {options.map(p=><button key={p} data-promotion={p} onClick={()=>choose({...action,promotion:p||undefined})}>
      {pos.shogi?<><Koma piece={p?original[0]+original[1].toUpperCase():original}/>{p?'成る':'成らない'}</>:
        <><Chessman piece={original[0]+p}/>{pieceNames[p]}</>}
    </button>)}
    <button className="link" onClick={cancel}>選び直す</button>
  </div>
}

function guidance(lesson:Lesson,selected:Selection,guided:boolean){
  if(!guided)return 'まずは自分で考えてみよう。'
  const a=lesson.answers?.[0]
  if(!a||a.to<0)return ''
  if(selected===undefined){
    if(a.from!==undefined)return '黄色の印が付いた駒を選ぼう。'
    if(a.drop)return '枠の付いた持ち駒を選ぼう。'
  }
  return '緑の輪の場所を押そう。'
}

export function TutorialLesson({lesson,solved}:{lesson:Lesson;solved:()=>void}){
  const [selected,select]=useState<Selection>()
  const [pending,promote]=useState<Action>()
  const [result,finish]=useState<Position>()
  const [feedback,tell]=useState('')
  const [enabled,hint,show]=useHintDisplay(false)
  const answerArea=useRef<HTMLDivElement>(null)
  const {pos,answers,choices}=lesson
  const display=result??pos,guided=!lesson.solo||hint
  const wrongPiece=guided&&selected!==undefined&&answers&&!answers.some(a=>(a.from??a.drop)===selected)
  const error=feedback||(wrongPiece?'この問題では印の付いた駒を選んでみよう。':'')
  const player=sideName(display.kind,display.turn)
  const phase=display.outcome?'終局':display.go?.review?'地の確認（'+player+'）':choices?player:player+'の番'
  const control=answers?.[0]?.control
  useEffect(()=>{
    const el=answerArea.current
    if(!el)return
    if(pending)el.querySelector('button')?.focus({preventScroll:true})
    if(pending||result||error){
      const b=el.getBoundingClientRect()
      if(b.bottom>window.innerHeight-24||b.top<0)el.scrollIntoView({block:'nearest'})
    }
  },[pending,result,error])
  function submit(answer:Action|number){
    if(result)return
    const reply=judge(lesson,answer)
    promote(undefined)
    if(!reply.ok){tell(reply.message);return}
    select(undefined)
    finish(reply.pos)
    tell('')
    solved()
  }
  function pick(piece:number|string){
    if(result||pending||choices)return
    select(selected===piece?undefined:piece)
    tell('')
  }
  function tap(to:number){
    if(!pos.shogi&&pos.kind!=='chess'){
      submit(pos.go?.review?{control:'mark',to}:{to})
      return
    }
    const own=pos.shogi?stone(pos.turn):pos.turn===0?'w':'b'
    if(pos.cells[to][0]===own){pick(to);return}
    if(selected===undefined){
      tell(answers?.[0].drop?'先に持ち駒を選んでみよう。':'先に自分の駒を選んでみよう。')
      return
    }
    if(typeof selected==='string'){submit({drop:selected,to});return}
    const a={from:selected,to}
    if((promotionNeeded(pos,selected,to)||pos.shogi&&shogiPromotion(pos,selected,to)==='choice')&&legal(pos,selected).includes(to)){
      tell('')
      promote(a)
    }else submit(a)
  }
  const cue=guidance(lesson,selected,guided)
  return <section className="tutorial-step" data-tutorial-id={lesson.id}>
    <div className="tutorial-rule">
      <div className="tutorial-meta"><b>{lesson.chapter}</b><span>例図 ・ {phase}</span></div>
      <h3>{lesson.title}</h3>
      <p>{lesson.explain}</p>
      <div className="tutorial-task"><Pointer size={18}/>{lesson.task}</div>
    </div>
    <div className="tutorial-example">
      <TutorialBoard lesson={lesson} pos={display} guided={guided} selected={selected}
        locked={!!result||!!pending} tap={tap}/>
      {display.shogi&&<HandPieces pos={display} selected={selected} enabled={!result&&!pending&&!choices}
        choose={pick} guided={guided&&!result?answers?.[0].drop:undefined}/>}
    </div>
    <div className="tutorial-answer" ref={answerArea}>
      {result?<div className="tutorial-result" role="status">
        <strong><CheckCircle2 size={20}/>正解！</strong><p>{lesson.success}</p>
      </div>:pending?<Promotion pos={pos} action={pending} choose={submit} cancel={()=>promote(undefined)}/>:
        <>
          {choices?.map((c,i)=><button key={i} data-choice={i} className="tutorial-choice" onClick={()=>submit(i)}>
            <span>{i===0?'A':'B'}</span>{c.text}
          </button>)}
          {control==='pass'&&<button className="sub" data-control="pass" onClick={()=>submit({control:'pass',to:-1})}><Hand size={18}/>パス</button>}
          {(control==='accept'||control==='resume')&&<div className="tutorial-agree">
            <button className="sub" data-control="accept" onClick={()=>submit({control:'accept',to:-1})}>この結果で終局</button>
            <button className="sub" data-control="resume" onClick={()=>submit({control:'resume',to:-1})}><RotateCcw size={16}/>対局を再開</button>
          </div>}
          {enabled&&lesson.solo&&!hint&&<button className="tutorial-hint" onClick={()=>{show(true);tell('');select(undefined)}}><Lightbulb size={17}/>ヒント</button>}
          <div role="status">
            {error?<p className="tutorial-error">{error}</p>:
              cue&&<p className="tutorial-cue">{hint&&lesson.hint&&<span>{lesson.hint}</span>}{cue}</p>}
          </div>
        </>}
      {display.go?.review&&(!choices||result)&&<GoTotals pos={display}/>}
    </div>
  </section>
}
