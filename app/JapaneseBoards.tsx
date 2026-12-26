import {useMemo,useState,type KeyboardEvent,type ReactNode,type CSSProperties} from 'react'
import {Check,Play,Hand,RefreshCcw,FlagTriangleRight} from 'lucide-react'
import {stone,other,sideName,type Action,type Position,type Side} from '../lib/game'
import {pointName} from '../lib/notation'
import {countGo,komi,type GoSize} from '../lib/go'
import {shogiDrops,shogiLegal,shogiPromotion,shogiSquare,shogiNames,symbols,handOrder,declarePoints} from '../lib/shogi'
import type {useTable} from './useTable'
import {Modal} from './Modal'

type Table=ReturnType<typeof useTable>
type Props={t:Table;pos:Position;disabled:boolean}
// The same input grid can submit an isolated exercise instead of a game.
type BoardInput={move:(action:Action)=>void;setError:(message:string)=>void}&Partial<Pick<Table,'live'|'local'>>
type BoardProps={pos:Position;overlay?:ReactNode}&({t:BoardInput;disabled:boolean}|{t?:never;disabled:true})

export function navigate(e:KeyboardEvent<HTMLButtonElement>,n:number,index:number){
  const offset:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-n,ArrowDown:n}
  if(!Object.hasOwn(offset,e.key))return
  e.preventDefault()
  const next=index+offset[e.key]
  if(Math.abs(offset[e.key])===1&&Math.floor(index/n)!==Math.floor(next/n))return
  const target=e.currentTarget.parentElement?.children[next] as HTMLButtonElement|undefined
  target?.focus()
}

export function star(n:GoSize,x:number,y:number){
  const c=(n-1)/2,edge=n===9?2:3
  const anchors=[edge,n-edge-1]
  if(n===19)anchors.push(c)
  return (x===c&&y===c)||(anchors.includes(x)&&anchors.includes(y))
}

export function GoBoard({t,pos,disabled,overlay}:BoardProps){
  const [aim,setAim]=useState<number>()
  const {n,review}=pos.go!
  const [focus,setFocus]=useState((n*n-1)/2)
  const score=useMemo(()=>review?countGo(pos):null,[pos,review])
  const confirm=n>9&&!review&&!disabled
  const who=stone(pos.turn)
  function tap(i:number){
    if(disabled)return
    if(review){t.move({control:'mark',to:i});return}
    if(pos.cells[i]){setAim(undefined);t.setError('');return}
    if(confirm&&aim!==i){setAim(i);t.setError('');return}
    t.move({to:i})
    setAim(undefined)
  }
  return <div className="japan-stage go-stage">
    <div className={'board-frame go n'+n} style={{'--lines':n} as CSSProperties}>
      <div className="grid" role="group" aria-label={n+'路盤'}>
        {pos.cells.map((cell,i)=>{
          const x=i%n,y=Math.floor(i/n),a=aim===i,dead=review?.dead.includes(i)
          const owner=score?.owner[i],neutral=review?.neutral.includes(i)
          const mark=review?!!cell||!!owner||!!neutral:!cell
          const cls=['cell',!disabled&&mark&&'enabled',star(n,x,y)&&'star',pos.last?.to===i&&'last',
            x===0&&'left-edge',x===n-1&&'right-edge',y===0&&'top-edge',y===n-1&&'bottom-edge',
            a&&'aim',dead&&'dead',neutral&&'neutral'].filter(Boolean).join(' ')
          const label=pointName(i,n)+' '+(cell?cell==='b'?'黒石':'白石':'空き')+(dead?' 死に石':owner?owner==='b'?' 黒の地':' 白の地':review&&!cell?' 中立':'')
          return <button key={i} className={cls} data-idx={i} aria-label={label} tabIndex={t&&i===focus?0:-1} aria-disabled={disabled||!mark} type="button"
            onFocus={()=>setFocus(i)} onKeyDown={e=>navigate(e,n,i)} onClick={()=>tap(i)}>
            {(cell||a)&&<span className={'stone '+(cell||who)}/>}
            {owner&&!dead&&<span className={'territory '+owner}/>}
            {dead&&<span className="dead-mark"/>}
            {neutral&&!dead&&<span className="neutral-mark"/>}
          </button>
        })}
      </div>
      {overlay}
    </div>
    {confirm&&<div className="confirm-point" aria-live="polite">
      <span title={aim===undefined?undefined:pointName(aim,n)}>{aim===undefined?'交点を選択':
        <><i className="aim-sample" aria-hidden="true"/>青い輪の場所を選択中</>}</span>
      <button className="primary" disabled={aim===undefined} onClick={()=>{if(aim!==undefined)tap(aim)}}><Check size={18}/>ここに打つ</button>
    </div>}
  </div>
}

