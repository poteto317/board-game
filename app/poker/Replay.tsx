import {useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {ChevronLeft,ChevronRight,CirclePlay,History,ScanSearch,SkipBack,SkipForward} from 'lucide-react'
import {best,handName} from '../../lib/poker/hand'
import {stages,variants,type Entry} from '../../lib/poker/model'
import type {Replay} from '../../lib/poker/replay'
import type {PokerResult} from '../../lib/poker/records'
import type {View} from '../../lib/poker/view'
import {Card,Cards} from '../daifugo/Cards'
import {Modal} from '../Modal'
import {Felt,seatNames} from './Felt'
import {actionText} from './Guide'
import type {Finding} from '../../lib/poker/review'
import {Review} from './Review'
import {PokerRound} from './Drill'
import {deltaText,outcome,Standings} from './Showdown'

export type ReplayMode='steps'|'review'
type Cursor={step:number;before:boolean}
type Props={game:Replay;record:PokerResult;mode:ReplayMode;close:()=>void}

function Mine({v,used}:{v:View;used:number[]}){
  const pool=v.board.concat(v.hand)
  return <section className="pk-mine">
    <div><small>あなたの手札{v.folded[v.seat]?'（降りた札）':''}</small>
      {pool.length>=5&&<b>{handName(best(pool))}</b>}</div>
    <div className="pk-hand">{v.hand.map(c=><span key={c} data-best={used.includes(c)}><Card id={c}/></span>)}</div>
  </section>
}

function Exchange({prev,next,before}:{prev:View;next:View;before:boolean}){
  const out=prev.hand.filter(c=>!next.hand.includes(c))
  const received=next.hand.filter(c=>!prev.hand.includes(c))
  return <div className="pk-swap-row">
    <div><small>{before?'交換する札':'手放した札'}</small><Cards cards={out}/></div>
    {!before&&<div className="pk-received"><small>受け取った札</small><Cards cards={received}/></div>}
  </div>
}

function action(entry:Entry,names:string[]){
  const extra=entry.amount&&entry.key!=='draw'?'（＋'+entry.amount+'点）':''
  return names[entry.seat]+'　'+actionText(entry)+extra
}

type StepProps={game:Replay;names:string[];cursor:Cursor;set:(c:Cursor)=>void;inspect:()=>void}
function Steps({game,names,cursor,set,inspect}:StepProps){
  const {frames,moves}=game
  const {step,before}=cursor
  const end=moves.length+1
  const final=frames[frames.length-1]
  const entry=step>0&&step<end?final.log[step+1]:undefined
  const v=step===end?final:frames[step-(before?1:0)]
  const phase=entry&&(v.variant==='draw'&&entry.stage==='preflop'?'交換前':stages[entry.stage])
  const title=entry?step+'手目 / '+moves.length+'手':
    step===0?'配札 ・ 全'+moves.length+'手':'精算'
  const amount=final.result!.delta[v.seat]
  const description=entry?action(entry,names):step===0?'先払い　SB '+v.log[0].amount+'点 ・ BB '+v.log[1].amount+'点':
    'あなたの結果　'+outcome(amount)+'　'+deltaText(amount)
  const used=v.variant==='holdem'&&v.board.length>=3?best(v.board.concat(v.hand)).cards:[]
  const seek=(index:number)=>set({step:index,before:false})
  return <div className="pk-frame" data-step={step}>
    <div className="pk-scrubber">
      <div className="pk-motion">
        <button aria-label="最初" disabled={!step} onClick={()=>seek(0)}><SkipBack size={19}/></button>
        <button aria-label="前の手" disabled={!step} onClick={()=>seek(step-1)}><ChevronLeft/>前</button>
        <output aria-live="polite"><span>{title}</span>{phase&&<span>{phase}の操作</span>}</output>
        <button aria-label="次の手" disabled={step===end} onClick={()=>seek(step+1)}>次<ChevronRight/></button>
        <button aria-label="最後" disabled={step===end} onClick={()=>seek(end)}><SkipForward size={19}/></button>
      </div>
      <input type="range" min={0} max={end} value={step} aria-label="手を選ぶ"
        aria-valuetext={title+' '+(phase??'')+' '+description} onChange={e=>seek(Number(e.target.value))}/>
    </div>
    <div className="pk-event">
      <b aria-live="polite">{description}</b>
      {entry&&<div className="pk-when">{[true,false].map(prior=>
        <button key={String(prior)} aria-pressed={prior===before} onClick={()=>set({step,before:prior})}>
          {prior?'直前':'直後'}</button>)}</div>}
    </div>
    {step<end&&<>
      <Felt v={v} names={names} used={used} history/>
      <Mine v={v} used={used}/>
      {entry?.key==='draw'&&entry.seat===v.seat&&entry.amount>0&&
        <Exchange prev={frames[step-1]} next={frames[step]} before={before}/>}
    </>}
    {entry?.seat===v.seat&&<button className="pk-inspect" onClick={inspect}><ScanSearch size={17}/>この手の分析</button>}
    {v.result&&<section className="pk-end"><Standings v={v} names={names}/></section>}
  </div>
}

export function ReplayDialog({game,record,mode,close}:Props){
  const [tab,switchTab]=useState(mode)
  const [cursor,move]=useState<Cursor>({step:0,before:false})
  const [answers,save]=useState<Finding[]>()
  const [exercise,solve]=useState<Finding>()
  const scroll=useRef<HTMLDivElement>(null)
  const [focus,point]=useState<number>()
  useLayoutEffect(()=>{
    if(tab==='review'&&answers&&focus){
      scroll.current?.querySelector('.pk-assessment[data-step="'+focus+'"]')?.scrollIntoView({block:'start'})
    }
  },[tab,answers,focus])
  const {variant,count,seat}=game.frames[0]
  const people=record.mode==='cpu'?1:count-(record.bots??0)
  const names=seatNames(game.frames[0],people)
  function select(next:ReplayMode,target?:number){
    point(target)
    switchTab(next)
    if(scroll.current)scroll.current.scrollTop=0
  }
  function navigate(c:Cursor){
    move(c)
    if(scroll.current)scroll.current.scrollTop=0
  }
  function jump(step:number){
    move({step,before:true})
    select('steps')
  }
  return createPortal(<Modal title="ポーカーの振り返り" icon={<History size={21}/>} className="pk-replay" close={close}>
    <div className="pk-replay-head">
      <span>{variants[variant]} ・ {count}人卓</span>
      <div className="pk-tabs">
        <button aria-pressed={tab==='steps'} onClick={()=>select('steps')}><CirclePlay size={18}/>再生</button>
        <button aria-pressed={tab==='review'} onClick={()=>select('review')}><ScanSearch size={18}/>CPU分析</button>
      </div>
    </div>
    <div className="pk-pages" ref={scroll}>
      {tab==='steps'?<Steps game={game} names={names} cursor={cursor} set={navigate}
        inspect={()=>select('review',cursor.step)}/>:
        <Review game={game} answers={answers} save={save} jump={jump} solve={solve}/>}
    </div>
    {exercise&&<PokerRound items={[{record,seat,finding:exercise}]} close={()=>solve(undefined)}/>}
  </Modal>,document.body)
}
