import {useMemo,useRef,useState,type ReactNode,type KeyboardEvent} from 'react'
import {Chessman,pieceNames} from './Pieces'
import {promotionNeeded,legal,titles,size,square,type Position,type Action} from '../lib/game'
import {Modal} from './Modal'

export function Field({pos,disabled,reverse,move,overlay}:{overlay?:ReactNode;pos:Position;disabled:boolean;reverse:boolean;move:(action:Action)=>void}){
  const [from,setFrom]=useState<number>()
  const [pending,setPending]=useState<Action>()
  const [focus,setFocus]=useState(-1)
  const grid=useRef<HTMLDivElement>(null)
  const {cells,kind,last}=pos
  const n=size(kind),chess=kind==='chess',go=kind==='gomoku'
  const choices=useMemo(()=>new Set(disabled?[]:legal(pos,from)),[pos,from,disabled])
  const mine=pos.turn===0?'w':'b'
  const display=(i:number)=>reverse?cells.length-1-i:i
  const canClick=(i:number)=>!disabled&&!pos.outcome&&(choices.has(i)||chess&&cells[i][0]===mine)
  function tap(i:number){
    if(disabled||pos.outcome)return
    if(chess&&cells[i][0]===mine){setFrom(from===i?undefined:i);return}
    if(!choices.has(i)){setFrom(undefined);return}
    if(chess&&from!==undefined){
      const action={from,to:i}
      if(promotionNeeded(pos,from,i)){setPending(action);return}
      move(action)
    }else move({to:i})
    setFrom(undefined)
  }
  function navigate(e:KeyboardEvent,i:number){
    if(e.key==='Escape'){setFrom(undefined);return}
    const k=display(i), x=k%n, y=Math.floor(k/n)
    const target:Record<string,number>={ArrowLeft:x>0?k-1:k,ArrowRight:x<n-1?k+1:k,ArrowUp:y>0?k-n:k,ArrowDown:y<n-1?k+n:k}
    if(target[e.key]===undefined)return
    e.preventDefault()
    const next=display(target[e.key])
    setFocus(next)
    grid.current?.querySelector<HTMLButtonElement>('[data-idx="'+next+'"]')?.focus()
  }
  const first=disabled?-1:focus===-1?(go?112:chess?(reverse?12:52):legal(pos)[0]??0):focus
  return <div className={'board-frame '+kind}>
    <div ref={grid} aria-label={titles[kind]+'の盤面'} role="group" className="grid">
      {cells.map((_,j)=>{
        const i=display(j), v=cells[i], x=i%n, y=Math.floor(i/n)
        const active=canClick(i)
        const isLast=last?.to===i
        const hint=!go&&!disabled&&choices.has(i)
        const star=go&&((x===7&&y===7)||([3,11].includes(x)&&[3,11].includes(y)))
        const label=(go?String.fromCharCode(65+x)+(15-y):square(i))+' '+(v?(v[0]==='b'?'黒':'白')+(chess?pieceNames[v[1]]:'石'):'空き')+(hint?' 候補':'')
        const flags=['cell',(x+y)%2?'odd':'',isLast?'last':'',last?.from===i?'depart':'',i===from?'chosen':'',active?'enabled':'',star?'star':'',pos.check===i?'check':'',pos.line?.includes(i)?'winning':'',hint?v?'capture':'hint':''].join(' ')
        return <button type="button" className={flags} data-idx={i} key={j} aria-label={label} tabIndex={first===i?0:-1} aria-disabled={!active} onKeyDown={e=>navigate(e,i)} onFocus={()=>setFocus(i)} onClick={()=>tap(i)}>
          {v&&(chess?<Chessman piece={v}/>:<span key={v} className={'stone '+v+(pos.flips?.includes(i)?' turned':'')}/>)}
          {chess&&j%8===0&&<small className="rank">{8-y}</small>}
          {chess&&j>=56&&<small className="file">{'abcdefgh'[x]}</small>}
        </button>
      })}
    </div>
    {overlay}
    {pending&&<Modal title="昇格する駒を選ぶ" close={()=>setPending(undefined)}>
      <div className="promote">{['q','r','b','n'].map(p=><button key={p} type="button" onClick={()=>{move({...pending,promotion:p});setPending(undefined);setFrom(undefined)}}><Chessman piece={mine+p}/>{pieceNames[p]}</button>)}</div>
    </Modal>}
  </div>
}
