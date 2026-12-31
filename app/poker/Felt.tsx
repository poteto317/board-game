import {UserRound} from 'lucide-react'
import {bigSeat,smallSeat,stages,total} from '../../lib/poker/model'
import type {View} from '../../lib/poker/view'
import {Card} from '../daifugo/Cards'
import {actionText} from './Guide'

export function seatNames(v:View,people:number){
  return Array.from({length:v.count},(_,i)=>i===v.seat?'あなた':i>=people?'CPU '+(i-people+1):(i+1)+'番席')
}

export function Chip(){
  return <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle r="13" cx="14" cy="14" fill="#d67a30" stroke="#ffdd98"/>
    <circle r="11" cx="14" cy="14" strokeWidth="3.5" stroke="#fff1b9" strokeDasharray="4.32 4.32"/>
    <circle r="8" cx="14" cy="14" fill="#9e421d" stroke="#ffd283"/>
    <path d="M14 8L18.5 14L14 20L9.5 14Z" fill="#ffeab1"/>
  </svg>
}

export function CommunityCards({board,used=[]}:{board:number[];used?:number[]}){
  return <div className="pk-board" aria-label="場のカード">
    {['♠','♥','♦','♣','♠'].map((s,i)=>{
      const id=board[i]
      return id===undefined?<span key={i} className="pk-slot" aria-hidden="true">{s}</span>:
        <span key={'c'+id} data-best={used.includes(id)}><Card id={id}/></span>
    })}
  </div>
}

export function DrawBacks(){
  return <div className="pk-backs" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i}/>)}</div>
}

function Seats({v,names}:{v:View;names:string[]}){
  return <div className="pk-seats" data-count={v.count}>
    {names.map((name,i)=>{
      const blind=i===bigSeat(v)?'BB':i===smallSeat(v)?'SB':''
      const status=v.folded[i]?'フォールド':v.stage==='draw'&&v.exchanged[i]?'交換済み':
        !v.stack[i]?'全額 '+v.paid[i]:v.turn===i?'手番':v.street[i]?v.street[i]+'点':v.acted[i]===0?'チェック':''
      return <div key={i} className="pk-seat" data-turn={v.turn===i} data-fold={v.folded[i]} data-you={v.seat===i}>
        <div><b title={name}>{v.seat===i&&name!=='あなた'&&<UserRound size={14} aria-label="あなた"/>}{name}</b>
          <span>{v.dealer===i&&<i>親</i>}{blind&&<i>{blind}</i>}</span></div>
        <div><strong aria-label={'残り'+v.stack[i]+'点'}>{v.stack[i].toLocaleString('ja-JP')}</strong>
          <small>{status}</small></div>
      </div>
    })}
  </div>
}

export function Felt({v,names,used,history=false}:{v:View;names:string[];used:number[];history?:boolean}){
  const last=v.log.at(-1)
  return <section className="pk-felt" aria-label="卓">
    <Seats v={v} names={names}/>
    <div className="pk-center">
      <div className="pk-total"><Chip/>ポット <strong>{total(v.paid).toLocaleString('ja-JP')}</strong>点</div>
      <div className="pk-stage">
        <b>{v.variant==='draw'&&v.stage==='preflop'?'交換前':stages[v.stage]}</b>
        {!v.result&&v.stage!=='draw'&&<span>現在 {v.price}点</span>}
      </div>
    </div>
    {v.variant==='holdem'?<CommunityCards board={v.board} used={used}/>:!v.result&&<div className="pk-draw-info">
      <DrawBacks/>
      <span>{v.stage==='preflop'?'このベットのあと、1回交換できます':
        v.stage==='draw'?v.exchanged.filter(Boolean).length+'人が交換を完了':'交換後の5枚で勝負します'}</span>
    </div>}
    {!history&&<p className="pk-last" aria-live="polite">{last&&<>{names[last.seat]}　{actionText(last)}</>}</p>}
  </section>
}
