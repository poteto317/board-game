import {useLayoutEffect,useRef,type KeyboardEvent} from 'react'
import {label} from '../../lib/daifugo/cards'
import type {Board} from '../../lib/memory/game'
import type {GameSound} from '../hockey/useRink'
import {BackDesign,Front,useArtId} from './Art'

type Props={board:Board;locked:boolean;select:(i:number)=>void;hint?:number;sound:GameSound}

function accessible(i:number,value:Board['cards'][number],hint:boolean){
  const name=value===null?'伏せ札':value==='taken'?'獲得済み':label(value)
  return (i+1)+'枚目、'+name+(hint?'、ここをめくる':'')
}

function navigate(event:KeyboardEvent<HTMLDivElement>){
  if(!(event.target instanceof HTMLButtonElement))return
  const step=({ArrowRight:1,ArrowLeft:-1,ArrowDown:1,ArrowUp:-1})[event.key]
  if(!step)return
  event.preventDefault()
  const vertical=event.key==='ArrowUp'||event.key==='ArrowDown'
  const cells=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button'))
  for(let i=cells.indexOf(event.target)+step;i>=0&&i<cells.length;i+=step){
    // The last row of a 52-card deal can start in a different column.
    if(vertical&&cells[i].offsetLeft!==event.target.offsetLeft)continue
    if(cells[i].classList.contains('taken'))continue
    cells[i].focus()
    break
  }
}

export function CardGrid({board,select,locked,hint,sound}:Props){
  const id=useArtId()
  const root=useRef<HTMLDivElement>(null)
  const previous=useRef(board)
  useLayoutEffect(()=>{
    if(previous.current!==board&&sound.enabled&&board.open.length>previous.current.open.length&&!document.hidden)
      sound.tap(!board.match,board.match?1:.68)
    previous.current=board
    const grid=root.current
    if(!grid)return
    const focus=document.activeElement
    if(focus&&grid.contains(focus)&&(focus.classList.contains('taken')||hint!==undefined)){
      grid.querySelector<HTMLButtonElement>(hint!==undefined?'.hint':'button:not(.taken)')?.focus({preventScroll:true})
    }
  },[board,hint,sound])
  return <div className="mm-space">
    <svg aria-hidden="true" width="0" height="0" className="mm-defs"><BackDesign id={id}/></svg>
    <div className="mm-grid" data-size={board.cards.length} ref={root} onKeyDown={navigate} role="group" aria-label="札をめくる">
      {board.cards.map((card,i)=>{
        const taken=card==='taken',shown=typeof card==='number'
        const disabled=locked||card!==null||hint!==undefined&&hint!==i
        return <button key={i} type="button" aria-label={accessible(i,card,hint===i)}
          className={'mm-slot'+(taken?' taken':shown?' shown':'')+(shown&&board.match?' matched':'')+(hint===i?' hint':'')}
          tabIndex={taken||hint!==undefined&&hint!==i?-1:0} aria-disabled={disabled}
          onClick={()=>{if(!disabled)select(i)}}>
          {!taken&&<span className="mm-paper">
            <svg aria-hidden="true" className="mm-back" viewBox="0 0 80 106"><use href={'#'+id}/></svg>
            {shown&&<Front id={card}/>}
          </span>}
        </button>
      })}
    </div>
  </div>
}
