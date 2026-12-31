import {useId,type KeyboardEvent} from 'react'
import {groupOf} from '../../lib/billiards/game'
import {free,table,type Balls,type Point} from '../../lib/billiards/physics'
import type {SwipeEvents} from '../useSwipe'
import {ShotTrail} from './ShotTrail'
import {Cloth,Cue} from './Cloth'
import {Ball} from './Art'
import {guide,towards,turn,type Direction} from './geometry'

export const ballName=(id:number)=>!id?'手球':id+'番'+(groupOf(id)==='solid'?' ソリッド':groupOf(id)==='stripe'?' ストライプ':'')

type Props={
  balls:Balls;recent:Balls[];cue:Point|null;aim:Direction;active:boolean;placing:boolean;portrait:boolean
  events:SwipeEvents;holding:boolean;charge:number
  onAim:(aim:Direction)=>void;onPlace:(at:Point)=>void;onPlaced:()=>void
  onPower:(delta:number)=>void;onShoot:()=>void
}

function Sight({balls,cue,aim,charge}:{balls:Balls;cue:Point;aim:Direction;charge:number}){
  const line=guide(balls,cue,aim)
  const length=Math.hypot(line.x-cue.x,line.y-cue.y)
  const angle=Math.atan2(aim.dy,aim.dx)*180/Math.PI
  const hit=line.target
  const out=hit&&towards(line,hit)
  const end=hit&&out&&guide(balls,hit,out)
  return <g aria-hidden="true" pointerEvents="none">
    <Cue point={cue} aim={aim} charge={charge}/>
    <g className="bl-guide">
      <path d={'M'+cue.x+' '+cue.y+'L'+line.x+' '+line.y}/>
      <circle cx={line.x} cy={line.y} r={table.r}/>
      {hit&&end&&<line x1={hit.x} y1={hit.y} x2={end.x} y2={end.y}/>}
    </g>
    <g transform={'translate('+cue.x+' '+cue.y+') rotate('+angle+')'}>
      <circle r="27" stroke="#fffbe9" opacity=".46" strokeWidth="2" fill="none"/>
      {charge>0&&<circle r="27" fill="none" stroke="#ffda71" strokeWidth="6"
        pathLength="100" strokeDasharray={charge+' 100'} transform="rotate(-90)"/>}
      {length>125&&<g className="bl-direction" fill="none" stroke="#fff3ac" strokeWidth="5" strokeLinejoin="round">
        <path d="M55-12 66 0 55 12M71-12 82 0 71 12"/>
      </g>}
    </g>
  </g>
}

export function Table({balls,recent,cue,aim,active,placing,portrait,events,holding,charge,onAim,onPlace,onPlaced,onPower,onShoot}:Props){
  function key(e:KeyboardEvent){
    if(!active||holding||!cue)return
    const arrows:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
    const arrow=arrows[e.key]
    if(!arrow&&e.key!=='Enter')return
    e.preventDefault()
    if(placing){
      if(!arrow){onPlaced();return}
      const step=e.shiftKey?2:10
      const [x,y]=portrait?[-arrow[1],arrow[0]]:arrow
      const point={x:cue.x+x*step,y:cue.y+y*step}
      if(free(balls,point,0))onPlace(point)
    }else if(!arrow){
      if(!e.repeat)onShoot()
    }else if(arrow[0])onAim(turn(aim,arrow[0]*(e.shiftKey?.5:3)))
    else onPower(-arrow[1]*5)
  }

  return <TablePicture balls={balls} recent={recent} portrait={portrait}
    controls={{cue,aim,active,placing,events,holding,charge,onKeyDown:key}}/>
}

type Picture=Pick<Props,'balls'|'recent'|'portrait'>&{
  controls?:Pick<Props,'cue'|'aim'|'active'|'placing'|'events'|'holding'|'charge'>&{onKeyDown:(e:KeyboardEvent)=>void}
}

export function TablePicture({balls,recent,portrait,controls}:Picture){
  const paint=useId()
  const {cue,aim,active,placing,holding,charge=0}=controls??{}
  return <svg className={'bl-table'+(active?' active':'')+(charge?' armed':'')} viewBox={portrait?'-46 -46 592 1092':'-46 -46 1092 592'}
    role={controls?"application":"img"} tabIndex={controls?0:undefined} aria-label={!controls?"ビリヤード台":'ビリヤード台。'+(placing?'矢印キーで手球を移動し、Enterで決定':'スワイプで打つ。左右キーで向き、上下キーで強さ、Enterで打つ')}
    {...controls?.events} onKeyDown={controls?.onKeyDown}>
    <g transform={portrait?'translate(0 1000) rotate(-90)':undefined}>
      <Cloth id={paint} portrait={portrait}/>
      {controls&&!holding&&<rect className="bl-focus" x="-44" y="-44" width="1088" height="588" rx="41" fill="none" pointerEvents="none"/>}
      {active&&cue&&aim&&(placing?<circle cx={cue.x} cy={cue.y} r="29" fill="#ffdc9430" stroke="#ffdc94" strokeWidth="3" strokeDasharray="8 6"/>:
        <Sight balls={balls} cue={cue} aim={aim} charge={charge}/>)}
      {recent.length>1&&<ShotTrail recent={recent} balls={balls}/>}
      {balls.map((b,id)=>{
        const p=id===0&&cue&&active?cue:b
        return p&&<g key={id} className="bl-ball" data-ball={id} role="img" aria-label={ballName(id)}
          transform={'translate('+p.x+' '+p.y+')'}><g transform={'rotate('+(portrait?90:0)+') scale('+table.r/12+')'}>
            <ellipse cy="2" rx="12" ry="12" fill="#00161799"/>
            <Ball id={id}/>
            <circle r="12" fill={'url(#'+paint+'shine)'}/>
          </g></g>
      })}
    </g>
  </svg>
}
