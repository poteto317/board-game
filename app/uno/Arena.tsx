import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react'
import {CircleHelp,Flag,Layers,Megaphone,RotateCcw,RotateCw,Volume2,VolumeX,Zap} from 'lucide-react'
import {cardLabel,colorNames,colors,colorSymbols,isWild,type Color} from '../../lib/uno/cards'
import {needsUnoCall,playableCards,type Move,type UnoView} from '../../lib/uno/game'
import {Modal} from '../Modal'
import type {GameSound} from '../sound'
import {ColorDot,UnoBack,UnoFace} from './Cards'
import {ExitConfirm,guidance,Rules} from './Rules'

export type Overlay='help'|'exit'|'resign'|null

type Props={
  view:UnoView;names:string[];subtitle:string;sound:GameSound
  locked:boolean;busy?:boolean;online?:boolean;lesson?:boolean
  instruction?:string
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void
  act:(move:Move)=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

export function Arena(props:Props){
  const {view:v,names,subtitle,sound,locked,busy,online,lesson,instruction,dialog,show,leave,resign,act,notice,exitNotice,children}=props
  const [selected,select]=useState<number|null>(null)
  const [unoCall,setUnoCall]=useState(false)
  const [prevKey,setPrevKey]=useState(()=>v.ply+'-'+v.seat)
  const root=useRef<HTMLDivElement>(null)
  const lastPly=useRef(v.ply)
  const tapRef=useRef(sound.tap)
  useEffect(()=>{tapRef.current=sound.tap},[sound.tap])

  // Reset ephemeral selection cleanly when the turn/ply or seat changes (without remounting controls).
  const turnKey=v.ply+'-'+v.seat
  if(prevKey!==turnKey){
    setPrevKey(turnKey)
    select(null)
    setUnoCall(false)
  }

  useEffect(()=>{
    if(sound.enabled&&v.ply>lastPly.current)tapRef.current(v.ply%2===0)
    lastPly.current=v.ply
  },[v.ply,sound.enabled])

  const myTurn=!locked&&!v.order&&v.turn===v.seat
  const playable=useMemo(()=>playableCards(v),[v])
  const playableSet=useMemo(()=>new Set(playable),[playable])
  const canCatch=myTurn&&v.unoExposed!==null&&v.unoExposed!==v.seat&&!v.resigned.includes(v.unoExposed)&&v.pendingDraw===null
  const canToggleUno=useMemo(()=>myTurn&&playable.some(id=>needsUnoCall(v.count,v.resigned,v.seat,v.hand.length,v.pendingDraw,id)),[myTurn,playable,v])

  const activeSel=selected!==null&&playableSet.has(selected)?selected:null
  const pickedWild=activeSel!==null&&isWild(activeSel)
  const mustCallForSel=activeSel!==null&&needsUnoCall(v.count,v.resigned,v.seat,v.hand.length,v.pendingDraw,activeSel)

  function submit(move:Move){
    if(!myTurn)return
    select(null)
    setUnoCall(false)
    // Keep keyboard focus inside the arena if the clicked card button disappears.
    root.current?.focus({preventScroll:true})
    act(move)
  }
  function onCardPress(id:number){
    if(!myTurn||!playableSet.has(id))return
    if(isWild(id)){
      select(activeSel===id?null:id)
      return
    }
    if(activeSel===id){
      submit({key:'play',card:id,...(mustCallForSel?{uno:unoCall}:{})})
    }else{
      select(id)
    }
  }
  function playSelected(color?:Color){
    if(activeSel===null)return
    if(isWild(activeSel)&&!color)return
    submit({key:'play',card:activeSel,...(color?{color}:{}),...(mustCallForSel?{uno:unoCall}:{})})
  }
  function close(){
    if(busy)return
    // L-8562: once decided (or in tutorial), leave immediately without confirmation.
    if(children||lesson)leave()
    else show('exit')
  }
  const dismiss=()=>show(null)
  const lastLog=v.log.at(-1)
  const showCardList=v.pendingDraw!==null?[v.pendingDraw]:v.hand

  return <>
    <Modal title="UNO" className="uno-dialog" icon={<Layers size={21}/>} close={close}
      action={<div className="mm-actions">
        <span>{subtitle}</span>
        <button type="button" className="icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={sound.toggle}>{sound.enabled?<Volume2/>:<VolumeX/>}</button>
        <button type="button" className="icon" aria-label="遊び方" onClick={()=>show('help')}><CircleHelp/></button>
        {resign&&!children&&!v.resigned.includes(v.seat)&&<button type="button" className="icon" aria-label="投了" disabled={busy} onClick={()=>show('resign')}><Flag/></button>}
      </div>}>
      <div className="uno-table" ref={root} tabIndex={-1}>
        {notice}
        {children?children:<>
          <div className="uno-seats" aria-label="参加者">
            {names.map((name,i)=>{
              const quit=v.resigned.includes(i)
              const exposed=v.unoExposed===i
              return <div className="uno-seat" key={i} data-turn={!v.order&&v.turn===i} data-done={quit}>
                <div className="uno-seat-top">
                  <b>{name}</b>
                  {exposed&&<span className="uno-pill warn">UNO忘れ!</span>}
                  {!exposed&&!quit&&v.counts[i]===1&&<span className="uno-pill">UNO!</span>}
                </div>
                <div className="uno-seat-meta">
                  <span>{quit?'投了':'残り '+v.counts[i]+'枚'}</span>
                  {i===v.seat&&<span>（あなた）</span>}
                </div>
              </div>
            })}
          </div>

          <section className="uno-center" aria-label="場">
            <div className="uno-pile">
              <button type="button" className="uno-deck-btn" aria-label={'山札から1枚引く（残り'+v.deckCount+'枚）'}
                disabled={!myTurn||v.pendingDraw!==null} onClick={()=>submit({key:'draw'})}>
                <UnoBack count={v.deckCount}/>
              </button>
              <small>山札 {v.deckCount}枚</small>
            </div>
            <div className="uno-pile">
              <UnoFace id={v.topCard} large/>
              <small>{cardLabel(v.topCard)}</small>
            </div>
            <div className="uno-meta-col">
              <ColorDot color={v.activeColor} label/>
              <span className="uno-dir">
                {v.direction===1?<RotateCw size={16}/>:<RotateCcw size={16}/>}
                {v.direction===1?'順回り':'逆回り'}
              </span>
            </div>
          </section>

          <div className="uno-status" role="status" aria-live="polite" aria-atomic="true">
            {instruction??guidance(v,names,locked)}
          </div>
          <div className="uno-log" aria-live="off">{lastLog?names[lastLog.seat]+'　'+lastLog.text:''}</div>

          {pickedWild&&myTurn&&<div className="uno-colors" role="group" aria-label="色を選ぶ">
            {colors.map(c=><button type="button" key={c} className={'uno-'+c} onClick={()=>playSelected(c)}>
              {colorSymbols[c]} {colorNames[c]}
            </button>)}
          </div>}

          <div className="uno-actions">
            {canCatch&&<button type="button" className="uno-catch" onClick={()=>submit({key:'catch'})}>
              <Zap size={17}/>UNO忘れを指摘
            </button>}
            <button type="button" className="uno-call" aria-pressed={unoCall&&canToggleUno}
              disabled={!canToggleUno} onClick={()=>setUnoCall(x=>!x)}>
              <Megaphone size={17}/>UNO!{unoCall&&canToggleUno?'（宣言中）':''}
            </button>
            {v.pendingDraw!==null&&myTurn?
              <button type="button" className="sub" onClick={()=>submit({key:'pass'})}>パス（手札に残す）</button>:
              <button type="button" className="sub" disabled={!myTurn} onClick={()=>submit({key:'draw'})}>山札から引く</button>}
            {!pickedWild&&<button type="button" className="primary" disabled={!myTurn||activeSel===null} onClick={()=>playSelected()}>
              出す
            </button>}
          </div>

          <section className="uno-hand-wrap" aria-label={v.pendingDraw!==null?'引いた札':'あなたの手札'}>
            <div className="uno-hand" role="group" aria-label="手札">
              {showCardList.map(id=>{
                const ok=myTurn&&playableSet.has(id)
                return <button type="button" key={id} data-card={id} data-playable={ok}
                  className="uno-card-btn" aria-label={cardLabel(id)+(ok?'（出せます）':'')}
                  aria-pressed={activeSel===id} disabled={!ok} onClick={()=>onCardPress(id)}>
                  <UnoFace id={id}/>
                </button>
              })}
            </div>
          </section>
        </>}
      </div>
    </Modal>
    {dialog==='help'?<Modal title="UNOの遊び方" close={dismiss}>
      <Rules online={online}/>
      <button type="button" className="primary" onClick={dismiss}>戻る</button>
    </Modal>:dialog==='exit'?<ExitConfirm online={online} busy={busy} notice={exitNotice} close={dismiss} leave={leave}/>:
      dialog==='resign'?<Modal title="投了しますか？" close={dismiss}>
      <p>{v.count===2?'相手の勝ちで試合を終了します。':'あなたの手札を山札に戻し、試合から抜けます。投了後は再戦できません。'}</p>
      <button type="button" className="primary" onClick={dismiss}>続ける</button>
      <button type="button" className="link mm-exit" disabled={busy} onClick={resign}>投了する</button>
    </Modal>:null}
  </>
}
