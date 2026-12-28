import {useState} from 'react'
import {Lightbulb,RefreshCw} from 'lucide-react'
import {label} from '../../lib/daifugo/cards'
import {legal,type Actions as Limits} from '../../lib/poker/bet'
import {describe,suggest} from '../../lib/poker/coach'
import {total,type Move} from '../../lib/poker/model'
import type {View} from '../../lib/poker/view'
import {Card,Cards} from '../daifugo/Cards'
import {Modal} from '../Modal'
import {useHintDisplay} from '../Settings'

type Send=(move:Move)=>void
type Advice=ReturnType<typeof suggest>
type Props={v:View;enabled:boolean;solo:boolean;busy:boolean;send:Send;heading:string;best:number[]}

export function PlayerHand({hand,chosen,toggle,busy,best=[],recommended=[]}:{
  hand:number[];chosen:number[];toggle?:(id:number)=>void;busy:boolean;best?:number[];recommended?:number[]
}){
  return <div className="pk-hand">
      {hand.map(id=>toggle?<button type="button" key={id} aria-pressed={chosen.includes(id)} disabled={busy}
        aria-label={label(id)+'を交換'} data-recommended={recommended.includes(id)}
        onClick={()=>toggle(id)}><Card id={id}/>{chosen.includes(id)&&<span><RefreshCw size={13}/>交換</span>}</button>:
        <span key={id} data-best={best.includes(id)}><Card id={id}/></span>)}
    </div>
}

export function validAmount(raw:string,{min,max}:Limits){
  return /^\d+$/.test(raw)&&Number(raw)>=min&&Number(raw)<=max
}

export function Sizing({v,bounds,raw,setRaw,submit,cancel,busy}:{
  v:View;bounds:Limits;raw:string;setRaw:(s:string)=>void;submit?:Send;cancel?:()=>void;busy:boolean
}){
  const {min,max,call}=bounds
  const to=Number(raw)
  const ok=validAmount(raw,bounds)
  const clamp=(n:number)=>Math.min(max,Math.max(min,n))
  const pot=total(v.paid)+call
  const presets:[string,number][]=[['最小',min],['半ポット',clamp(v.price+Math.ceil(pot/2))],
    ['ポット',clamp(v.price+pot)],['全額',max]]
  const action=v.price?'レイズ':'ベット'
  return <div className="pk-sizing">
    <div className="pk-size-header"><label>{action}の合計
      <input value={raw} type="text" inputMode="numeric" maxLength={5} autoComplete="off" aria-label="ベットの合計"
        aria-invalid={!ok} onFocus={e=>e.target.select()} onChange={e=>setRaw(e.target.value.normalize('NFKC'))}/>点
    </label>
      <strong aria-live="polite">{ok?'追加 ＋'+(to-v.street[v.turn])+'点':min+'〜'+max+'点'}</strong>
    </div>
    {min!==max&&<>
      <input type="range" aria-label="合計を調整" min={min} max={max} step="1" value={clamp(to||0)}
        onChange={e=>setRaw(e.target.value)}/>
      <div className="pk-presets">{presets.map(([caption,n])=>
        <button key={caption} disabled={busy} onClick={()=>setRaw(String(n))}>{caption}</button>)}</div>
    </>}
    {submit&&cancel&&<div className="pk-buttons">
      <button className="pk-quiet" onClick={cancel}>戻る</button>
      <button className="pk-gold" data-action="confirm" disabled={busy||!ok} onClick={()=>submit({key:'raise',to})}>
        {ok&&to===max?'オールイン':action+'する'}</button>
    </div>}
  </div>
}

function Hint({v,hint,apply}:{v:View;hint:Advice;apply:()=>void}){
  const m=hint.move
  return <div className="pk-advice" role="status">
    <strong><Lightbulb size={18}/>{describe(v,m)}</strong>
    {m.key==='draw'&&m.cards.length>0&&<Cards cards={m.cards}/>}
    <p>{hint.reason}</p>
    {(m.key==='draw'||m.key==='raise')&&<button className="link" onClick={apply}>
      {m.key==='draw'?'おすすめの札を選ぶ':'おすすめ額を入力'}</button>}
  </div>
}

