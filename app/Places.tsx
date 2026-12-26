import {useLayoutEffect,useRef,useState,type CSSProperties,type ReactNode} from 'react'
import {ArrowRight,MousePointerClick} from 'lucide-react'
import type {Action,Position} from '../lib/game'
import {coordinate,moveWords,parts,pointXY,spokenLine,symbolsByRole,type Places,type Shape,type Spot} from '../lib/places'

export function usePlaces(pins:Places){
  const [selected,set]=useState<{pins:Places;index:number}>()
  const focus=selected?.pins===pins?selected.index:undefined
  function toggle(index:number){
    set(focus===index?undefined:{pins,index})
  }
  return {pins,focus,toggle,clear:()=>set(undefined)}
}
export type Guide=ReturnType<typeof usePlaces>

const paths:Record<Shape,string>={
  target:'M10 2a8 8 0 1 1 0 16 8 8 0 1 1 0-16Z M10 6.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 1 0 0-6.4Z',
  origin:'M10 1 19 17H1Z',
  reply:'M10 0 20 10 10 20 0 10Z',
  played:'M2 2H18V18H2Z',
  star:'M10 0 13 6.4 20 7.5 15 12.4 16 19.6 10 16 4 19.6 5 12.4 0 7.5 7 6.4Z',
  cross:'M7 1H13V7H19V13H13V19H7V13H1V7H7Z',
  heart:'M10 19 2 11C-4 3 5-2 10 5 15-2 24 3 18 11Z',
  hex:'M5 1H15L20 10 15 19H5L0 10Z'
}

function Glyph({spot}:{spot:Spot}){
  return <path fillRule="evenodd" d={paths[spot.shape]} fill={symbolsByRole[spot.shape].color}/>
}
function SymbolKey({spot,guide,children,passive}:{spot:Spot;guide:Guide;children?:ReactNode;passive?:boolean}){
  const {color,name}=symbolsByRole[spot.shape]
  const style={'--spot':color} as CSSProperties
  const content=<><svg viewBox="-1 -1 22 22" aria-hidden="true"><Glyph spot={spot}/></svg>{children}</>
  if(passive)return <i className="point-key passive" style={style} aria-hidden="true">{content}</i>
  return <button type="button" className={'point-key'+(children?' named':'')} style={style}
    data-point={spot.index} data-shape={spot.shape} aria-pressed={guide.focus===spot.index}
    title={name+'（'+spot.code+'）'} aria-label={(children?children+'・':'')+name+'を盤上で強調（'+spot.code+'）'}
    onClick={e=>{e.stopPropagation();guide.toggle(spot.index)}}
    onKeyDown={e=>{if(e.key==='Escape'&&guide.focus!==undefined){e.preventDefault();e.stopPropagation();guide.clear()}}}>
    {content}
  </button>
}

export function PlaceText({pos,text,guide}:{pos:Position;text:string;guide:Guide}){
  return <>{parts(pos,spokenLine(pos,text)).map((part,i)=>{
    if(typeof part==='string')return part
    const spot=guide.pins.get(part)
    return spot?<SymbolKey spot={spot} key={i} guide={guide}/>:coordinate(pos,part)
  })}</>
}

type Label={pos:Position;move:Action;guide:Guide;passive?:boolean}
export function MoveKey({pos,move,guide,passive}:Label){
  const {start,end}=moveWords(pos,move)
  const from=move.from!==undefined&&guide.pins.get(move.from)
  const to=guide.pins.get(move.to)
  if(!to)return <>{end}</>
  return <span className="move-keys">
    {from&&<><SymbolKey spot={from} guide={guide} passive={passive}>{start}</SymbolKey><ArrowRight size={16} aria-hidden="true"/></>}
    <SymbolKey spot={to} guide={guide} passive={passive}>{end}</SymbolKey>
  </span>
}

export function PlaceHelp({guide}:{guide:Guide}){
  if(!guide.pins.size)return null
  return <small className="point-help"><MousePointerClick size={14} aria-hidden="true"/>
    {guide.focus===undefined?'文中の印を押すと盤上で光ります':'同じ印をもう一度押すと戻ります'}</small>
}

