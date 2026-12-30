import {useId,useRef,type KeyboardEvent,type PointerEvent} from 'react'
import {lane,path,spots,type Frame,type Shot} from '../../lib/bowling/physics'
import {Deck,LanePin} from './Deck'
import {aimed,aimThrough,position,toLane,toScreen,view} from './projection'

type Props={
  pins:boolean[];frame:Frame|null;shot:Shot;active:boolean
  onChange:(next:Partial<Shot>)=>void;onPower:(delta:number)=>void;onThrow:()=>void
}

const spot=(x:number,y:number)=>{const p=toScreen(x,y);return 'translate('+p.x+' '+p.y+')'}

export function Lane({pins,frame,shot,active,onChange,onPower,onThrow}:Props){
  const paint=useId()
  const svg=useRef<SVGSVGElement>(null)
  const drag=useRef<'aim'|'ball'|null>(null)
  const line=active?path(shot).map(p=>{const s=toScreen(p.x,p.y);return s.x+' '+s.y}).join('L'):null

  function at(e:PointerEvent){
    const matrix=svg.current?.getScreenCTM()
    if(!matrix)return null
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    return toLane(p.x,p.y)
  }
  function move(e:PointerEvent){
    const p=at(e)
    if(!active||!p||!drag.current)return
    if(drag.current==='ball'){onChange({x:position(p.x)});return}
    const aim=aimThrough(shot.x,p)
    if(aim!==null)onChange({aim})
  }
  function down(e:PointerEvent<SVGSVGElement>){
    const p=at(e)
    if(!active||!p)return
    // Grabbing near the ball moves the player; anywhere else sets the aim.
    drag.current=p.y<60&&Math.abs(p.x-shot.x)<7?'ball':'aim'
    e.currentTarget.setPointerCapture(e.pointerId)
    move(e)
  }
  const release=()=>{drag.current=null}
  function key(e:KeyboardEvent){
    if(!active)return
    const side=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
    const power=e.key==='ArrowUp'?5:e.key==='ArrowDown'?-5:0
    if(!side&&!power&&e.key!=='Enter')return
    e.preventDefault()
    if(side)onChange(e.shiftKey?{x:position(shot.x+side*2)}:{aim:aimed(shot.aim+side*.5)})
    else if(power)onPower(power)
    else if(!e.repeat)onThrow()
  }
  const ball=frame?frame.ball:{x:shot.x,y:0}

  return <svg ref={svg} className={'bw-lane'+(active?' active':'')} viewBox={'0 0 '+view.w+' '+view.h}
    role="application" tabIndex={0} aria-label="レーン。左右キーでねらい、Shiftと左右で立つ位置、上下で強さ、Enterで投げる"
    onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onKeyDown={key}>
    <Deck id={paint}/>
    {[-10,-5,0,5,10].map(x=><path key={x} className="bw-arrow" transform={spot(x,300-Math.abs(x)*6)} d="M-2 3 0-3 2 3Z"/>)}
    {line&&<path className="bw-guide" d={'M'+line}/>}
    {spots.map((home,id)=>{
      const pin=frame?frame.pins[id]:pins[id]?{...home,down:false}:null
      return pin&&<g key={id} data-pin={id} role="img" aria-label={(id+1)+'番ピン'+(pin.down?' 倒れた':'')}
        transform={spot(pin.x,pin.y)}><LanePin id={paint} down={pin.down}/></g>
    })}
    {ball&&<g className="bw-ball" transform={spot(ball.x,Math.min(ball.y,lane.end))}><ellipse cy="2" rx="8.6" ry="7.8" fill="#4a251966"/>
      <circle r="8" fill={'url(#'+paint+'ball)'} stroke="#171442" strokeWidth=".5"/>
      <path d="M-6-3Q-4-6-1-6" stroke="#ffffffab" strokeWidth="1.3" fill="none" strokeLinecap="round"/>
      <g fill="#11143f"><circle cx="-1" cy="-2.2" r="1.3"/><circle cx="3" cy="-2.7" r="1.3"/><circle cx="1.4" cy="1.7" r="1.4"/></g>
    </g>}
  </svg>
}