export function Actions({v,enabled,solo,busy,send,heading,best}:Props){
  const [chosen,select]=useState<number[]>([])
  const [raising,open]=useState<string>()
  const [pending,confirm]=useState<Move>()
  const [hints,advice,recommend]=useHintDisplay<Advice|undefined>(undefined)
  const bounds=legal(v)
  const {call,min,max,canRaise}=bounds
  const drawing=v.stage==='draw'
  const hand=v.hand
  const move=advice?.move
  function toggle(id:number){
    select(chosen.includes(id)?chosen.filter(c=>c!==id):[...chosen,id])
  }
  function submit(m:Move){
    if(busy||!enabled||pending)return
    if(m.key==='raise'&&m.to===max||m.key==='call'&&call===v.stack[v.turn])confirm(m)
    else send(m)
  }
  function apply(){
    if(move?.key==='draw')select(move.cards)
    if(move?.key==='raise')open(String(move.to))
  }
  const follow=call?'call':'check'
  return <section className="pk-actions" aria-label="手札と操作">
    <div className="pk-label">
      <strong>{heading}</strong>
      {enabled&&solo&&hints&&<button className="pk-hint" aria-pressed={!!advice} disabled={busy}
        onClick={()=>recommend(advice?undefined:suggest(v,'hard'))}><Lightbulb size={17}/>ヒント</button>}
    </div>
    {hand.length>0&&<PlayerHand hand={hand} chosen={chosen} toggle={drawing&&enabled?toggle:undefined}
      busy={busy} recommended={move?.key==='draw'?move.cards:[]} best={best}/>}
    {enabled&&advice&&<Hint v={v} hint={advice} apply={apply}/>}
    {enabled&&(drawing?<div className="pk-swap">
      <span>交換したい札をタップ。もう一度で解除</span>
      <div className="pk-buttons">
        <button className="pk-quiet" disabled={busy||!chosen.length} onClick={()=>select([])}>選び直す</button>
        <button className="pk-gold" data-action="draw" disabled={busy} onClick={()=>submit({key:'draw',cards:chosen})}>
          {chosen.length?chosen.length+'枚交換する':'交換しない'}</button>
      </div>
    </div>:raising!==undefined?<Sizing bounds={bounds} v={v} raw={raising} setRaw={open} submit={submit} cancel={()=>open(undefined)} busy={busy}/>:
      <div className="pk-buttons">
        {call>0&&<button className="pk-quiet" data-action="fold" data-recommended={move?.key==='fold'}
          disabled={busy} onClick={()=>submit({key:'fold'})}>フォールド</button>}
        <button className="pk-gold" data-action={follow} data-recommended={move?.key===follow}
          disabled={busy} onClick={()=>submit({key:follow})}>
          {call?<>コール<small>{call===v.stack[v.turn]?'全額 ':''}＋{call}点</small></>:'チェック'}
        </button>
        {canRaise&&<button className="pk-more" data-action="raise" data-recommended={move?.key==='raise'}
          disabled={busy} onClick={()=>open(String(move?.key==='raise'?move.to:min))}>{v.price?'レイズ':'ベット'}</button>}
      </div>)}
    {pending&&<Modal title="オールインしますか？" close={()=>confirm(undefined)}>
      <p>残りの{v.stack[v.turn]}点をすべて出します。このハンドの拠出は合計{v.paid[v.turn]+v.stack[v.turn]}点です。以降のベットは飛ばします。</p>
      <div className="row"><button className="sub" onClick={()=>confirm(undefined)}>キャンセル</button>
        <button className="primary" disabled={busy} onClick={()=>{confirm(undefined);send(pending)}}>全額を出す</button></div>
    </Modal>}
  </section>
}