export function GoTotals({pos}:{pos:Position}){
  const count=countGo(pos)
  return <div className="go-totals" aria-label="地の計算">
    {([0,1] as const).map(s=><div key={s}>
      <b>{s?'白':'黒'}</b>
      <span>地 {count.territory[s]} ＋ 取った石 {count.prisoners[s]}{s?' ＋ '+komi:''}</span><b>{count.totals[s]}目</b>
    </div>)}
  </div>
}
export function GoButtons({pos,t}:Pick<Props,'pos'|'t'>){
  const review=pos.go!.review,actor=t.live?.side??t.local?.cpu?.human??pos.turn
  if(!review)return <button disabled={t.busy||actor!==pos.turn} className="sub pass" onClick={()=>t.move({control:'pass',to:-1})}>
    <Hand size={18}/>{pos.go!.passes||t.local?.cpu?'パスして地を確認':'パス'}
  </button>
  const voted=review.agreed.includes(actor)
  return <>
    <button className="primary consent" disabled={t.busy||voted} onClick={()=>t.move({control:'accept',to:-1})}>
      <Check size={18}/>{t.local?.cpu?'この結果で終局':voted?'相手の確認を待っています':t.local?sideName('go',actor)+'がこの結果に同意':'この結果に同意'}
    </button>
    <button className="sub resume-play" disabled={t.busy} onClick={()=>t.move({control:'resume',to:-1})}><RefreshCcw size={18}/>対局を再開</button>
  </>
}

export function Koma({piece,back=false}:{piece:string;back?:boolean}){
  const k=piece[1]
  const symbol=k==='k'&&piece[0]==='w'?'王':symbols[k]
  return <span aria-hidden="true" className={'koma'+(back?' back':'')+(k===k.toUpperCase()?' red':'')}><span>{symbol}</span></span>
}

