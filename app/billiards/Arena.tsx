import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,CircleDot,CircleHelp,Flag,House,Move,RotateCcw,Trophy,Volume2,VolumeX} from 'lucide-react'
import {legalFirst,onTable,type Game,type Move as GameMove} from '../../lib/billiards/game'
import type {Balls,Point} from '../../lib/billiards/physics'
import {useSettledGame} from '../useReplay'
import {ShotSlider} from '../ShotSlider'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {towards,type Direction} from './geometry'
import {Table} from './Table'

export type Overlay='help'|'exit'|'resign'|null
const groupNames={solid:'ソリッド',stripe:'ストライプ'}

/** Points at the nearest ball the cue may strike first. */
function firstAim(g:Game):Direction{
  const cue=g.balls[0]!
  const near=g.balls.flatMap((b,i)=>b&&i&&legalFirst(g,i)?[b]:[])
    .sort((a,b)=>Math.hypot(a.x-cue.x,a.y-cue.y)-Math.hypot(b.x-cue.x,b.y-cue.y))[0]
  return (near&&towards(cue,near))??{dx:1,dy:0}
}

type Props={
  game:Game;balls:Balls;playing:boolean;names:string[];subtitle:string;sound:GameSound
  locked:boolean;busy?:boolean;online?:boolean;seat?:number;instruction?:string;hint?:GameMove
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void;shoot:(move:GameMove)=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

function guidance(g:Game,names:string[],playing:boolean,seat?:number){
  if(playing)return '球が動いています'
  const foul=g.hand?'反則！ ':''
  if(names.length===1)return foul+(g.hand?'手球を好きな場所に置けます':'台をなぞって向きを決めよう')
  if(g.hand)return foul+names[g.turn]+'は手球を置いて打てます'
  return seat===undefined||g.turn===seat?names[g.turn]+'の番 · 台をなぞってねらおう':names[g.turn]+' がねらっています'
}

function Scoreboard({game:g,names}:{game:Game;names:string[]}){
  if(g.players===1)return <div className="mm-score count-1">
    <span>打数 <b>{g.shots}</b></span><span>反則 <b>{g.fouls}</b></span>
    <span className="mm-left">残り <b>{g.balls.filter((b,i)=>b&&i).length}<small>球</small></b></span>
  </div>
  return <div className="mm-score count-2">{names.map((name,i)=>{
    const group=g.groups[i]
    const left=group?onTable(g.balls,group):null
    return <span key={i} className={g.turn===i?'current':''}>
      <span title={name}>{name}</span>
      {g.turn===i&&<strong>手番</strong>}
      <small>{group?groupNames[group]+(left?' 残り'+left:' 次は8番'):'グループ未定'}</small>
    </span>
  })}</div>
}

function Rules({solo,online}:{solo:boolean;online?:boolean}){
  return <>
    <p>台をなぞって向きを決め、強さを選んで「打つ」を押します。打つのは白い手球だけです。</p>
    {solo?<p>8番を最後に、15個すべてを落とすまでの打数に挑戦します。8番を早く落とすと台に戻り、反則になります。</p>:
      <p>ブレイクの後、最初に落とした球で1〜7のソリッドか9〜15のストライプに分かれます。自分の球を全部落としてから8番を落とせば勝ち。早く落とすと負けです。</p>}
    <p>手球が落ちる、何にも当たらない、違う球に先に当てると反則です。次は手球を好きな場所に置けます。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。</p>}
    <p>キーボードでは台を選び、左右で向き（Shiftで細かく）、上下で強さ、Enterで打ちます。</p>
  </>
}

function newTurn(game:Game,hint?:GameMove){
  return {shots:game.shots,aim:(hint??firstAim(game)) as Direction,
    power:hint?.power??(game.shots?45:90),placed:null as Point|null,placing:false}
}

function Play({game:result,balls,playing,names,locked,seat,instruction,hint,shoot}:Props){
  const game=useSettledGame(result,playing)
  const active=!locked&&!playing
  // Aim, strength and placement belong to one turn. Reset the values, not the
  // elements, so keyboard focus and the status region survive every shot.
  const [turn,setTurn]=useState(()=>newTurn(game,hint))
  if(turn.shots!==game.shots)setTurn(newTurn(game,hint))
  const {aim,power,placed,placing}=turn
  const cue=placed??balls[0]
  const set=(next:Partial<typeof turn>)=>setTurn(old=>({...old,...next}))
  const change=(delta:number)=>setTurn(old=>({...old,power:Math.min(100,Math.max(1,old.power+delta))}))
  const root=useRef<HTMLDivElement>(null)
  function fire(){
    if(!active)return
    // The button that was pressed is about to be disabled.
    root.current?.querySelector<SVGSVGElement>('.bl-table')?.focus({preventScroll:true})
    shoot({...aim,power,...placed&&{x:placed.x,y:placed.y}})
  }
  return <div className="bl-play" ref={root}>
    <Scoreboard game={game} names={names}/>
    <div className="mm-status" role="status" aria-atomic="true">{placing&&active?'手球を配置中 · 位置を決めたら「手球を置く」で戻る':instruction??guidance(game,names,playing,seat)}</div>
    <div className="bl-space">
      <Table balls={balls} cue={cue} aim={aim} active={active} placing={placing&&game.hand} hand={game.hand}
        onAim={aim=>set({aim})} onPlace={placed=>set({placed})} onPlaced={()=>set({placing:false})} onPower={change} onShoot={fire}/>
    </div>
    <div className="bl-controls shot-controls">
      {game.hand&&<button className="sub" aria-pressed={placing} disabled={!active} onClick={()=>set({placing:!placing})}>
        <Move size={17}/>手球を置く
      </button>}
      <ShotSlider value={power} disabled={!active} onChange={power=>set({power})}/>
      <button className="primary" disabled={!active} onClick={fire}><CircleDot size={19}/>打つ</button>
    </div>
  </div>
}

export function Arena(props:Props){
  const {game,playing,subtitle,sound,busy,online,dialog,show,leave,resign,notice,exitNotice,instruction,children}=props
  const dismiss=()=>show(null)
  const finished=!!children&&!playing
  function close(){
    if(busy)return
    // A decided game leaves at once, even while its last shot is still rolling.
    if(children||instruction)leave()
    else show('exit')
  }
  return <>
    <Modal title="ビリヤード" className="mm-game bl-game" icon={<CircleDot size={21}/>} close={close}
      action={<div className="mm-actions">
        <span>{subtitle}</span>
        <button className="icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={sound.toggle}>{sound.enabled?<Volume2/>:<VolumeX/>}</button>
        <button className="icon" aria-label="遊び方" onClick={()=>show('help')}><CircleHelp/></button>
        {resign&&!children&&<button className="icon" aria-label="投了" disabled={busy} onClick={()=>show('resign')}><Flag/></button>}
      </div>}>
      {notice}
      {finished?children:<Play {...props}/>}
    </Modal>
    {dialog==='help'?<Modal title="ビリヤードの遊び方" close={dismiss}>
      <Rules solo={game.players===1} online={online}/>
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

export function Summary({title,detail,again,menu,home,busy,waiting,children}:{
  title:string;detail:string;again:()=>void;menu?:()=>void;home:()=>void
  busy?:boolean;waiting?:boolean;children?:ReactNode
}){
  const focus=useRef<HTMLHeadingElement>(null)
  useLayoutEffect(()=>{focus.current?.focus()},[])
  return <div className="mm-finish">
    <section className="mm-summary">
      <Trophy size={50} aria-hidden="true"/>
      <h3 tabIndex={-1} ref={focus}>{title}</h3>
      <p>{detail}</p>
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
