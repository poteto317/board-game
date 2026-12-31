import {useLayoutEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react'
import {ArrowLeft,Crosshair,CircleHelp,Flag,House,Move,RotateCcw,Trophy,Volume2,VolumeX} from 'lucide-react'
import {legalFirst,type Game,type Move as GameMove} from '../../lib/billiards/game'
import type {Balls,Point} from '../../lib/billiards/physics'
import {practice} from '../../lib/billiards/lesson'
import {ShotButton} from '../ShotButton'
import {ShotSlider} from '../ShotSlider'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {towards,type Direction} from './geometry'
import {Table} from './Table'
import {EightIcon} from './Art'
import {Scoreboard} from './Scoreboard'
import {ShotStatus} from '../ShotStatus'
import {useSwipe} from '../useSwipe'
import {poolAction} from './swipe'

export type Overlay='help'|'exit'|'resign'|null
const tall='(orientation: portrait)'
function watch(change:()=>void){
  const query=matchMedia(tall)
  query.addEventListener('change',change)
  return ()=>query.removeEventListener('change',change)
}

/** Points at the nearest ball the cue may strike first. */
function firstAim(g:Game):Direction{
  const cue=g.balls[0]!
  const near=g.balls.flatMap((b,i)=>b&&i&&legalFirst(g,i)?[b]:[])
    .sort((a,b)=>Math.hypot(a.x-cue.x,a.y-cue.y)-Math.hypot(b.x-cue.x,b.y-cue.y))[0]
  return (near&&towards(cue,near))??{dx:1,dy:0}
}

const lessonShot=practice().shot

type Props={
  game:Game;balls:Balls;recent:Balls[];playing:boolean;names:string[];subtitle:string;sound:GameSound
  locked:boolean;busy?:boolean;online?:boolean;lesson?:boolean;seat?:number;instruction?:string
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void;shoot:(move:GameMove)=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

function guidance(g:Game,names:string[],playing:boolean,seat?:number){
  if(playing)return '球が動いています'
  const foul=g.hand?'反則！ ':''
  if(names.length===1)return foul+(g.hand?'手球を置き直せます':'ねらう方向にスワイプ')
  if(g.hand)return foul+names[g.turn]+'は手球を置いて打てます'
  return seat===undefined||g.turn===seat?names[g.turn]+'の番 · ねらう方向にスワイプ':names[g.turn]+' がねらっています'
}

function Rules({solo,online}:{solo:boolean;online?:boolean}){
  return <>
    <p>台の上で白球を送りたい方向へスワイプ。長く動かすほど強く、離すとショットします。指を始点に戻すと取り消せます。</p>
    <p>タップでねらいを合わせ、点線に沿ってスワイプしても、強さを選んで「打つ」を押しても遊べます。練習ではガイドに近い向きと強さを補助します。</p>
    {solo?<p>8番を最後に、15個すべてを落とすまでの打数に挑戦します。8番を早く落とすと台に戻り、反則になります。</p>:
      <p>ブレイクの後、最初に落とした球で1〜7のソリッドか9〜15のストライプに分かれます。自分の球を全部落としてから8番を落とせば勝ち。早く落とすと負けです。</p>}
    <p>手球が落ちる、何にも当たらない、違う球に先に当てると反則です。次は「手球を置く」を選び、台をタップかドラッグして手球を置き直せます。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。</p>}
    <p>キーボードでは台を選び、左右で向き（Shiftで細かく）、上下で強さ、Enterで打ちます。</p>
  </>
}

function newTurn(game:Game,hint?:GameMove){
  return {shots:game.shots,aim:(hint??firstAim(game)) as Direction,
    power:hint?.power??(game.shots?45:90),placed:null as Point|null,placing:false}
}

function Play({game,balls,recent,playing,names,locked,seat,instruction,lesson,shoot}:Props){
  const hint=lesson?lessonShot:undefined
  const active=!locked&&!playing
  const portrait=useSyncExternalStore(watch,()=>matchMedia(tall).matches,()=>false)
  // Keep the same focus target while resetting the settings for each new turn.
  const [turn,setTurn]=useState(()=>newTurn(game,hint))
  if(turn.shots!==game.shots)setTurn(newTurn(game,hint))
  const {aim,power,placed,placing}=turn
  const cue=placed??balls[0]
  const set=(next:Partial<typeof turn>)=>setTurn(old=>({...old,...next}))
  const change=(delta:number)=>setTurn(old=>({...old,power:Math.min(100,Math.max(1,old.power+delta))}))
  const root=useRef<HTMLDivElement>(null)
  function fire(shot:GameMove){
    if(!active||placing)return
    root.current?.querySelector<SVGSVGElement>('.bl-table')?.focus({preventScroll:true})
    set({aim:{dx:shot.dx,dy:shot.dy},power:shot.power})
    shoot({...shot,...placed&&{x:placed.x,y:placed.y}})
  }
  const {events,action,holding}=useSwipe(active,game.shots,
    stroke=>poolAction(stroke,{balls,cue,aim,portrait,placing,hint}),result=>{
      if(result.kind==='place')set({placed:result.point,placing:false})
      if(result.kind==='aim')set({aim:result.aim})
      if(result.kind==='shoot')fire(result.shot)
    })
  const ready=action?.kind==='shoot'?action.shot:null
  const fireCurrent=()=>fire({dx:aim.dx,dy:aim.dy,power})
  const message=placing&&active?'手球を配置中 · 置きたい場所をタップ':instruction??guidance(game,names,playing,seat)
  return <div className="bl-play" ref={root}>
    <Scoreboard game={game} names={names}/>
    <ShotStatus active={active} cancel={action?.kind==='hold'} message={message} ready={ready?.power} holding={holding} placing={placing}/>
    <div className="bl-space">
      <Table balls={balls} recent={recent} cue={action?.kind==='place'?action.point:cue} aim={ready??aim} active={active} placing={placing}
        portrait={portrait} events={events} holding={holding} charge={ready?.power??0}
        onAim={aim=>set({aim})} onPlace={placed=>set({placed})} onPlaced={()=>set({placing:false})} onPower={change} onShoot={fireCurrent}/>
    </div>
    <div className={'bl-controls shot-controls'+(ready?' armed':'')}>
      {game.hand&&<button className="sub" aria-pressed={placing} disabled={!active||holding} onClick={()=>set({placing:!placing})}>
        <Move size={17}/>手球を置く
      </button>}
      <ShotSlider value={ready?.power??power} disabled={!active||holding||placing} onChange={power=>set({power})}/>
      <ShotButton turn={game.shots} disabled={!active||holding||placing} onFire={fireCurrent}><Crosshair size={18}/>打つ</ShotButton>
    </div>
  </div>
}

export function Arena(props:Props){
  const {game,playing,subtitle,sound,busy,online,dialog,show,leave,resign,notice,exitNotice,lesson,children}=props
  const dismiss=()=>show(null)
  const finished=!!children&&!playing
  function close(){
    if(busy)return
    // A decided game leaves at once, even while its last shot is still rolling.
    if(children||lesson)leave()
    else show('exit')
  }
  return <>
    <Modal title="ビリヤード" className="mm-game bl-game" icon={<EightIcon/>} close={close}
      action={<div className="mm-actions">
        <span>{subtitle}</span>
        <AudienceButton/>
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
