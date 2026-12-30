import {useRef,useSyncExternalStore,type KeyboardEvent,type PointerEvent} from 'react'
import {groupOf} from '../../lib/billiards/game'
import {free,pockets,table,type Balls,type Point} from '../../lib/billiards/physics'
import {Ball} from './Art'
import {guide,towards,turn,type Direction} from './geometry'

const tall='(orientation: portrait)'
function watch(change:()=>void){
  const query=matchMedia(tall)
  query.addEventListener('change',change)
  return ()=>query.removeEventListener('change',change)
}
export const ballName=(id:number)=>!id?'手球':id+'番'+(groupOf(id)==='solid'?' ソリッド':groupOf(id)==='stripe'?' ストライプ':'')

type Props={
  balls:Balls;cue:Point|null;aim:Direction;active:boolean;placing:boolean;hand:boolean
  onAim:(aim:Direction)=>void;onPlace:(at:Point)=>void;onPlaced:()=>void
  onPower:(delta:number)=>void;onShoot:()=>void
}

export function Table({balls,cue,aim,active,placing,hand,onAim,onPlace,onPlaced,onPower,onShoot}:Props){
  const portrait=useSyncExternalStore(watch,()=>matchMedia(tall).matches,()=>false)
  const felt=useRef<SVGGElement>(null)
  const drag=useRef<'aim'|'place'|null>(null)
  const line=active&&cue&&!placing?guide(balls,cue,aim):null

  function at(e:PointerEvent){
    const matrix=felt.current?.getScreenCTM()
    if(!matrix)return null
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
    return {x:p.x,y:p.y}
  }
  function place(p:Point){
    if(free(balls,p,0))onPlace(p)
  }
  function move(e:PointerEvent){
    const p=at(e)
    if(!active||!p||!cue||!drag.current)return
    if(drag.current==='place')place(p)
    else{const next=towards(cue,p);if(next)onAim(next)}
  }
  function down(e:PointerEvent<SVGSVGElement>){
    const p=at(e)
    if(!active||!p||!cue)return
    // Grabbing the cue ball moves it whenever it may be placed.
    drag.current=placing||hand&&Math.hypot(p.x-cue.x,p.y-cue.y)<table.r*2.5?'place':'aim'
    e.currentTarget.setPointerCapture(e.pointerId)
    move(e)
  }
  const release=()=>{drag.current=null}
  function key(e:KeyboardEvent){
    if(!active||!cue)return
    const arrows:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    const arrow=arrows[e.key]
    if(!arrow&&e.key!=='Enter')return
    e.preventDefault()
    if(placing){
      if(!arrow){onPlaced();return}
      const step=e.shiftKey?2:10
      // Arrows follow the screen, which is rotated on a tall display.
      const [x,y]=portrait?[arrow[1],-arrow[0]]:arrow
      place({x:cue.x+x*step,y:cue.y+y*step})
    }else if(!arrow){
      if(!e.repeat)onShoot()
    }else if(arrow[0])onAim(turn(aim,arrow[0]*(e.shiftKey?.5:3)))
    else onPower(-arrow[1]*5)
  }

  return <svg className={'bl-table'+(active?' active':'')} viewBox={portrait?'-46 -46 592 1092':'-46 -46 1092 592'}
    role="application" tabIndex={0} aria-label={'ビリヤード台。'+(placing?'矢印キーで手球を移動し、Enterで決定':'左右キーで向き、上下キーで強さ、Enterで打つ')}
    onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={release} onKeyDown={key}>
    <g ref={felt} transform={portrait?'translate(500 0) rotate(90)':undefined}>
      <rect className="bl-wood" x="-46" y="-46" width="1092" height="592" rx="38"/>
      <rect className="bl-cushion" x="-16" y="-16" width="1032" height="532" rx="14"/>
      <rect className="bl-felt" width="1000" height="500"/>
      <path className="bl-mark" d="M220 0V500"/>
      {pockets.map(p=><circle className="bl-pocket" key={p.x+'-'+p.y} cx={p.x} cy={p.y} r={p.reach}/>)}
      {line&&cue&&<g className="bl-guide">
        <path d={'M'+cue.x+' '+cue.y+'L'+line.x+' '+line.y}/>
        <circle cx={line.x} cy={line.y} r={table.r}/>
      </g>}
      {balls.map((b,id)=>{
        const p=id===0&&cue&&active?cue:b
        return p&&<g key={id} className="bl-ball" data-ball={id} role="img" aria-label={ballName(id)}
          transform={'translate('+p.x+' '+p.y+')'}><g transform={'scale('+table.r/12+')'}><Ball id={id} turn={portrait?-90:0}/></g></g>
      })}
    </g>
  </svg>
}
