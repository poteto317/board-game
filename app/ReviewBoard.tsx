import type {Action,Position} from '../lib/game'
import {Field} from './Field'
import {pointXY} from '../lib/places'
import {SpotLayer,type Guide} from './Places'
import {GoBoard,ShogiBoard} from './JapaneseBoards'

export type Comparison='before'|'actual'|'reply'|'better'
type Marks={view:Comparison;move:Action;better?:Action;reply?:Action}

// The overlay shares the grid's square and rotation. It never intercepts
// input or alters pieces, selections, game rules or the saved position.
export function Marks({marks,n,reverse,stones}:{marks:Marks;n:number;reverse:boolean;stones:boolean}){
  const centre=(i:number)=>pointXY(i,n,reverse)
  function mark(a:Action|undefined,ink:string){
    if(!a||a.to<0)return null
    const [x,y]=centre(a.to)
    const [sx,sy]=centre(a.from??a.to)
    const angle=Math.atan2(y-sy,x-sx)*180/Math.PI,d=Math.hypot(x-sx,y-sy)-.37
    const ring=stones?<circle r={.45} cx={x} cy={y}/>:<rect x={x-.46} y={y-.46} width={.92} height={.92} rx={.09}/>
    return <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <g stroke="#22213d" strokeWidth={stones ? .16 : .108}>{ring}</g>
      <g stroke={ink} strokeWidth={stones ? .092 : .062}>{ring}</g>
      {a.from!==undefined&&<g transform={'translate('+sx+' '+sy+') rotate('+angle+')'}>
        <path d={'M.1 0H'+(d-.19)+'v-.115L'+d+' 0l-.19 .115V.052H.1Z'} fill={ink} stroke="#272036" strokeWidth=".09"/>
        <path d={'M.1 0H'+(d-.16)+'M'+(d-.19)+' -.115L'+d+' 0l-.19 .115Z'} fill={ink} stroke={ink} strokeWidth=".044"/>
      </g>}
    </g>
  }
  const {view,move,better,reply}=marks
  const active=view==='actual'?move:view==='reply'?reply:view==='better'?better:undefined
  return <svg className="review-marks" data-from={active?.from} data-to={active?.to} viewBox={'0 0 '+n+' '+n} aria-hidden="true">
    {(view==='actual'||view==='before')&&mark(move,'#d6baff')}
    {(view==='better'||view==='before')&&mark(better,'#57ffce')}
    {view==='reply'&&mark(reply,'#ff9970')}
  </svg>
}

export function Diagram({pos,reverse,marks,guide}:{pos:Position;reverse:boolean;marks?:Marks;guide?:Guide}){
  return <>
    {marks&&<Marks marks={marks} n={Math.sqrt(pos.cells.length)} reverse={reverse} stones={!pos.shogi&&!pos.fen}/>}
    {guide&&<SpotLayer pos={pos} reverse={reverse} guide={guide}
      active={marks?.view==='better'?marks.better:marks?.view==='actual'?marks.move:marks?.view==='reply'?marks.reply:undefined}/>}
  </>
}

export function Board({pos,reverse,marks,guide}:{pos:Position;reverse:boolean;marks?:Marks;guide?:Guide}){
  const overlay=<Diagram pos={pos} reverse={reverse} marks={marks} guide={guide}/>
  if(pos.kind==='go')return <GoBoard pos={pos} disabled overlay={overlay}/>
  if(pos.kind==='shogi')return <ShogiBoard pos={pos} reverse={reverse} disabled overlay={overlay}/>
  return <Field pos={pos} reverse={reverse} disabled move={()=>{}} overlay={overlay}/>
}
