import {useId,type KeyboardEvent} from 'react'
import {lane,path,spots,type Frame,type Shot} from '../../lib/bowling/physics'
import type {Feat} from '../../lib/bowling/game'
import type {SwipeEvents} from '../useSwipe'
import {Deck,LanePin} from './Deck'
import {aimed,position,toScreen,view} from './projection'
import {RollingBall} from './RollingBall'

type Props={
  pins:boolean[];recent:Frame[];frame:Frame|null;shot:Shot;active:boolean;events:SwipeEvents;holding:boolean;charge:number;result?:NonNullable<Feat>|number
  onChange:(next:Partial<Shot>)=>void;onPower:(delta:number)=>void;onThrow:()=>void
}

const spot=(x:number,y:number)=>{const p=toScreen(x,y);return 'translate('+p.x+' '+p.y+')'}

function Flight({shot}:{shot:Shot}){
  const route=path(shot).map(p=>toScreen(p.x,p.y))
  const line='M'+route.map(p=>p.x+' '+p.y).join('L')
  const start=route[0],end=route[route.length-1]
  const angle=Math.atan2(route[1].x-start.x,start.y-route[1].y)*180/Math.PI
  return <g fill="none" pointerEvents="none" aria-hidden="true">
    <path className="bw-shadow-line" d={line}/>
    <path className="bw-guide" d={line}/>
    <circle cx={end.x} cy={end.y} r="4" stroke="#fff" strokeWidth="1.1"/>
    <g transform={'translate('+start.x+' '+start.y+') rotate('+angle+')'}>
      <path className="bw-direction" d="M-4-20 0-24 4-20M-4-26 0-30 4-26" strokeWidth="1.8" strokeLinejoin="round"/>
    </g>
  </g>
}

export function Lane({pins,recent,frame,shot,active,events,holding,charge,result,onChange,onPower,onThrow}:Props){
  function key(e:KeyboardEvent){
    if(!active||holding)return
    const side=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
    const power=e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0
    if(!side&&!power&&e.key!=='Enter')return
    e.preventDefault()
    if(side)onChange(e.shiftKey?{x:position(shot.x+side*2)}:{aim:aimed(shot.aim+side*.5)})
    else if(power)onPower(power)
    else if(!e.repeat)onThrow()
  }
  return <LanePicture pins={pins} frame={frame} recent={recent} result={result}
    controls={{shot,active,events,holding,charge,onKeyDown:key}}/>
}

type Picture=Pick<Props,'pins'|'frame'|'recent'|'result'>&{
  controls?:Pick<Props,'shot'|'active'|'events'|'holding'|'charge'>&{onKeyDown:(e:KeyboardEvent)=>void}
}

export function LanePicture({pins,recent,frame,result,controls}:Picture){
  const paint=useId()
  const {shot,active=false,holding,charge=0}=controls??{}
  const ball=frame?frame.ball:{x:shot?.x??0,y:0}

  return <svg className={'bw-lane'+(active?' active':'')+(charge?' armed':'')+(holding?' held':'')} viewBox={'0 0 '+view.w+' '+view.h}
    role={controls?"application":"img"} tabIndex={controls?0:undefined} aria-label={controls?"レーン。上にスワイプで投げる。左右キーでねらい、Shiftと左右で立つ位置、上下キーで強さ、Enterで投げる":"ボウリングのレーン"}
    {...controls?.events} onKeyDown={controls?.onKeyDown}>
    <Deck id={paint}/>
    <text key={String(result)} className="bw-sign" aria-hidden="true" x="68" y="15.4" textAnchor="middle"
      fill={result===undefined?'#ffdc8e':'#fff8e0'}>{typeof result==='number'?result+(result===1?' PIN':' PINS'):result?.toUpperCase()??'BOWL'}</text>
    {[-12,-8,-4,0,4,8,12].map(x=><path key={x} className="bw-arrow" transform={spot(x,324-Math.abs(x)*6)} d="M-1.6 2.8 0-2.8 1.6 2.8Z"/>)}
    {active&&shot&&<Flight shot={shot}/>}
    {ball&&recent.length>1&&<g aria-hidden="true" pointerEvents="none">
      {recent.map(({ball:p},i)=>p&&i%2===0&&<ellipse key={i} transform={spot(p.x,p.y)}
        rx={3+i*.34} ry={4+i*.36} fill="#6a40f1" opacity={.04+i*.022}/>)}
    </g>}
    {spots.map((home,id)=>{
      const pin=frame?frame.pins[id]:pins[id]?{...home,down:false}:null
      return pin&&<g key={id} data-pin={id} role="img" aria-label={(id+1)+'番ピン'+(pin.down?' 倒れた':'')}
        transform={spot(pin.x,pin.y)}><LanePin id={paint} down={pin.down} left={pin.x<home.x}/></g>
    }).reverse()}
    {ball&&<g className="bw-ball" transform={spot(ball.x,Math.min(ball.y,lane.end))}>
      <RollingBall id={paint} y={ball.y} charge={charge} active={active}/>
    </g>}
  </svg>
}