export function ShogiBoard({pos,t,disabled,reverse,overlay,hintDrop}:BoardProps&{reverse:boolean;hintDrop?:string}){
  const [origin,setOrigin]=useState<number>()
  const [drop,setDrop]=useState<string>()
  const [pending,setPending]=useState<Action>()
  const [focus,setFocus]=useState(40)
  const {cells,turn}=pos
  const near:Side=reverse?1:0
  const targets=useMemo(()=>new Set(drop?shogiDrops(pos,drop):shogiLegal(pos,origin)),[pos,drop,origin])
  const team=stone(turn)
  function chooseHand(piece:string){
    setOrigin(undefined)
    setDrop(drop===piece?undefined:piece)
    t?.setError('')
  }
  function clear(){setOrigin(undefined);setDrop(undefined);setPending(undefined)}
  function commit(action:Action){clear();t?.move(action)}
  function tap(i:number){
    if(disabled)return
    t.setError('')
    if(cells[i][0]===team){setOrigin(origin===i?undefined:i);setDrop(undefined);return}
    if(!targets.has(i)){
      if(drop&&!cells[i]){
        const extra=drop==='p'?'二歩や打ち歩詰め、行き所のない歩は打てません。':'印のある場所に打てます。'
        t.setError(extra)
      }else clear()
      return
    }
    if(drop)commit({to:i,drop})
    else if(origin!==undefined){
      const a={from:origin,to:i}
      if(shogiPromotion(pos,origin,i)==='choice')setPending(a)
      else commit(a)
    }
  }
  function tray(s:Side){
    const hand=pos.shogi!.hands[s]
    const pieces=handOrder.filter(p=>hand[p]>0)
    const active=!disabled&&turn===s
    return <div className={'tray '+(active?'mine':'')} aria-label={sideName('shogi',s)+'の持ち駒'} role="group">
      <span>{t?.live?s===t.live.side?'自分':'相手':t?.local?.cpu?s===t.local.cpu.human?'自分':'CPU':sideName('shogi',s)}の持ち駒</span>
      {!pieces.length&&<small>なし</small>}
      <div className="in-hand">{pieces.map(p=><button key={p} disabled={!active} data-drop={p} data-suggested={active&&hintDrop===p||undefined} aria-label={shogiNames[p]+' '+hand[p]+'枚を選ぶ'} aria-pressed={active&&drop===p} onClick={()=>chooseHand(p)}>
        <Koma piece={stone(s)+p}/>{hand[p]>1&&<b>{hand[p]}</b>}
      </button>)}</div>
    </div>
  }
  const original=pending?cells[pending.from!]:''
  return <div className="japan-stage shogi-stage">
    {tray(other(near))}
    <div className="board-frame shogi">
      <div className="grid" role="group" aria-label="将棋盤">
        {cells.map((_,j)=>{
          const i=reverse?80-j:j,v=cells[i]
          const own=v[0]===team,target=!disabled&&targets.has(i)
          const enabled=!disabled&&(own||target)
          const cls=['cell',i===origin&&'chosen',i===pos.last?.to&&'last',i===pos.last?.from&&'depart',target&&(v?'capture':'hint'),enabled&&'enabled',pos.check===i&&'check'].filter(Boolean).join(' ')
          const label=shogiSquare(i)+' '+(v?(v[0]==='b'?'先手':'後手')+' '+shogiNames[v[1]]:'空き')+(target?' 候補':'')
          return <button key={j} type="button" data-idx={i} aria-disabled={!enabled} onClick={()=>tap(i)} className={cls} aria-label={label} tabIndex={t&&focus===i?0:-1}
            onFocus={()=>setFocus(i)} onKeyDown={e=>{if(e.key==='Escape')clear();else navigate(e,9,j)}}>
            {v&&<Koma piece={v} back={v[0]!==stone(near)}/>}
          </button>
        })}
      </div>
      {overlay}
    </div>
    {tray(near)}
    {pending&&<Modal title="成りますか？" close={()=>setPending(undefined)}>
      <div className="shogi-choice row">
        <button className="sub" onClick={()=>commit(pending)}><Koma piece={original}/>成らない</button>
        <button className="primary" onClick={()=>commit({...pending,promotion:'+'})}><Koma piece={team+original[1].toUpperCase()}/>成る</button>
      </div>
    </Modal>}
  </div>
}
export function ShogiDeclare({t,pos}:Pick<Props,'pos'|'t'>){
  const [show,setShow]=useState(false)
  if(t.thinking||(t.live&&t.live.side!==pos.turn))return null
  const points=declarePoints(pos)
  if(!points)return null
  return <>
    <button className="primary" onClick={()=>setShow(true)}><FlagTriangleRight size={18}/>入玉宣言（{points}点）</button>
    {show&&<Modal title="入玉を宣言しますか？" close={()=>setShow(false)}>
      <p>{points>=31?'宣言すると勝ちになります。':'宣言すると持将棋で引き分けになります。'}</p>
      <button className="primary" onClick={()=>{setShow(false);t.move({control:'declare',to:-1})}}><Play size={17}/>宣言する</button>
    </Modal>}
  </>
}
