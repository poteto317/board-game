import {useState,type CSSProperties} from 'react'
import {legal,size,titles,type Position} from '../lib/game'
import {countGo} from '../lib/go'
import {shogiNames} from '../lib/shogi'
import type {Lesson} from '../lib/tutorial/model'
import {Koma,navigate,star} from './JapaneseBoards'
import {Chessman,pieceNames} from './Pieces'

function pieceLabel(pos:Position,value:string){
  if(!value)return '空き'
  if(pos.shogi)return (value[0]==='b'?'先手の':'後手の')+shogiNames[value[1]]
  return (value[0]==='b'?'黒':'白')+(pos.kind==='chess'?pieceNames[value[1]]:'石')
}
function Marker({type}:{type:string}){
  return <span className={'tutorial-marker tutorial-'+type} aria-hidden="true"/>
}
type Props={
  lesson:Lesson;pos:Position;selected?:number|string;guided:boolean;locked:boolean;tap:(i:number)=>void
}
export function TutorialBoard({lesson,pos,selected,guided,locked,tap}:Props){
  const {kind,cells,go,shogi}=pos
  const n=size(kind),chess=kind==='chess',review=go?.review
  const [cursor,setCursor]=useState(()=>guided?(lesson.answers?.[0].from??lesson.answers?.[0].to??-1):-1)
  const targets=locked||!guided?[]:lesson.answers??[]
  const inspection=!!lesson.choices
  const fixed=locked||inspection
  const from=typeof selected==='number'?selected:undefined
  const candidates=new Set(from===undefined||fixed?[]:legal(pos,from))
  const score=review?countGo(pos):null
  const resolved=pos!==lesson.pos
  const entry=cursor>=0?cursor:lesson.focus?.[0]??Math.floor(cells.length/2)
  return <div className="tutorial-board japan-stage">
    <div className={'board-frame '+kind} style={{'--lines':n} as CSSProperties}>
      <div className="grid" role="group" aria-label={titles[kind]+'の練習盤'}>
        {cells.map((v,i)=>{
          const x=i%n,y=Math.floor(i/n)
          const dead=review?.dead.includes(i),neutral=review?.neutral.includes(i),owner=score?.owner[i]
          const chosen=from===i,source=targets.some(a=>a.from===i)
          const target=targets.some(a=>a.to===i&&(a.from??a.drop)===selected)
          const focus=!resolved&&lesson.focus?.includes(i)
          const last=resolved&&pos.last?.to===i
          const dot=go?star(go.n,x,y):kind==='gomoku'&&((x===7&&y===7)||[3,11].includes(x)&&[3,11].includes(y))
          const marker=target?'target':chosen?'selected':source?'source':focus?'focus':undefined
          const cue=target?'行き先':chosen?'選択中':source?'動かす駒':focus?'注目':last?'直前の手':''
          const state=dead?'死に石':neutral?'中立':owner?(owner==='b'?'黒の地':'白の地'):''
          const label=['上から'+(y+1)+'、左から'+(x+1),pieceLabel(pos,v),cue,state,pos.check===i?'王手':''].filter(Boolean).join(' ')
          const cls=['cell',!fixed&&'enabled',chosen&&'chosen',last&&'last',dot&&'star',
            chess&&(x+y)%2&&'odd',resolved&&pos.last?.from===i&&'depart',pos.check===i&&'check',
            !target&&candidates.has(i)&&(v?'capture':'hint'),pos.line?.includes(i)&&'winning',
            x===0&&'left-edge',x===n-1&&'right-edge',y===0&&'top-edge',y===n-1&&'bottom-edge',
            dead&&'dead',neutral&&'neutral'].filter(Boolean).join(' ')
          return <button type="button" className={cls} key={i} data-idx={i} aria-label={label} aria-disabled={fixed}
            tabIndex={i===entry?0:-1} onFocus={()=>setCursor(i)} onKeyDown={e=>navigate(e,n,i)} onClick={()=>{if(!fixed)tap(i)}}>
            {v&&(chess?<Chessman piece={v}/>:shogi?<Koma piece={v} back={v[0]==='w'}/>:
              <span key={v} className={'stone '+v+(pos.flips?.includes(i)?' turned':'')}/>)}
            {owner&&!dead&&<span className={'territory '+owner}/>}
            {dead&&<span className="dead-mark"/>}
            {neutral&&!dead&&<span className="neutral-mark"/>}
            {marker&&<Marker type={marker}/>}
          </button>
        })}
      </div>
    </div>
  </div>
}
