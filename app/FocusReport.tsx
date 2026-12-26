import {useMemo,useState} from 'react'
import {ChartSpline,CheckCircle2,ChevronDown,Layers3,RotateCcw,Target} from 'lucide-react'
import {chooseSet,mixedSet,percent,type Counts,type Group} from '../lib/training/study'
import type {Question} from '../lib/drill/questions'
import type {Topic} from '../lib/training/topics'
import type {MatchCount} from '../lib/training/reviewIndex'
import {evidence,recentChange} from '../lib/training/trends'
import {trainingBook} from './useDrills'

type Start=(list:Question[])=>void
type View=(topic:Topic)=>void
type Actions={begin:Start;view:View;matches?:MatchCount[]}
function rate(c:Counts){
  const value=percent(c)
  return value===null?'—':value+'%'
}

export function FocusReport({items,gamesRead,begin,view,matches}:Actions&{items:Question[];gamesRead:number}){
  const book=useMemo(()=>trainingBook(items),[items])
  const [picked,select]=useState<Topic>()
  const {groups,counts,review,active}=book
  const chosen=groups.find(g=>g.topic===picked)??groups[0]
  const batch=mixedSet(book)
  return <div className="focus-report">
    <div className="training-totals">
      <div><small>分析した対局</small><strong>{gamesRead}<i>局</i></strong></div>
      <div><small>見直す手</small><strong>{book.total}<i>手</i></strong></div>
      <div><small>自力正解率</small><strong>{rate(counts)}</strong></div>
    </div>
    <div className="training-summary">
      <span>{counts.tries?'自力正解 '+counts.solo+' / '+counts.tries+'回':'自力正解率は練習後に表示'}</span>
      <span>要復習 <b>{review.length}問</b></span>
    </div>
    {counts.legacyReview+counts.legacySolved>0&&<p className="old-progress">
      旧版の正解済み{counts.legacySolved}問・要復習{counts.legacyReview}問も出題順に反映しています。
    </p>}
    <div className="training-order">
      <h3>{active.length?'練習の優先順':'復習できるテーマ'}</h3>
      <small>{groups.length}テーマ</small>
    </div>
    {groups.map((g,i)=><Theme key={g.topic} group={g} rank={i+1} selected={g===chosen}
      select={()=>select(g.topic)} begin={begin} view={view} matches={matches}/>)}
    {(groups.length>1||review.length>0)&&<div className="training-mix">
      {groups.length>1&&<button className="sub mix-focus" onClick={()=>begin(batch)}>
        <Layers3 size={17}/>まとめて練習（{batch.length}問）</button>}
      {review.length>0&&<button className="sub review-focus" onClick={()=>begin(chooseSet(review))}>
        <RotateCcw size={17}/>要復習だけ（{review.length}問）</button>}
    </div>}
  </div>
}

function Theme({group:g,rank,selected,select,begin,view,matches}:Actions&{
  group:Group;rank:number;selected:boolean;select:()=>void
}){
  const {rows,active,review,counts:c,blunders}=g
  const total=rows.length
  const unplayed=active.length-review.length
  const known=total-active.length
  const ready=active.length?active:rows
  const label=active.length?(g.games>1?'繰り返し注意':review.length?'もう一度':'まず試そう'):'おさらい'
  const start=chooseSet(ready,5)
  return <section className={'theme-card'+(selected?' selected':'')} data-topic={g.topic}>
    <button className="theme-title" onClick={select} aria-pressed={selected}>
      <span className="theme-rank">{selected?<Target size={22}/>:rank}</span>
      <span className="theme-name"><b>{g.info.name}</b>
        <small>{g.games}局で{total}手　{c.tries?'自力正解率 '+rate(c):review.length?'要復習 '+review.length+'問':known===total?'正解済み':'未挑戦 '+unplayed+'問'}</small>
      </span>
      {selected?<span className="theme-tag">{label}</span>:<ChevronDown size={18}/>}
    </button>
    {selected&&<div className="theme-detail">
      <p className="theme-advice">{g.info.advice}</p>
      <div className="theme-numbers">
        <p><b>対局</b><span>悪手 {blunders}手・疑問手 {total-blunders}手</span></p>
        <p><b>練習</b><span>{c.tries?'自力正解 '+c.solo+' / '+c.tries+'回':c.legacyReview+c.legacySolved?'旧版の記録のみ':'まだ解いていません'}</span></p>
        {c.tries>0&&<small>ヒントで正解 {c.hint}回・間違い {c.miss}回・解答を先に見た {c.reveal}回
          {c.repaired>0&&<>／その場で解き直せたのは{c.repaired}回</>}</small>}
      </div>
      <div className="theme-meter" aria-hidden="true">
        <i className="weak" style={{width:100*review.length/total+'%'}}/>
        <i className="fresh" style={{width:100*unplayed/total+'%'}}/>
        <i className="learnt" style={{width:100*known/total+'%'}}/>
      </div>
      <div className="theme-key">
        <span><i className="weak"/>要復習 {review.length}</span>
        <span><i className="fresh"/>未挑戦 {unplayed}</span>
        <span><i className="learnt"/>正解済み {known}</span>
      </div>
      <button className="primary train-theme" onClick={()=>begin(start)}>
        {active.length?'重点練習':'もう一度練習'}（{start.length}問）
      </button>
      {matches&&<ThemeProgress group={g} matches={matches}/>}
      <div className="theme-followup">
        <button className="link trend-theme" onClick={e=>{
          const dialog=e.currentTarget.closest('dialog')
          if(dialog)dialog.scrollTop=0
          view(g.topic)
        }}><ChartSpline size={16}/>このテーマの推移</button>
        {start.length<total&&<button className="link train-entire" onClick={()=>begin(chooseSet(rows))}>全{total}問を解く</button>}
      </div>
      {!active.length&&c.unaided===total&&<p className="theme-done"><CheckCircle2 size={16}/>全問、直近の挑戦で自力正解</p>}
    </div>}
  </section>
}

function ThemeProgress({group,matches}:{group:Group;matches:MatchCount[]}){
  const data=evidence(matches,group.rows,group.topic)
  const minor=group.blunders===0
  const games=recentChange(data.games,'games',minor)
  const practice=recentChange(data.practice,'practice')
  if(!games&&!practice)return null
  return <div className="theme-progress">
    <h4>直近とその前の比較</h4>
    {games&&<Comparison title={minor?'疑問手率':'悪手率'} unit="局" result={games}/>}
    {practice&&<Comparison title="自力正解率" unit="回" result={practice}/>}
  </div>
}

function Comparison({title,unit,result}:{title:string;unit:string;result:NonNullable<ReturnType<typeof recentChange>>}){
  const {now,then,change,size}=result
  return <div className="compare-row">
    <span>{title}<small>{size}{unit}ずつ</small></span>
    <div><span>{then}% → {now}%</span>
      <b className={change>0?'improved':change<0?'declined':'steady'}>
        {change===0?'変化なし':Math.abs(change)+'ポイント'+(change>0?'改善':'悪化')}
      </b>
    </div>
  </div>
}
