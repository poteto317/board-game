import {useEffect,useMemo,useState} from 'react'
import {BookOpen,ChevronDown,ListChecks,Play,Target} from 'lucide-react'
import {focusReport} from '../../lib/poker/focus'
import {variants,type Variant} from '../../lib/poker/model'
import {availableBatch,emptyBatch,joinBatches,scan,scanIssue,type Batch} from '../../lib/poker/pack'
import {practiceSets} from '../../lib/poker/practice'
import {readResults,type PokerResult} from '../../lib/poker/records'
import {usePlayer} from '../usePlayer'
import {PokerRound} from './Drill'
import {PokerFocus,type Choice} from './Focus'
import {schedule} from './schedule'
import type {Source} from './Trial'

const pageSize=8
const filters={todo:'未正解',review:'要復習',all:'全問'}

function useBatch(rows:PokerResult[]){
  const [base,extend]=useState(emptyBatch)
  const [current,show]=useState(emptyBatch)
  const [failed,fail]=useState(false)
  const [auto,continueScan]=useState(false)
  const end=Math.min(base.checked+pageSize,rows.length)
  useEffect(()=>{
    if(base.checked===end)return
    // Analyze only the next group. The immutable base stays in place
    // while this group publishes individual finished hands.
    let latest=base
    const work=scan(rows.slice(base.checked,end),b=>{
      latest=joinBatches(base,b)
      show(latest)
    })
    return schedule(work,()=>{
      if(auto&&end<rows.length)extend(latest)
    },()=>fail(true))
  },[base,end,rows,auto])
  const running=!failed&&current.checked<(auto?rows.length:end)
  function more(all=false){
    continueScan(all)
    extend(current)
  }
  return {current,running,failed,more}
}

type Filter=keyof typeof filters
type PracticeProps={
  batch:Batch;partial:boolean;filter:Filter;select:(filter:Filter)=>void;start:(items:Source[])=>void
}
function PracticeSets({batch,partial,filter,select,start}:PracticeProps){
  const {items}=batch
  if(!items.length)return <p>{partial?'確認した範囲に問題はまだありません。':
    scanIssue(batch)??'分析できた対戦に悪手候補はありません。'}</p>
  const sets=practiceSets(items)
  const notice=sets.blocked?<p role="status">練習記録を読み込めないか競合したため、{sets.blocked}問を除外しました。</p>:null
  if(!sets.all.length)return notice
  const selected=sets[filter]
  const solved=sets.all.length-sets.todo.length
  const untouched=sets.todo.length-sets.review.length
  return <div className="pk-sets">
    {notice}
    <p>未挑戦 <b>{untouched}問</b> ・ 正解済み <b>{solved}問</b></p>
    <div className="pk-filters" role="group" aria-label="問題を絞り込む">
      {(Object.keys(filters) as (keyof typeof filters)[]).map(key=>
        <button key={key} aria-label={filters[key]} aria-pressed={filter===key} onClick={()=>select(key)}>
          {filters[key]}<b>{sets[key].length}問</b>
        </button>)}
    </div>
    <button className="pk-gold" aria-label="練習を始める" disabled={!selected.length}
      onClick={()=>start(selected)}><Play size={17} fill="currentColor"/>練習を始める ・ {selected.length}問</button>
    <p>{filter==='review'?'間違えたか答えを見て、まだ正解していない問題です。':
      filter==='todo'?'未挑戦と要復習の問題です。一度でも正解すると正解済みになります。':
      '正解済みも含め、見つかった問題を新しい対戦から解きます。'}</p>
  </div>
}

function Collection({variant,rows,focus}:{variant:Variant;rows:PokerResult[];focus:boolean}){
  const [choice,pick]=useState<Choice>()
  const player=usePlayer()
  const {current:scanned,running,failed,more}=useBatch(rows)
  const current=focus?scanned:availableBatch(scanned)
  // The progress line and the analysis must describe the same hands,
  // including sync conflicts that arrived after scanning.
  const report=focus?focusReport(current.hands,variant):undefined
  const conflicts=current.conflicts+(report?.conflicts??0)
  const {checked,missing}=current
  const [round,start]=useState<Source[]>()
  const [filter,select]=useState<Filter>('todo')
  const rest=rows.length-checked
  const done=!rest&&!failed
  return <div className="pk-collection" data-variant={variant} data-checked={checked}>
    {rows.length>0?<div className="pk-scan">
      <div role="status">
        <b>{running?'調べています…':failed?'途中で停止しました':'確認済み'} {checked} / {rows.length}件</b>
        {rest>0&&<span>未確認 {rest}件</span>}
      </div>
      <progress value={checked} max={rows.length} aria-label="対戦履歴の確認状況"/>
      {missing>0&&<span>成績のみ {missing}件</span>}
      {conflicts>0&&<span>同期の競合 {conflicts}件</span>}
      {current.failed>0&&<span>読み込めない記録 {current.failed}件</span>}
      {current.analysisFailed>0&&<span>分析できない対戦 {current.analysisFailed}件</span>}
      {!running&&!failed&&rest>0&&<button onClick={()=>more()}>さらに調べる<ChevronDown size={17}/></button>}
      {!running&&!failed&&rest>pageSize&&<button onClick={()=>more(true)}>残りをすべて調べる</button>}
    </div>:<p>{player?'この遊び方の対戦履歴がありません。':'ログインすると、自分の対戦から練習できます。'}</p>}
    {report?<PokerFocus batch={current} report={report} partial={!done} choice={choice} pick={pick} begin={start}/>:
      rows.length>0&&<PracticeSets batch={current} partial={!done} filter={filter} select={select} start={start}/>}
    <button className="pk-example" onClick={()=>start([{example:variant}])} aria-label="例題を解く">
      <BookOpen size={19}/>例題を解く<small>記録に残りません</small>
    </button>
    <p className="pk-source-note">ログイン中のCPU戦・オンライン対戦で保存した手順が対象です。実戦の成績やチップは変わりません。</p>
    {round&&<PokerRound items={round} close={()=>start(undefined)}/>}
  </div>
}

export function PokerPack({focus=false}:{focus?:boolean}){
  const [analysis,switchView]=useState(focus)
  const [records]=useState(readResults)
  const [variant,choose]=useState<Variant>(records[0]?.variant??'holdem')
  const rows=useMemo(()=>records.filter(r=>r.variant===variant),[records,variant])
  return <section className="pk-pack" aria-label={analysis?'ポーカーの弱点分析':'ポーカーの練習問題'}>
    <div className="pk-tabs" role="group" aria-label="ポーカーの遊び方">
      {(['holdem','draw'] as const).map(k=><button key={k} aria-pressed={variant===k}
        onClick={()=>choose(k)}>{variants[k]}</button>)}
    </div>
    {!focus&&<div className="pk-study" role="group" aria-label="練習の選び方">
      <button aria-pressed={!analysis} onClick={()=>switchView(false)}><ListChecks size={17}/>練習問題</button>
      <button aria-pressed={analysis} onClick={()=>switchView(true)} aria-label="弱点分析"><Target size={17}/>弱点分析</button>
    </div>}
    <Collection key={variant} variant={variant} rows={rows} focus={analysis}/>
  </section>
}
