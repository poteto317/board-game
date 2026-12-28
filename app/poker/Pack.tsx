import {useEffect,useMemo,useState} from 'react'
import {BookOpen,ChevronDown,Play} from 'lucide-react'
import {variants,type Variant} from '../../lib/poker/model'
import {scan,type Batch} from '../../lib/poker/pack'
import {progress} from '../../lib/poker/practice'
import {readResults,type PokerResult} from '../../lib/poker/records'
import {usePlayer} from '../usePlayer'
import {PokerRound} from './Drill'
import {schedule} from './schedule'
import type {Source} from './Trial'

const empty:Batch={checked:0,missing:0,failed:0,analysisFailed:0,items:[]}
const pageSize=8
const filters={todo:'未正解',review:'要復習',all:'全問'}

function useBatch(rows:PokerResult[]){
  const [base,extend]=useState(empty)
  const [current,show]=useState(empty)
  const [failed,fail]=useState(false)
  const end=Math.min(base.checked+pageSize,rows.length)
  useEffect(()=>{
    if(base.checked===end)return
    // Analyze only the next group. The immutable base stays in place
    // while this group publishes individual finished hands.
    const work=scan(rows.slice(base.checked,end),b=>show({
      checked:base.checked+b.checked,missing:base.missing+b.missing,
      failed:base.failed+b.failed,analysisFailed:base.analysisFailed+b.analysisFailed,
      items:base.items.concat(b.items)
    }))
    return schedule(work,()=>{},()=>fail(true))
  },[base,end,rows])
  return {current,running:!failed&&current.checked<end,failed,more:()=>extend(current)}
}

function Collection({variant,rows}:{variant:Variant;rows:PokerResult[]}){
  const player=usePlayer()
  const {current,running,failed,more}=useBatch(rows)
  const {items,checked,missing}=current
  const [round,start]=useState<Source[]>()
  const [filter,select]=useState<keyof typeof filters>('todo')
  const status=items.map(progress)
  const sets={
    todo:items.filter((_,i)=>status[i]!=='solved'),
    review:items.filter((_,i)=>status[i]==='review'),
    all:items
  }
  const selected=sets[filter]
  const rest=rows.length-checked
  const solved=items.length-sets.todo.length
  const untouched=sets.todo.length-sets.review.length
  const done=!rest&&!failed
  return <div className="pk-collection" data-variant={variant} data-checked={checked}>
    {rows.length>0?<div className="pk-scan">
      <div role="status">
        <b>{running?'調べています…':failed?'途中で停止しました':'確認済み'} {checked} / {rows.length}件</b>
        {rest>0&&<span>未確認 {rest}件</span>}
      </div>
      <progress value={checked} max={rows.length} aria-label="対戦履歴の確認状況"/>
      {missing>0&&<span>成績のみ {missing}件</span>}
      {current.failed>0&&<span>読み込めない記録 {current.failed}件</span>}
      {current.analysisFailed>0&&<span>分析できない対戦 {current.analysisFailed}件</span>}
      {!running&&!failed&&rest>0&&<button onClick={more}>さらに調べる<ChevronDown size={17}/></button>}
    </div>:<p>{player?'この遊び方の対戦履歴がありません。':'ログインすると、自分の対戦から練習できます。'}</p>}
    {items.length>0?<div className="pk-sets">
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
    </div>:rows.length>0&&<p>{done?missing+current.failed===checked?'出題に使える手順がありません。':
      current.analysisFailed+missing+current.failed===checked?'分析を完了できませんでした。':
      '分析できた対戦に悪手候補はありません。':'確認した範囲に問題はまだありません。'}</p>}
    <button className="pk-example" onClick={()=>start([{example:variant}])} aria-label="例題を解く">
      <BookOpen size={19}/>例題を解く<small>記録に残りません</small>
    </button>
    <p className="pk-source-note">ログイン中のCPU戦・オンライン対戦で保存した手順が対象です。実戦の成績やチップは変わりません。</p>
    {round&&<PokerRound items={round} close={()=>start(undefined)}/>}
  </div>
}

export function PokerPack(){
  const [records]=useState(readResults)
  const [variant,choose]=useState<Variant>(records[0]?.variant??'holdem')
  const rows=useMemo(()=>records.filter(r=>r.variant===variant),[records,variant])
  return <section className="pk-pack" aria-label="ポーカーの練習問題">
    <div className="pk-tabs" role="group" aria-label="ポーカーの遊び方">
      {(['holdem','draw'] as const).map(k=><button key={k} aria-pressed={variant===k}
        onClick={()=>choose(k)}>{variants[k]}</button>)}
    </div>
    <Collection key={variant} variant={variant} rows={rows}/>
  </section>
}
