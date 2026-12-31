import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,CircleHelp,Flag,House,RotateCcw,Trophy,Volume2,VolumeX,ArrowUpFromDot} from 'lucide-react'
import type {Feat,Game,Shot} from '../../lib/bowling/game'
import type {Frame} from '../../lib/bowling/physics'
import {practice} from '../../lib/bowling/lesson'
import {ShotButton} from '../ShotButton'
import {ShotSlider} from '../ShotSlider'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {Lane} from './Lane'
import {ShotStatus} from '../ShotStatus'
import {useSwipe} from '../useSwipe'
import {laneAction} from './swipe'
import {Scorecard} from './Scorecard'
import {BowlingIcon} from './Art'
import {PinMap} from './PinMap'

export type Overlay='scores'|'help'|'exit'|'resign'|null

const lessonShot=practice().shot

type Props={
  game:Game;frame:Frame|null;recent:Frame[];playing:boolean;mark:Feat;knocked?:number;names:string[];subtitle:string;sound:GameSound
  locked:boolean;busy?:boolean;online?:boolean;lesson?:boolean;seat?:number;instruction?:string
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void;throwBall:(shot:Shot)=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

const feats={strike:'ストライク！ ',spare:'スペア！ ',gutter:'ガター。 '}

function guidance({game,names,playing,mark,knocked,seat}:Props){
  if(playing)return '球が転がっています'
  const feat=mark?feats[mark]:knocked!==undefined?knocked+'本！ ':''
  if(names.length===1)return feat+(game.fresh?'ピンに向かってスワイプ':'残りのピンへスワイプ')
  const name=names[game.turn]
  if(seat!==undefined&&game.turn!==seat)return feat+name+' が投げます'
  return feat+name+'の番 · 上へスワイプ'
}

function Rules({online}:{online?:boolean}){
  return <>
    <p>10フレームで倒したピンの数を競います。1フレームは2投まで。1投で全部倒すとストライク（X）、2投で倒すとスペア（/）で、次の投球の本数が加算されます。10フレーム目は最大3投です。</p>
    <p>レーンでピンに向かってスワイプ。長く動かすほど強く、離すと投げます。始点に戻すとキャンセル。球を真横に動かすと立ち位置を変えられます。</p>
    <p>タップでねらいを決めて真上にスワイプするか、曲がりと強さを選んで「投げる」を押しても遊べます。練習では上へのスワイプでねらいと強さを補助します。立ち位置と曲がりは自分で選んだ値を使います。</p>
    <p>強く投げるほどピンは散りますが、ねらいはぶれやすくなります。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。</p>}
    <p>キーボードではレーンを選び、左右でねらい、Shiftと左右で立つ位置、上下で強さ、Enterで投げます。</p>
  </>
}

// Reset a missed lesson only when the next attempt is visible. In a match
// the settings carry over, and the controls stay mounted for keyboard focus.
function useShotSettings(visibleThrow:number,lesson=false){
  const [attempt,setAttempt]=useState(visibleThrow)
  const [shot,setShot]=useState<Shot>(()=>lesson?lessonShot:{x:0,aim:0,curve:0,power:60})
  if(lesson&&attempt!==visibleThrow){
    setAttempt(visibleThrow)
    setShot(lessonShot)
  }
  return {shot,setShot}
}

function Play(props:Props){
  const {game,frame,playing,locked,instruction,lesson,throwBall,names}=props
  const active=!locked&&!playing
  const {shot,setShot}=useShotSettings(game.n,lesson)
  const change=(next:Partial<Shot>)=>setShot(old=>({...old,...next}))
  const power=(delta:number)=>setShot(old=>({...old,power:Math.min(100,Math.max(1,old.power+delta))}))
  const root=useRef<HTMLDivElement>(null)
  function fire(next:Shot){
    if(!active)return
    root.current?.querySelector<SVGSVGElement>('.bw-lane')?.focus({preventScroll:true})
    setShot(next)
    throwBall(next)
  }
  const {events,action,holding}=useSwipe(active,game.n,stroke=>laneAction(stroke,shot,lesson?lessonShot:undefined),result=>{
    if(result.kind==='aim')change({aim:result.aim})
    if(result.kind==='stand')change({x:result.x})
    if(result.kind==='throw')fire(result.shot)
  })
  const ready=action?.kind==='throw'?action.shot:null
  const shown=action?.kind==='stand'?{...shot,x:action.x}:ready??shot
  const fireCurrent=()=>fire(shot)
  return <div className="bw-play" ref={root}>
    <PinMap pins={game.pins}/>
    <Scorecard rolls={game.rolls} names={names} turn={game.turn} over={game.over} inspect={()=>props.show('scores')}/>
    <ShotStatus bowling active={active} cancel={action?.kind==='hold'} message={instruction??guidance(props)} ready={ready?.power}
      holding={holding} moving={action?.kind==='stand'}/>
    <div className="bw-space">
      <Lane pins={game.pins} recent={props.recent} frame={frame} shot={shown} active={active} events={events} holding={holding}
        charge={ready?.power??0} result={playing||lesson||!game.n?undefined:props.mark??props.knocked} onChange={change} onPower={power} onThrow={fireCurrent}/>
    </div>
    <div className={'bw-controls shot-controls'+(ready?' armed':'')}>
      <ShotSlider curve value={shown.curve} disabled={!active||holding} onChange={curve=>change({curve})}/>
      <ShotSlider value={shown.power} disabled={!active||holding} onChange={power=>change({power})}/>
      <ShotButton turn={game.n} disabled={!active||holding} onFire={fireCurrent}><ArrowUpFromDot size={18}/>投げる</ShotButton>
    </div>
  </div>
}

export function Arena(props:Props){
  const {playing,subtitle,sound,busy,online,dialog,show,leave,resign,notice,exitNotice,lesson,children}=props
  const dismiss=()=>show(null)
  const finished=!!children&&!playing
  function close(){
    if(busy)return
    // Practice has nothing to lose, and a decided game leaves at once even
    // while its last ball is still rolling.
    if(children||lesson)leave()
    else show('exit')
  }
  return <>
    <Modal title="ボウリング" className="mm-game bw-game" icon={<BowlingIcon/>} close={close}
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
    {dialog==='scores'?<Modal title={props.names.length===1?'スコア詳細':'全員のスコア'} close={dismiss}>
      <Scorecard rolls={props.game.rolls} names={props.names} turn={props.game.turn} over={props.game.over}/>
      <button className="primary" onClick={dismiss}>戻る</button>
    </Modal>:dialog==='help'?<Modal title="ボウリングの遊び方" close={dismiss}>
      <Rules online={online}/>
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

export function Summary({title,detail,card,again,menu,home,busy,waiting,children}:{
  title:string;detail:string;card:ReactNode;again:()=>void;menu?:()=>void;home:()=>void
  busy?:boolean;waiting?:boolean;children?:ReactNode
}){
  const focus=useRef<HTMLHeadingElement>(null)
  useLayoutEffect(()=>{focus.current?.focus()},[])
  return <div className="mm-finish">
    <section className="mm-summary bw-summary">
      <Trophy size={50} aria-hidden="true"/>
      <h3 tabIndex={-1} ref={focus}>{title}</h3>
      <p>{detail}</p>
      {card}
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
