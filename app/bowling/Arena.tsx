import {useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowLeft,CircleHelp,Flag,House,RotateCcw,Trophy,Volume2,VolumeX,CircleDot} from 'lucide-react'
import type {Feat,Game,Shot} from '../../lib/bowling/game'
import type {Frame} from '../../lib/bowling/physics'
import {Modal} from '../Modal'
import type {GameSound} from '../hockey/useRink'
import {Lane} from './Lane'
import {Scorecard} from './Scorecard'

export type Overlay='help'|'exit'|'resign'|null

type Props={
  game:Game;frame:Frame|null;playing:boolean;mark:Feat;names:string[];subtitle:string;sound:GameSound
  locked:boolean;busy?:boolean;online?:boolean;lesson?:boolean;seat?:number;instruction?:string;hint?:Shot
  dialog:Overlay;show:(next:Overlay)=>void;leave:()=>void;resign?:()=>void;throwBall:(shot:Shot)=>void
  notice?:ReactNode;exitNotice?:ReactNode;children?:ReactNode
}

const feats={strike:'ストライク！ ',spare:'スペア！ ',gutter:'ガター。 '}

function guidance({game,names,playing,mark,seat}:Props){
  if(playing)return '球が転がっています'
  const feat=mark?feats[mark]:''
  if(names.length===1)return feat+(game.fresh?'ねらいを決めて投げよう':'残りのピンをねらおう')
  const name=names[game.turn]
  if(seat!==undefined&&game.turn!==seat)return feat+name+' が投げます'
  return feat+name+'の番'+(game.fresh?'':'（2投目以降）')
}

function Rules({online}:{online?:boolean}){
  return <>
    <p>10フレームで倒したピンの数を競います。1フレームは2投まで。1投で全部倒すとストライク（X）、2投で倒すとスペア（/）で、次の投球の本数が加算されます。10フレーム目は最大3投です。</p>
    <p>レーンをなぞってねらいを決め、手前の球をつかんで立つ位置を動かします。曲がりと強さを選んで「投げる」を押します。強く投げるほどピンは散りますが、ねらいはぶれやすくなります。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。</p>}
    <p>キーボードではレーンを選び、左右でねらい、Shiftと左右で立つ位置、上下で強さ、Enterで投げます。</p>
  </>
}

// The controls stay mounted, so a player's settings and focus carry over.
function Play(props:Props){
  const {game,frame,playing,names,locked,instruction,hint,throwBall}=props
  const active=!locked&&!playing
  const [shot,setShot]=useState<Shot>(()=>hint??{x:0,aim:0,curve:0,power:60})
  const change=(next:Partial<Shot>)=>setShot(old=>({...old,...next}))
  const power=(delta:number)=>setShot(old=>({...old,power:Math.min(100,Math.max(1,old.power+delta))}))
  const root=useRef<HTMLDivElement>(null)
  // The sheet must not tell the result before the ball reaches the pins.
  const [settled,setSettled]=useState(game)
  if(!playing&&settled!==game)setSettled(game)
  const sheet=playing?settled:game
  function fire(){
    if(!active)return
    // The button that was pressed is about to be disabled.
    root.current?.querySelector<SVGSVGElement>('.bw-lane')?.focus({preventScroll:true})
    throwBall(shot)
  }
  return <div className="bw-play" ref={root}>
    <Scorecard rolls={sheet.rolls} names={names} turn={sheet.turn} over={sheet.over}/>
    <div className="mm-status" role="status" aria-atomic="true">{instruction??guidance(props)}</div>
    <div className="bw-space">
      <Lane pins={game.pins} frame={frame} shot={shot} active={active} onChange={change} onPower={power} onThrow={fire}/>
    </div>
    <div className="bw-controls">
      <label>曲がり<input type="range" min="-100" max="100" step="5" value={shot.curve} disabled={!active}
        aria-valuetext={shot.curve?(shot.curve<0?'左へ':'右へ')+Math.abs(shot.curve):'まっすぐ'}
        onChange={e=>change({curve:Number(e.target.value)})}/></label>
      <label>強さ<input type="range" min="1" max="100" value={shot.power} disabled={!active}
        onChange={e=>change({power:Number(e.target.value)})}/></label>
      <button className="primary" disabled={!active} onClick={fire}><CircleDot size={19}/>投げる</button>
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
    <Modal title="ボウリング" className="mm-game bw-game" icon={<CircleDot size={21}/>} close={close}
      action={<div className="mm-actions">
        <span>{subtitle}</span>
        <button className="icon" aria-label="効果音" aria-pressed={sound.enabled} onClick={sound.toggle}>{sound.enabled?<Volume2/>:<VolumeX/>}</button>
        <button className="icon" aria-label="遊び方" onClick={()=>show('help')}><CircleHelp/></button>
        {resign&&!children&&<button className="icon" aria-label="投了" disabled={busy} onClick={()=>show('resign')}><Flag/></button>}
      </div>}>
      {notice}
      {finished?children:<Play {...props}/>}
    </Modal>
    {dialog==='help'?<Modal title="ボウリングの遊び方" close={dismiss}>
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
