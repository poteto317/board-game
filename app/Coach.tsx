import {useLayoutEffect,useMemo,useRef,useState,type MouseEvent} from 'react'
import {BookOpenCheck,Layers,ScanEye,UserRound} from 'lucide-react'
import {explain} from '../lib/coach/explain'
import {markFeedback} from '../lib/coach/go'
import type {Note} from '../lib/coach/session'
import type {Local} from '../lib/local'
import {play,type Position} from '../lib/game'
import {movePlaces} from '../lib/places'
import {MoveKey,PlaceHelp,PlaceText,usePlaces} from './Places'
import {Bot} from './Solo'

export function useCoach(game:Local|null,pos:Position){
  const note=game?.coach?.note
  const [preview,setPreview]=useState<{note:Note;view:'before'|'reply'}>()
  const view=preview&&preview.note===note?preview.view:undefined
  const before=view==='before',example=view==='reply'
  const diagram=useMemo(()=>{
    if(!note)return
    if(example&&note.reply){
      const reply={before:pos,move:note.reply,actor:pos.turn}
      const board=play(pos,note.reply)
      return {step:reply,board,words:explain(reply,board)}
    }
    return {step:note,board:pos,words:explain(note,pos)}
  },[note,pos,example])
  const pins=useMemo(()=>diagram?movePlaces(diagram.step.before,diagram.step.move,diagram.words.detail,example?'reply':'target'):new Map(),[diagram,example])
  const guide=usePlaces(pins)
  if(!game?.cpu||!note||!diagram)return null
  const next=pos.outcome?'':pos.go?.review?'地の確認へ':pos.turn===game.cpu.human?'自分の番へ':'CPUの手を見る'
  const label=example?'返しの例（対局には反映されません）':note.move.to<0?'一手の解説':before?'着手前の盤面':'着手後の盤面'
  return {note,step:diagram.step,words:diagram.words,guide,before,example,label,
    board:before?note.before:diagram.board,ply:pos.ply,next,cpu:note.actor!==game.cpu.human,level:game.cpu.level,
    toggle:()=>setPreview(before?undefined:{note,view:'before'}),
    read:()=>setPreview(example?undefined:{note,view:'reply'})}
}

export function goAdvice(game:Local|null){
  if(!game?.coach||!game.pos.go?.review)return
  return markFeedback(game.pos,game.line?.steps.at(-1))??'死に石は石を、中立点は空きを押して指定します。もう一度押すと印を外せます。'
}

// A second tap can land on a board point or a scoring button that was
// behind "Next". Keep the last tap on the match, outside the moving card.
export function useCoachAdvance(proceed:()=>void){
  const last=useRef<{x:number;y:number;time:number}|null>(null)
  function advance(e:MouseEvent<HTMLButtonElement>){
    last.current=e.detail?{x:e.clientX,y:e.clientY,time:e.timeStamp}:null
    proceed()
  }
  function guard(e:MouseEvent<HTMLElement>){
    const tap=last.current
    if(!tap)return
    if(e.detail&&e.timeStamp-tap.time<400&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<28){
      tap.time=e.timeStamp
      e.preventDefault()
      e.stopPropagation()
    }else last.current=null
  }
  return {advance,guard}
}

type Card=NonNullable<ReturnType<typeof useCoach>>
export function CoachCard({card,advance}:{card:Card;advance:(e:MouseEvent<HTMLButtonElement>)=>void}){
  const {note,step,guide,words,before,example,ply,cpu,level,next}=card
  const {move}=step
  const header=useRef<HTMLHeadingElement>(null)
  const compare=move.to>=0
  useLayoutEffect(()=>{
    // Move keyboard focus off a disappearing button. A held Enter must
    // never acknowledge the next explanation or play on the board.
    const el=header.current
    if(!el||document.querySelector('dialog[open]'))return
    el.focus({preventScroll:true})
    el.parentElement?.scrollIntoView({block:'nearest'})
  },[note])
  return <section className="coach-card" data-actor={cpu?'cpu':'human'} data-ply={ply}
    data-method={note.method} data-example={example} aria-label="一手の解説">
    <h2 tabIndex={-1} ref={header}>
      {cpu&&!example?<Bot level={level}/>:<UserRound size={18}/>}
      {example?'CPUが読んだ返し':cpu?'CPUの手':'あなたの手'}
      <small>{example?'仮の一手':move.control&&move.control!=='pass'?'終局の手続き':ply+'手目'}</small>
    </h2>
    <div className="coach-summary" aria-live="polite" aria-atomic="true">
      <h3>{words.title}</h3>
      {compare&&<MoveKey pos={step.before} move={move} guide={guide}/>}
      <p className="coach-detail"><PlaceText pos={step.before} text={words.detail} guide={guide}/></p>
      {example&&<p className="coach-possible">あなたがこう返した場合の例です。実際の一手は自由に選べます。</p>}
      {words.why&&<p className="coach-why"><strong><BookOpenCheck size={16}/>CPUが選んだ理由</strong>{words.why}</p>}
    </div>
    {note.reply&&<button type="button" className="coach-read" aria-pressed={example} onClick={card.read}>
      <ScanEye size={18}/>{example?'CPUの手に戻る':'読んだ返しを見る'}
    </button>}
    <PlaceHelp guide={guide}/>
    <div className="coach-buttons">
      {compare&&!example&&<button type="button" className="sub coach-back" aria-pressed={before} onClick={card.toggle}>
        <Layers size={17}/>{before?'着手後へ':'着手前へ'}
      </button>}
      {next&&<button type="button" className="primary coach-next" onClick={advance}
        onKeyDown={e=>{if(e.repeat)e.preventDefault()}}>{next}</button>}
    </div>
  </section>
}
