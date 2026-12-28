import {useId} from 'react'
import {ChevronDown,Layers3,Lightbulb,ListChecks,Play,RotateCcw,Target} from 'lucide-react'
import {focusReport,mix,practiceSet,rate,type FocusGroup,type FocusReport,type Pattern} from '../../lib/poker/focus'
import type {Exercise} from '../../lib/poker/drill'
import type {Variant} from '../../lib/poker/model'
import {scanIssue,type Batch} from '../../lib/poker/pack'
import type {Topic} from '../../lib/poker/topics'
import {usePlayer} from '../usePlayer'

const guide:Record<Topic,[string,string]>={
  exchange:['手札交換','先に残したい役を探そう。あと1枚で完成する役と、今のペアの両方を比べよう。'],
  pressure:['大きな支払い','続けるのに残り全部かポットの半分以上が必要な場面。支払う額と、勝ったときに戻る額を比べよう。'],
  opening:['序盤の参加','最初の手札の強さに加えて、自分の後に何人が賭けられるかを確かめよう。'],
  response:['相手の賭けへの対応','今から足す額に注目。もう場に出したチップに引っ張られず、役が強くなる余地を考えよう。'],
  closing:['最後の賭け','もう札は増えない。追加なしで勝負する場合と、賭けて相手がついてきた場合を比べよう。'],
  middle:['途中で賭ける判断','次の共通札で強くなるのはどんな手？ 自分と相手の両方を考えて、今賭ける利点を探そう。']
}
const patterns:Record<Pattern,string>={
  fold:'勝ち目に対して支払いが小さい場面で降りがち',
  stay:'勝ち目に対して支払いが大きくても続けがち',
  excess:'賭ける額を大きくしがち',
  passive:'賭け増しを見送るか、額を抑えがち',
  many:'交換する札が多め',
  few:'交換する札が少なめ',
  selection:'交換の枚数は同じでも、残す札に見直す余地あり'
}

type Begin=(items:Exercise[])=>void
type Numbers=Pick<FocusReport,'mistakes'|'decisions'|'stats'>
function Metrics({mistakes,decisions,stats:{tries,solo}}:Numbers){
  return <div className="pk-metrics">
    <div>実戦の悪手候補<span><b>{rate(mistakes,decisions)}%</b> {mistakes} / {decisions}手</span></div>
    <div>練習の自力正解<span>{tries?<><b>{rate(solo,tries)}%</b> {solo} / {tries}回</>:<b>未実施</b>}</span></div>
  </div>
}

function Breakdown({stats:s}:Numbers){
  if(!s.tries)return null
  return <div className="pk-outcomes">
    <span>ヒント正解 {s.hint}回</span><span>誤答 {s.miss}回</span><span>答えを見た {s.reveal}回</span>
    {s.repaired>0&&<span>うち訂正 {s.repaired}回</span>}
  </div>
}

function Launch({title,items,begin,main=false}:{title:string;items:Exercise[];begin:Begin;main?:boolean}){
  const id=useId()
  if(!items.length)return null
  const Icon=main?Play:title==='まとめて練習'?Layers3:title==='再挑戦だけ'?RotateCcw:ListChecks
  return <button aria-label={title} aria-describedby={id} onClick={()=>begin(items)} className={main?'pk-gold':'pk-focus-action'}>
    <Icon size={17} fill={main?'currentColor':'none'}/>{title}<span id={id}>{items.length}問</span>
  </button>
}

function TopicBody({group:g,begin}:{group:FocusGroup;begin:Begin}){
  const items=practiceSet(g)
  return <div className="pk-topic-body">
    <Metrics {...g}/>
    <Breakdown {...g}/>
    {g.trend&&<p className="pk-pattern">{patterns[g.trend.kind]}（{g.trend.hands}ハンド）</p>}
    <p className="pk-point"><Lightbulb size={18}/>{guide[g.topic][1]}</p>
    <div className="pk-progress-counts">
      <span>未挑戦 {g.fresh.length}問</span><span>自力で解決 {g.mastered.length}問</span>
      {g.blocked>0&&<span>除外 {g.blocked}問</span>}
    </div>
    <Launch title={g.priority?'重点練習':'おさらい'} items={items} begin={begin} main/>
    {g.ordered.length>items.length&&<Launch title="このテーマの全問" items={g.ordered} begin={begin}/>}
  </div>
}

