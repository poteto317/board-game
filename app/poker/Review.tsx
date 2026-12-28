import {useEffect,useState} from 'react'
import {ArrowRight,CircleCheck,Info,ScanSearch} from 'lucide-react'
import {describe} from '../../lib/poker/coach'
import {stages} from '../../lib/poker/model'
import type {Replay} from '../../lib/poker/replay'
import {analyze,trials,type Estimate,type Finding} from '../../lib/poker/review'
import type {View} from '../../lib/poker/view'
import {Cards} from '../daifugo/Cards'

type Props={game:Replay;answers?:Finding[];save:(items:Finding[])=>void;jump:(step:number)=>void}
const points=(n:number,digits=2)=>n.toLocaleString('ja-JP',{maximumFractionDigits:digits})+'点'

function evidence(gap:number,threshold:number){
  const close=gap!==threshold&&points(gap)===points(threshold)
  const digits=close?3:2
  const actual=points(gap,digits),limit=points(threshold,digits)
  const note=close&&actual===limit?(gap>threshold?'（丸める前は目安より上）':'（丸める前は目安より下）'):''
  return '平均差 '+actual+' ・ 判定の目安 '+limit+note
}

function Option({v,value,title}:{v:View;value:Estimate;title:string}){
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

function Assessment({finding,v,jump}:{finding:Finding;v:View;jump:(step:number)=>void}){
  const {step,mistake,actual,best,gap,threshold,reason}=finding
  const status=mistake?'悪手候補':gap===0?'有力な手':'僅差'
  const stage=v.variant==='draw'&&v.stage==='preflop'?'交換前':stages[v.stage]
  return <article className="pk-assessment" data-step={step} data-mistake={mistake}>
    <div className="pk-finding-title">
      <h3>{step}手目 ・ {stage}</h3>
      <span>{mistake?<ScanSearch size={16}/>:<CircleCheck size={16}/>}{status}</span>
    </div>
    {v.variant==='holdem'&&<div className="pk-context">
      <span>手札<Cards cards={v.hand}/></span>
      {v.board.length>0&&<span>場<Cards cards={v.board}/></span>}
    </div>}
    {v.variant==='draw'&&v.stage!=='draw'&&<div className="pk-context"><span>手札<Cards cards={v.hand}/></span></div>}
    <div className="pk-compare">
      <Option v={v} value={actual} title="実際の手"/>
      <Option v={v} value={best} title="CPUの提案"/>
    </div>
    <p>{reason}</p>
    <div className="pk-evidence"><small>{evidence(gap,threshold)}</small>
      <button onClick={()=>jump(step)}>この手を見る<ArrowRight size={16}/></button>
    </div>
  </article>
}

function Method({draw}:{draw:boolean}){
  return <details className="pk-method">
    <summary><Info size={16}/>試算の見方</summary>
    <p>その手を選ぶ直前に分かる情報で、未知の札を{trials}回配り直します。実際の勝敗や、後から見えた札は使いません。</p>
    <p>平均は、今から受け取るチップから追加で出す分を引いた点数です。すでに出した分は含めず、フォールドは0点です。</p>
    <p>増額はポットの半分を目安に、可能な金額と実際の金額を比較します。相手は払える範囲でコールし、その後の追加ベットはないと仮定します。
      {draw&&'交換のときは32通りを試します。ほかの人の交換は、公開された交換枚数と通常のCPUの選び方を参考にします。'}
      駆け引きやブラフまでは読めないため、必ず得をする手を示すものではありません。</p>
    <p>平均差が、2点・ポットの5%・試算のばらつき（差の標準誤差の3倍）のうち最も大きな値を超えた手を「悪手候補」とします。判定には丸める前の値を使い、表示は通常、小数第2位までです。</p>
  </details>
}

export function Review({game,answers,save,jump}:Props){
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(answers)return
    const work=analyze(game)
    let timer:number
    function run(){
      const until=performance.now()+8
      try{
        do{
          const part=work.next()
          if(part.done){save(part.value);return}
        }while(performance.now()<until)
        timer=window.setTimeout(run,0)
      }catch{fail(true)}
    }
    timer=window.setTimeout(run,0)
    return ()=>window.clearTimeout(timer)
  },[answers,game,save])
  if(failed)return <p className="pk-empty" role="alert">このハンドを分析できませんでした。再生から手順を確認できます。</p>
  if(!answers)return <p className="pk-empty" role="status">あなたの選択を比較しています…</p>
  if(!answers.length)return <p className="pk-empty">このハンドでは、あなたが選べる手がありませんでした。</p>
  const mistakes=answers.filter(a=>a.mistake).length
  return <div className="pk-findings">
    <div className="pk-overview">
      <b>{mistakes?'悪手候補 '+mistakes+'手':'大きな差のある手はありません'}</b>
      <span>あなたの {answers.length} 手を分析</span>
    </div>
    <p>その時の札で{trials}回試算。平均は、受け取りからこの手の追加分を引いた点数です。</p>
    <Method draw={game.frames[0].variant==='draw'}/>
    {answers.map(a=><Assessment key={a.step} finding={a} v={game.frames[a.step-1]} jump={jump}/>)}
  </div>
}
