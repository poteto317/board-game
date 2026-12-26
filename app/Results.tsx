import {useMemo,useState,type ReactNode} from 'react'
import {ChartNoAxesColumn,Check,ChevronDown,Globe,History,LayoutGrid,Smartphone,Trophy} from 'lucide-react'
import {titles,games,sideName,type Kind} from '../lib/game'
import {levels,levelNames,type Level} from '../lib/cpu/level'
import {byLevel,modes,rateText,resultType,summarize,type Mode,type Result,type Summary} from '../lib/results'
import {Modal} from './Modal'
import {Art} from './Pieces'
import {Bot} from './Solo'
import type {useTable} from './useTable'

type Table=ReturnType<typeof useTable>
type Scope=Kind|'all'
const labels={cpu:'CPU対戦',online:'オンライン',shared:'1台で対戦'}
const name=(kind:Scope)=>kind==='all'?'全ゲーム':titles[kind]
const seats=['先手','後手'] as const
const number=(n:number)=>n.toLocaleString('ja-JP')

function Totals({s,kind,shared}:{s:Summary;kind:Scope;shared:boolean}){
  const rate=rateText(s)
  return <section className="result-overview" aria-label="通算成績" aria-live="polite">
    <div className="win-ring">
      <svg aria-hidden="true" viewBox="0 0 112 112" fill="none" strokeWidth="9">
        <circle cx="56" cy="56" r="49" stroke="#414257"/>
        {s.rate!==null&&s.rate>0&&<circle cx="56" cy="56" r="49" pathLength="100" stroke="currentColor" strokeLinecap="round"
          strokeDasharray={s.rate*100+' 100'} transform="rotate(-90 56 56)"/>}
      </svg>
      <div><b>{rate}</b><small>{shared?'先手勝率':'勝率'}</small></div>
    </div>
    <div className="result-sum">
      <div className="result-scope"><strong>{name(kind)}</strong><span>{number(s.played)}局</span></div>
      <div className="counters">
        <div className="win"><b>{number(s.wins)}</b><small>{shared?'先手勝ち':'勝ち'}</small></div>
        <div className="loss"><b>{number(s.losses)}</b><small>{shared?'後手勝ち':'負け'}</small></div>
        <div className="draw"><b>{number(s.draws)}</b><small>引き分け</small></div>
      </div>
    </div>
  </section>
}
function StatRow({icon,label,s,id}:{icon?:ReactNode;label:string;s:Summary;id:string}){
  return <tr data-row={id} className={s.played?'':'unplayed'}>
    <th scope="row"><div>{icon}{label}</div></th>
    <td className="win">{number(s.wins)}</td><td className="loss">{number(s.losses)}</td><td>{number(s.draws)}</td>
    <td className="result-rate">
      <div><span aria-hidden="true"><i style={{width:(s.rate??0)*100+'%'}}/></span><b>{rateText(s)}</b></div>
    </td>
  </tr>
}
function Breakdown({rows,mode}:{rows:Result[];mode:Mode}){
  return <table className={'result-table '+mode}>
    <caption>{mode==='cpu'?'CPUの強さ別':mode==='online'?'あなたの手番別':'手番別の成績'}</caption>
    <thead><tr><th scope="col">{mode==='cpu'?'強さ':'手番'}</th>
      {['勝ち','負け','引分','勝率'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>
      {mode==='cpu'?levels.map(l=><StatRow id={l} key={l} label={levelNames[l]} icon={<Bot level={l}/>} s={byLevel(rows,l)}/>):
        ([0,1] as const).map(side=>{
          // Both seats share one history on the same device.
          const seat=mode==='shared'?summarize(rows,side):summarize(rows.filter(r=>r.side===side))
          return <StatRow id={String(side)} key={side} label={seats[side]} s={seat}/>
        })}
    </tbody>
  </table>
}

function PastGame({r}:{r:Result}){
  const value=resultType(r)
  const shared=r.mode==='shared'
  const result=value==='draw'?'引き分け':shared?seats[r.winner!]+'勝ち':value==='win'?'勝ち':'負け'
  const dt=new Date(r.at)
  const two=(n:number)=>String(n).padStart(2,'0')
  const date=dt.getFullYear()+'/'+two(dt.getMonth()+1)+'/'+two(dt.getDate())
  const seat=r.kind==='shogi'?seats[r.side]:seats[r.side]+'・'+sideName(r.kind,r.side)
  return <li className={'past-game '+r.kind}>
    <span className={'past-mark '+value}>{result}</span>
    <div className="past-info">
      <div><b>{titles[r.kind]}{r.size?' '+r.size+'路':''}</b>
        {r.level&&<span className={'past-level '+r.level}>{levelNames[r.level]}</span>}
      </div>
      <small>{shared?'':seat+' ｜ '}{r.ply}手・{r.reason}</small>
    </div>
    <time dateTime={dt.toISOString()}>{date}<span>{two(dt.getHours())+':'+two(dt.getMinutes())}</span></time>
  </li>
}
function Log({rows,cpu}:{rows:Result[];cpu:boolean}){
  const [filter,setFilter]=useState<Level|'all'>('all')
  const [limit,setLimit]=useState(10)
  const filtered=filter==='all'?rows:rows.filter(r=>r.level===filter)
  return <section className="result-log">
    <header>
      <h3><History size={19}/>対戦履歴</h3>
      {cpu&&<label className="filter-level">
        <select aria-label="履歴の強さ" value={filter} onChange={e=>{setLimit(10);setFilter(e.target.value as Level|'all')}}>
          <option value="all">すべての強さ</option>
          {levels.map(l=><option value={l} key={l}>{levelNames[l]}</option>)}
        </select><ChevronDown size={16} aria-hidden="true"/>
      </label>}
    </header>
    {filtered.length?<ul>{filtered.slice(0,limit).map(r=><PastGame key={r.id} r={r}/>)}</ul>:
      <div className="result-empty"><Trophy size={24}/>まだ記録がありません。<small>対局が終わると自動で記録されます。</small></div>}
    {filtered.length>limit&&<button className="link more-records" onClick={()=>setLimit(n=>n+10)}>もっと見る（残り{number(filtered.length-limit)}局）</button>}
  </section>
}

export function ResultBook({t}:{t:Table}){
  const {pos,live,local,results}=t
  const [mode,setMode]=useState<Mode>(live?'online':local&&!local.cpu?'shared':'cpu')
  const [kind,setKind]=useState<Scope>(pos?.kind??'all')
  const rows=useMemo(()=>results.rows.filter(r=>r.mode===mode&&(kind==='all'||r.kind===kind)),[mode,kind,results.rows])
  const summary=summarize(rows)
  return <Modal title="対戦成績" icon={<Trophy aria-hidden="true" size={23}/>} className="result-book" close={()=>t.show(null)}>
    <div className={'record-view '+kind}>
      <div className="result-modes" role="group" aria-label="対戦方法">
        {modes.map(m=><button key={m} data-mode={m} onClick={()=>setMode(m)} aria-pressed={mode===m}>
          {m==='cpu'?<Bot/>:m==='online'?<Globe size={18}/>:<Smartphone size={18}/>}{labels[m]}
        </button>)}
      </div>
      <div className="result-games" role="group" aria-label="ゲームを絞り込む">
        {(['all',...games] as Scope[]).map(k=><button key={k} className={'result-game '+k}
          aria-label={name(k)} aria-pressed={kind===k} onClick={()=>setKind(k)}>
          {k==='all'?<span className="all-icon"><LayoutGrid size={27}/></span>:<Art kind={k}/>}
          <b>{k==='all'?'全体':titles[k]}</b>
          {kind===k&&<span className="result-tick"><Check size={13} strokeWidth={3}/></span>}
        </button>)}
      </div>
      {results.volatile&&<p role="alert" className="result-warning">端末に保存できません。画面を閉じると未保存の記録が消えます。</p>}
      {results.ready||rows.length?<>
        <Totals kind={kind} s={summary} shared={mode==='shared'}/>
        <Breakdown rows={rows} mode={mode}/>
        <p className="result-note">勝率は引き分けを除いて計算します。{mode==='shared'?'先手と後手は同じ対局の成績です。':''}</p>
        <Log key={kind+mode} rows={rows} cpu={mode==='cpu'}/>
      </>:<p role="status">成績を読み込んでいます…</p>}
      <p className="result-storage">このアプリまたはブラウザに保存した対局を表示しています。</p>
    </div>
  </Modal>
}

export function ResultLink({t}:{t:Table}){
  const {pos,live,local,results}=t
  if(!pos?.outcome)return null
  const mode=local?.cpu?'cpu':live?'online':'shared'
  const rows=results.rows.filter(r=>r.kind===pos.kind&&r.mode===mode&&(!local?.cpu||r.level===local.cpu.level))
  const s=summarize(rows)
  return <>
    <button className="result-link" onClick={()=>t.show('results')}>
      <ChartNoAxesColumn size={18}/>対戦成績
      {s.played>0&&<span>{mode==='shared'?'先手':local?.cpu?levelNames[local.cpu.level]+'・':''}勝率 {rateText(s)}</span>}
    </button>
    {results.volatile&&<p className="result-warning" role="alert">成績はこの画面でのみ確認できます。</p>}
  </>
}
