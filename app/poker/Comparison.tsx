import {Info} from 'lucide-react'
import {describe} from '../../lib/poker/coach'
import {trials,type Estimate} from '../../lib/poker/review'
import type {View} from '../../lib/poker/view'
import {Cards} from '../daifugo/Cards'

const points=(n:number,digits=2)=>n.toLocaleString('ja-JP',{maximumFractionDigits:digits})+'点'

export function evidence(gap:number,threshold:number){
  const close=gap!==threshold&&points(gap)===points(threshold)
  const digits=close?3:2
  const actual=points(gap,digits),limit=points(threshold,digits)
  const note=close&&actual===limit?(gap>threshold?'（丸める前は目安より上）':'（丸める前は目安より下）'):''
  return '平均差 '+actual+' ・ 判定の目安 '+limit+note
}

export function Option({v,value,title}:{v:View;value:Estimate;title:string}){
  const {move,net,cost}=value
  const exchange=move.key==='draw'?move.cards:null
  const keep=exchange?v.hand.filter(c=>!exchange.includes(c)):[]
  return <div className="pk-option">
    <small>{title}</small>
    <b>{describe(v,move)}</b>
    {exchange?<div className="pk-choice-cards">
      {exchange.length>0&&<span>替える<Cards cards={exchange}/></span>}
      {keep.length>0&&<span>残す<Cards cards={keep}/></span>}
    </div>:<span>追加 {points(cost)}</span>}
    <span>平均 {net>0?'＋':''}{points(net)}</span>
  </div>
}

export function Method({draw,practice=false}:{draw:boolean;practice?:boolean}){
  return <details className="pk-method">
    <summary><Info size={16}/>試算の見方</summary>
    <p>その手を選ぶ直前に分かる情報で、未知の札を{trials}回配り直します。実際の勝敗や、後から見えた札は使いません。</p>
    <p>平均は、今から受け取るチップから追加で出す分を引いた点数です。すでに出した分は含めず、フォールドは0点です。</p>
    <p>増額はポットの半分を目安に、{practice?'回答で指定した金額も候補に入れて比べます。':'可能な金額と実際の金額を比較します。'}相手は払える範囲でコールし、その後の追加ベットはないと仮定します。
      {draw&&'交換のときは32通りを試します。ほかの人の交換は、公開された交換枚数と通常のCPUの選び方を参考にします。'}
      駆け引きやブラフまでは読めないため、必ず得をする手を示すものではありません。</p>
    <p>平均差が、2点・ポットの5%・試算のばらつき（差の標準誤差の3倍）のうち最も大きな値を超えた手を「悪手候補」とします。判定には丸める前の値を使い、表示は通常、小数第2位までです。</p>
    {practice&&<p>平均が最高の手は同率でも正解です。実戦の手より平均が高く、最高との差が今回の判定の目安以内なら、別解として正解にします。</p>}
  </details>
}
