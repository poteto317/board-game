import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {ArrowLeft,CircleHelp,Flag,House,Layers,RotateCcw,Sparkles,Trophy,Volume2,VolumeX} from 'lucide-react'
import type {Board} from '../../lib/memory/game'
import {label} from '../../lib/daifugo/cards'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {CardGrid} from './Board'

export type Overlay='help'|'exit'|'resign'|null
type Props={
  board:Board;names:string[];subtitle:string;sound:GameSound;select:(i:number)=>void
  locked:boolean;busy?:boolean;online?:boolean;seat?:number;hint?:number;instruction?:string
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

function guidance(b:Board,names:string[],seat?:number){
  if(b.open.length===2){
    return b.match?'ペア成立！ 1組獲得':names.length===1?'残念！ 場所を覚えよう':'違う数字です。次の人へ交代'
  }
  const which=b.open.length?'2枚目':'1枚目'
  if(names.length===1)return which+'をめくろう'
  const actor=names[b.turn]
  if(seat!==undefined&&b.turn!==seat)return actor+' が'+which+'を選んでいます'
  return actor+'の手番　'+which+'をめくろう'
}

function Scoreboard({board:b,names}:{board:Board;names:string[]}){
  // Show the point with the announcement. The rules engine takes the cards
  // and commits the point together once both players have seen the faces.
  const point=b.match?1:0
  return <div className={'mm-score count-'+names.length}>
    {names.length===1?<><span>手数 <b>{b.attempts}</b></span><span>ミス <b>{b.misses}</b></span></>:
      names.map((name,i)=><span key={i} className={b.turn===i?'current':''}>
        <span>{name}</span><b>{b.scores[i]+(b.turn===i?point:0)}<small>組</small></b>
      </span>)}
    <span className="mm-left"><Layers size={17}/>残り <b>{b.remaining-point}<small>組</small></b></span>
  </div>
}

function Rules({size,online}:{size:number;online?:boolean}){
  return <>
    <p>札を2枚めくり、同じ数字や絵札を探します。マークは違ってもOK。{size===52&&'同じ数字4枚のうち、どの2枚でもペアになります。'}</p>
    <p>当たったら1組獲得。続けてめくれます。違ったら、その場所を覚えて次の人に交代します。</p>
    <p>ひとりなら少ない手数で全組を集めよう。対戦では獲得した組が一番多い人の勝ちです。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。</p>}
    <p>キーボードでは矢印キーで移動し、Enterでめくれます。</p>
  </>
}

export function Arena({board,names,subtitle,sound,select,locked,busy,online,seat,hint,instruction,dialog,show,leave,resign,notice,exitNotice,children}:Props){
  const dismiss=()=>show(null)
  function close(){
    if(busy)return
    if(children||instruction)leave()
    else show('exit')
  }
  const open=board.open.map(i=>board.cards[i]).filter((card):card is number=>typeof card==='number')
  return <>
    <Modal title="神経衰弱" className="mm-game" icon={<Sparkles size={21}/>} close={close}
      action={<div className="mm-actions">
        <span>{subtitle}</span>
        <AudienceButton/>
        <button className="icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={sound.toggle}>{sound.enabled?<Volume2/>:<VolumeX/>}</button>
        <button className="icon" aria-label="遊び方" onClick={()=>show('help')}><CircleHelp/></button>
        {resign&&!children&&<button className="icon" aria-label="投了" disabled={busy||board.open.length===2} onClick={()=>show('resign')}><Flag/></button>}
      </div>}>
      {notice}
      {children||<div className="mm-play">
        <Scoreboard board={board} names={names}/>
        <div className={'mm-status'+(board.match?' correct':'')} role="status" aria-atomic="true">
          {open.length>0&&<span className="mm-readable">{open.map(label).join('、')}。</span>}
          {instruction??guidance(board,names,seat)}
        </div>
        <CardGrid board={board} sound={sound} locked={locked} select={select} hint={hint}/>
      </div>}
    </Modal>
    {dialog==='help'?<Modal title="神経衰弱の遊び方" close={dismiss}>
      <Rules size={board.cards.length} online={online}/>
      <button className="primary" onClick={dismiss}>戻る</button>
    </Modal>:dialog==='exit'||dialog==='resign'?<Modal title={dialog==='exit'?'ホームに戻りますか？':'投了しますか？'} close={dismiss}>
      <p>{dialog==='resign'?'相手の勝ちで試合を終了します。':online?'対戦を残して部屋を離れます。':'進行中のゲームは保存されません。'}</p>
      {dialog==='exit'&&exitNotice}
      <button className="primary" onClick={dismiss}>続ける</button>
      <button className="link mm-exit" disabled={busy} onClick={dialog==='resign'?resign:leave}>
        {dialog==='resign'?'投了する':online?'ホームに戻る':'終了してホームへ'}
      </button>
    </Modal>:null}
  </>
}

export function Summary({title,board,names,detail,again,menu,home,busy,waiting,children}:{
  title:string;board:Board;names:string[];detail:string;again:()=>void;menu?:()=>void;home:()=>void
  busy?:boolean;waiting?:boolean;children?:ReactNode
}){
  const focus=useRef<HTMLHeadingElement>(null)
  useLayoutEffect(()=>{focus.current?.focus()},[])
  return <div className="mm-finish">
    <section className="mm-summary">
      <Trophy size={50} aria-hidden="true"/>
      <h3 tabIndex={-1} ref={focus}>{title}</h3>
      <p>{detail}</p>
      {names.length===1?<div className="mm-stats">
        <span>手数 <b>{board.attempts}手</b></span>
        <span>ミス <b>{board.misses}回</b></span>
      </div>:<div className="mm-stats">{names.map((name,i)=><span key={i}>{name}<b>{board.scores[i]}組</b></span>)}</div>}
      {children}
      <button className="primary" disabled={busy||waiting} onClick={again}>
        <RotateCcw size={19}/>{waiting?'相手の返事を待っています':'もう一度'}
      </button>
      <div className="mm-links">
        {menu&&<button className="link" onClick={menu}><ArrowLeft size={18}/>ゲームを選ぶ</button>}
        <button className="link" disabled={busy} onClick={home}><House size={18}/>ホーム</button>
      </div>
    </section>
  </div>
}