// All visual pointers are painted above the exact game grid. The overlay is
// deliberately inert, even when a marker is selected in the explanation.
export function SpotLayer({pos,guide,reverse,active}:{pos:Position;guide:Guide;reverse:boolean;active?:Action}){
  const {pins,focus}=guide
  const marker=useRef<SVGCircleElement>(null)
  const hot=focus===undefined?undefined:pins.get(focus)
  useLayoutEffect(()=>{
    const ring=marker.current
    if(!hot||!ring)return
    // Long comments can push the board behind the dialog's sticky header.
    // Move only as far as needed to reveal the selected cell and its halo.
    const dialog=ring.closest('dialog')
    const head=dialog?.querySelector('.modal-head')
    const top=head?.getBoundingClientRect().bottom??0
    const bottom=dialog?.getBoundingClientRect().bottom??innerHeight
    const rect=ring.getBoundingClientRect()
    const margin=rect.width*.65
    const diff=Math.min(0,rect.top-top-margin)||Math.max(0,rect.bottom+margin-bottom)
    if(diff)(dialog??window).scrollBy(0,diff)
  },[hot,reverse])
  if(!pins.size)return null
  const n=Math.sqrt(pos.cells.length)
  const [cx,cy]=pointXY(hot?.index??0,n,reverse)
  const reach=n>=15?1.14:.81
  return <svg className="board-spots" viewBox={'0 0 '+n+' '+n} aria-hidden="true" data-focus={focus}>
    {hot&&<svg width={n} height={n} overflow="hidden" className="spotlight" key={hot.index}>
      <path fill="#0e0d27" opacity=".46" fillRule="evenodd"
        d={'M0 0H'+n+'V'+n+'H0Z M'+(cx-reach)+' '+cy+'a'+reach+' '+reach+' 0 1 1 '+2*reach+' 0a'+reach+' '+reach+' 0 1 1 '+(-2*reach)+' 0Z'}/>
      <g transform={'translate('+cx+' '+cy+')'} fill="none">
        <circle r={reach} stroke="#14142b" strokeWidth={.16}/>
        <circle r={reach} stroke={symbolsByRole[hot.shape].color} strokeWidth={.09}/>
        <circle className="spot-wave" r={reach*.96} stroke="#fff" strokeWidth={.066}/>
      </g>
    </svg>}
    {[...pins.values()].map(spot=>{
      const {index,shape}=spot
      const [x,y]=pointXY(index,n,reverse)
      const occupied=!!pos.cells[index]
      const pick=focus===index
      // Stones have no lettering. Centre their symbol and leave a rim of
      // the stone visible. Keep royal piece badges inside their own tile.
      const royal=!!(pos.fen||pos.shogi)
      const secondary=!!active&&active.to!==index&&active.from!==index&&!pick
      const badge=royal&&(occupied||secondary&&pins.size>4)
      const size=badge ? .40 : occupied ? (n>=13 ? .53 : .46) : royal ? .55 : n>=15 ? .80 : .68
      const shift=badge ? .274 : 0
      return <g key={index} data-spot={index} data-shape={shape} data-x={x} data-y={y}
          opacity={hot&&!pick ? .32 : secondary&&pins.size>4 ? .82 : 1} transform={'translate('+x+' '+y+')'}>
        {badge&&<g fill="none">
          <rect x={-.455} y={-.455} width={.91} height={.91} rx={.09} stroke="#171728" strokeWidth={.079}/>
          <rect x={-.455} y={-.455} width={.91} height={.91} rx={.09} stroke={symbolsByRole[shape].color} strokeWidth={.042}/>
        </g>}
        {pick&&<circle ref={marker} r={.45} fill="none" stroke="#fff" strokeWidth={.065}/>}
        <g transform={'translate('+shift+' '+(-shift)+') scale('+(size/20)+') translate(-10 -10)'}>
          <path d={paths[shape]} stroke="#121626" strokeWidth="5" strokeLinejoin="round" fill="#121626"/>
          <Glyph spot={spot}/>
        </g>
      </g>
    })}
  </svg>
}