export type Choice=Topic|null|undefined
type Select={choice:Choice;pick:(topic:Choice)=>void;begin:Begin}
function Topics({report,choice,pick,begin}:Select&{report:FocusReport}){
  const available=report.groups.filter(g=>g.ordered.length)
  const other=report.groups.filter(g=>!g.ordered.length)
  const selected=choice===null?null:available.find(g=>g.topic===choice)??available[0]
  function start(items:Exercise[]){
    // Pin even the automatically expanded topic before the first save can
    // reorder the list. Keep an explicitly collapsed list closed.
    if(selected)pick(selected.topic)
    begin(items)
  }
  return <>
    {available.length>0&&<div className="pk-topics">
      <h3><Target size={19}/>{available[0].priority?'今のおすすめ順':'おさらい'}</h3>
      {available.map((g,i)=>{
        const active=selected===g
        return <div key={g.topic} className="pk-category" data-topic={g.topic}>
          <button className="pk-topic" aria-expanded={active} onClick={()=>pick(active?null:g.topic)}>
            <b>{i+1}</b>
            <span><strong>{guide[g.topic][0]}</strong>
              <small>{g.priority?'再挑戦 '+g.retry.length+'問':'おさらい'} ・ {g.affected}ハンド{g.affected===1?'（参考）':''}</small>
            </span>
            <ChevronDown size={19}/>
          </button>
          {active&&<TopicBody group={g} begin={start}/>}
        </div>
      })}
      <div className="pk-mix">
        <Launch title="まとめて練習" items={mix(report)} begin={start}/>
        <Launch title="再挑戦だけ" items={report.retry} begin={start}/>
      </div>
    </div>}
    {other.length>0&&<div className="pk-focus-other">
      <h3>実戦の内訳（出題なし）</h3>
      {other.map(g=><div key={g.topic}>
        <strong>{guide[g.topic][0]}</strong>
        {g.blocked>0&&<span>{g.affected}ハンド ・ 除外 {g.blocked}問</span>}
        <Metrics {...g}/>
      </div>)}
    </div>}
  </>
}
type Props=Select&{batch:Batch;variant:Variant;partial:boolean}
export function PokerFocus({batch,variant,partial,...select}:Props){
  const player=usePlayer()
  if(!player)return null
  const r=focusReport(batch.hands,variant)
  const issue=scanIssue(batch,r.conflicts)
  const pending=player.sync==='saving'||player.sync==='retry'
  return <section className="pk-focus" aria-label="判断の傾向と重点練習">
    {pending&&<p role="status">{player.sync==='retry'?'保存できていません。再試行します。':'同期中です。'}集計は暫定です。</p>}
    {r.conflicts>0&&(!issue||partial||batch.analysisFailed>0)&&<p role="status">同期の競合で{r.conflicts}ハンドを除外しました。再読み込みで確認できます。</p>}
    {r.blocked>0&&<p role="status">練習記録を読み込めないか競合したため、{r.blocked}問を練習とその集計から除外しました。実戦の判断は含みます。</p>}
    {r.hands>0?<div className="pk-focus-summary">
      <strong>{r.hands}ハンドを分析{partial?'（暫定）':''}</strong>
      {r.decisions>0?<Metrics {...r}/>:<p>自分で選ぶ場面がありませんでした。</p>}
    </div>:issue&&!partial&&<p>{issue}</p>}
    {r.decisions>0&&<>
      {!r.mistakes&&<p>分析できた対戦に悪手候補はありません。</p>}
      <Topics report={r} {...select}/>
      <details className="pk-focus-help">
        <summary>集計とおすすめ順について</summary>
        <Breakdown {...r}/>
        <p>実戦は自分で選んだ手のうち、CPUが悪手候補とした割合です。1ハンドの結果は参考です。試算は512回で、ブラフは考慮しません。</p>
        <p>練習は毎回の最初の回答で集計します。ヒントや答えの表示、誤答は再挑戦に残ります。訂正後も、別の回で自力正解すると復習の優先度が下がります。</p>
        <p>同じハンドのつまずきはテーマごとに一度だけ重く見ます。重点練習とまとめて練習は、再挑戦を先に最大5問。自力で解けた問題はおさらいできます。</p>
      </details>
    </>}
  </section>
}
