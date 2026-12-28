import {useState} from 'react'
import {Check,Eye,Lightbulb} from 'lucide-react'
import {legal} from '../../lib/poker/bet'
import {best,handName} from '../../lib/poker/hand'
import {total,type Move} from '../../lib/poker/model'
import type {View} from '../../lib/poker/view'
import {useHintDisplay} from '../Settings'
import {PlayerHand,Sizing,validAmount} from './Actions'
import {Felt,seatNames} from './Felt'

// Only the visible table is available here. A hint draws attention to a
// decision factor without using the stored answer or a suggested move.
function clue(v:View){
  const cards=v.hand.concat(v.board)
  const role=cards.length>=5?'今の役は'+handName(best(cards))+'。':''
  if(v.stage==='draw')return role+'残したい組み合わせと、新しい札で狙える役を考えてみよう。'
  const {call}=legal(v)
  const opponents=v.folded.filter(f=>!f).length-1
  return role+'残る相手は'+opponents+'人。'+(call?
    'ポットは'+total(v.paid)+'点。勝負を続けるための追加'+call+'点に見合う強さかな？':
    '追加なしでも続けられます。相手が同じ額を出したら、今の手札で有利かな？')
}

type Props={v:View;step:number;people:number;busy:boolean;submit:(move:Move|undefined,hint:boolean)=>void}

export function Question({v,step,people,busy,submit}:Props){
  const bounds=legal(v)
  const {min,call,canRaise}=bounds
  const drawing=v.stage==='draw'
  const [chosen,select]=useState<number[]>([])
  const [pick,choose]=useState<Move['key']>()
  const [raw,setRaw]=useState(String(min))
  const [hints,show,display]=useHintDisplay(false)
  const [hinted,used]=useState(false)
  const answer:Move|undefined=drawing?{key:'draw',cards:chosen}:
    pick==='raise'?validAmount(raw,bounds)?{key:'raise',to:Number(raw)}:undefined:
    pick&&pick!=='draw'?{key:pick}:undefined
  const follow=call?'call':'check'
  function toggle(id:number){
    select(chosen.includes(id)?chosen.filter(c=>c!==id):[...chosen,id])
  }
  return <div className="pk-question" data-step={step} aria-busy={busy}>
    <Felt v={v} names={seatNames(v,people)} used={[]}/>
    <fieldset className="pk-actions" disabled={busy}>
      <div className="pk-label">
        <strong>{drawing?'どの札を替える？':'ここでどうする？'}</strong>
        {hints&&<button className="pk-hint" aria-pressed={show} onClick={()=>{used(true);display(!show)}}>
          <Lightbulb size={17}/>ヒント</button>}
      </div>
      <PlayerHand hand={v.hand} chosen={chosen} toggle={drawing?toggle:undefined} busy={busy}/>
      {show&&<p className="pk-clue" role="status">{clue(v)}</p>}
      {drawing?<div className="pk-swap">
        <span>交換する札をタップ。もう一度で解除</span>
        <b aria-live="polite">{chosen.length?chosen.length+'枚を交換':'交換しない（5枚を残す）'}</b>
      </div>:<>
        <div className="pk-buttons pk-choices" role="group" aria-label="次の一手を選ぶ">
          {call>0&&<button data-action="fold" aria-pressed={pick==='fold'} onClick={()=>choose('fold')}>フォールド</button>}
          <button data-action={follow} aria-pressed={pick===follow} onClick={()=>choose(follow)}>
            {call?<>コール<small>{call===v.stack[v.turn]?'全額 ':''}＋{call}点</small></>:'チェック'}
          </button>
          {canRaise&&<button data-action="raise" aria-pressed={pick==='raise'} onClick={()=>choose('raise')}>
            {v.price?'レイズ':'ベット'}</button>}
        </div>
        {pick==='raise'&&<Sizing v={v} bounds={bounds} raw={raw} setRaw={setRaw} busy={busy}/>}
      </>}
      <div className="pk-response">
        <button onClick={()=>submit(undefined,hinted)}><Eye size={17}/>答えを見る</button>
        <button className="pk-gold" disabled={busy||!answer} onClick={()=>submit(answer,hinted)}>
          <Check size={18}/>{busy?'採点中…':'答える'}</button>
      </div>
    </fieldset>
  </div>
}
