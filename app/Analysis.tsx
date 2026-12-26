import {useEffect,useMemo,useState} from 'react'
import {Check,ChevronDown,ChevronLeft,ChevronRight,GitBranch,RotateCw,ScanSearch,Undo2,CornerDownRight,Puzzle} from 'lucide-react'
import {play,sideName,type Side} from '../lib/game'
import {moveText} from '../lib/notation'
import {analysisPlaces} from '../lib/places'
import {usePlaces,MoveKey,PlaceHelp,PlaceText} from './Places'
import {flagged,gradeNames,type Entry} from '../lib/review/types'
import type {Result} from '../lib/results'
import {Board,type Comparison} from './ReviewBoard'
import {Practice} from './Practice'
import {useAnalysis} from './useAnalysis'
import type {ViewProps} from './Replay'

type Scope='all'|Side
const sideEntries=(list:Entry[],side:Scope)=>side==='all'?list:list.filter(e=>e.side===side)
const defaultSide=(r:Result,entries:Entry[]):Scope=>r.mode==='shared'||!entries.some(e=>e.side===r.side)?'all':r.side
export const hasMoves=(r:Result)=>r.ply>(r.line?.start?.ply??0)

export function AnalysisLink({r,open,drill}:{r:Result;open:()=>void;drill:()=>void}){
  const {entries,done,failed}=useAnalysis(r)
  const total=r.ply-(r.line?.start?.ply??0)
  const scope=entries?defaultSide(r,entries):'all'
  const count=entries&&sideEntries(entries,scope).filter(flagged).length
  const status=failed?'再試行':!entries?'分析中 '+done+' / '+total+'手':
    count?(scope==='all'?'見直したい手 ':'あなたの見直し ')+count+'手':'分析完了・'+total+'手'
  const canSolve=entries?.some(e=>flagged(e)&&(r.mode==='shared'||e.side===r.side))
  return <><button className="review-button" data-ready={entries?'yes':undefined} onClick={open}>
    <ScanSearch size={20}/>CPU分析<span>{status}</span><ChevronRight size={18}/>
  </button>
    {canSolve&&<button className="finish-drill" onClick={drill}><Puzzle size={18}/>次の一手を解く<ChevronRight size={17}/></button>}
  </>
}

export function Analysis(props:ViewProps){
  const {entries,done,failed,retry}=useAnalysis(props.r)
  if(failed)return <div className="review-loading" role="alert">
    <p>棋譜を分析できませんでした。対戦記録はそのまま残ります。</p>
    <button className="sub" onClick={retry}>もう一度分析する</button>
  </div>
  if(!entries)return <div className="review-loading" role="status">
    <ScanSearch size={36}/><b>この端末で棋譜を分析中</b>
    <progress value={done} max={props.frames.length-1}/><span>{done} / {props.frames.length-1}手</span>
  </div>
  if(!entries.length)return <p>分析できる着手がありません。</p>
  return <Report {...props} entries={entries}/>
}

function focus(entries:Entry[],side:Scope){
  const pool=sideEntries(entries,side)
  const critical=pool.filter(e=>e.grade==='blunder')
  return critical[critical.length-1]??pool.find(flagged)??pool[0]
}

function Report({r,frames,t,entries,index,setIndex,reverse,rotate}:ViewProps&{entries:Entry[]}){
  const original=entries[index-1]
  const [scope,setScope]=useState<Scope>(original?.side??defaultSide(r,entries))
  const [problems,filter]=useState(()=>flagged(original??focus(entries,scope)))
  const [view,show]=useState<Comparison>('actual')
  const [settings,configure]=useState(false)
  const flip=r.kind==='chess'||r.kind==='shogi'
  const all=sideEntries(entries,scope),issues=all.filter(flagged)
  const pool=problems&&issues.length?issues:all
  const item=pool.find(e=>e.index===index)??focus(entries,scope)
  const i=pool.indexOf(item)
  const before=frames[item.index-1]
  const guide=usePlaces(useMemo(()=>analysisPlaces(before,item),[before,item]))
  function compare(next:Comparison){guide.clear();show(next)}
  // Replay and review share the selected move. All variations are
  // read-only and start from the original, unmodified position.
  const actual=useMemo(()=>play(before,item.move),[before,item])
  const pos=useMemo(()=>view==='before'?before:view==='better'&&item.better?play(before,item.better):
    view==='reply'&&item.reply?play(actual,item.reply):actual,[before,actual,view,item])
  useEffect(()=>{setIndex(item.index)},[item.index,setIndex])

  function select(entry:Entry){
    setIndex(entry.index)
    compare('actual')
  }
  function change(side:Scope){
    const target=focus(entries,side)
    setScope(side)
    filter(flagged(target))
    select(target)
  }
  function step(by:number){
    if(pool[i+by])select(pool[i+by])
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(settings||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLSelectElement)return
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault()
        step(e.key==='ArrowLeft'?-1:1)
      }
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })
  const seat=(s:Side)=>{
    const name=sideName(r.kind,s)
    if(r.mode==='shared')return name
    return (s===r.side?'あなた':r.mode==='online'?'相手':'CPU')+'・'+name
  }
  const action=moveText(before,item.move)
  const better=item.better&&moveText(before,item.better)
  const answer=item.reply&&moveText(actual,item.reply)
  const grade=gradeNames[item.grade],player=sideName(r.kind,item.side)
  const label=view==='before'?'着手前':view==='better'?'改善案 '+better:view==='reply'?'相手の応手例 '+answer:'実戦 '+action
  return <div className={'replay-view review-view '+r.kind}>
    <div className={'replay-board review-board '+view} role="group" aria-label={label}>
      <Board pos={pos} reverse={reverse} guide={guide} marks={{...item,view}}/>
    </div>
    <section className="review-player" aria-label="棋譜の分析結果">
      <div className="review-options">
        <label className="review-seat">
          <select aria-label="分析する手番" value={scope} onChange={e=>change(e.target.value==='all'?'all':Number(e.target.value) as Side)}>
            {([0,1] as const).map(s=><option key={s} disabled={!entries.some(e=>e.side===s)} value={s}>{seat(s)}</option>)}
            <option value="all">両方の手</option>
          </select>
          <ChevronDown size={16}/>
        </label>
        <div className="review-filter" role="group" aria-label="手の絞り込み">
          <button aria-pressed={problems} disabled={!issues.length} onClick={()=>{filter(true);select(flagged(item)?item:focus(entries,scope))}}>見直し {issues.length}</button>
          <button aria-pressed={!problems} onClick={()=>filter(false)}>全手 {all.length}</button>
        </div>
        {flip&&<button className="icon" aria-label="盤を反転" aria-pressed={reverse} onClick={()=>rotate(!reverse)}><RotateCw size={18}/></button>}
      </div>
      {!issues.length&&<p className="review-clear"><Check size={16}/>大きなミスは見つかりませんでした。</p>}
      <div className="review-nav">
        <button aria-label="前の分析" onClick={()=>step(-1)} disabled={!i}><ChevronLeft/></button>
        <label className="review-move">
          <strong>{item.ply}手目・{player}</strong><span className={'grade '+item.grade}>{grade}</span>
          <span className="review-index" title="手数を押して一覧から選択">{i+1}/{pool.length}</span><ChevronDown size={17}/>
          <select aria-label="分析する手" value={item.index} onChange={e=>select(entries[Number(e.target.value)-1])}>
            {pool.map(e=><option key={e.index} value={e.index}>{e.ply}手目 {sideName(r.kind,e.side)}・{gradeNames[e.grade]}　{e.title}</option>)}
          </select>
        </label>
        <button aria-label="次の分析" onClick={()=>step(1)} disabled={i===pool.length-1}><ChevronRight/></button>
      </div>
      <div className="review-text" aria-live="polite">
        <div className="review-heading">
          <h3><PlaceText pos={before} guide={guide} text={item.title}/></h3>
          {issues.length>1&&<small>悪手 {issues.filter(e=>e.grade==='blunder').length}・疑問手 {issues.filter(e=>e.grade==='mistake').length}</small>}
        </div>
        <div className="review-card actual" data-active={view==='actual'}>
          <strong title={action}>
            <button className="review-select" aria-pressed={view==='actual'} aria-label={'実戦 '+action} onClick={()=>compare('actual')}>実戦</button>
            <MoveKey pos={before} move={item.move} guide={guide}/>{view==='actual'&&<Check size={17}/>}
          </strong>
          <p><PlaceText pos={before} guide={guide} text={item.reason}/></p>
        </div>
        {item.better?<div className="review-card better" data-active={view==='better'}>
          <strong title={better}>
            <button className="review-select" aria-pressed={view==='better'} aria-label={(flagged(item)?'改善案 ':'別案 ')+better} onClick={()=>compare('better')}>
              {flagged(item)?'改善案':'別案'}
            </button>
            <MoveKey pos={before} move={item.better} guide={guide}/>{view==='better'&&<Check size={17}/>}
          </strong>
          <p><PlaceText pos={before} guide={guide} text={item.tip}/></p>
        </div>:<p className="review-tip"><PlaceText pos={before} guide={guide} text={item.tip}/></p>}
        <PlaceHelp guide={guide}/>
      </div>
      <div className="review-actions">
        <div className="review-compare" role="group" aria-label="盤面の比較">
          <button aria-pressed={view==='before'} onClick={()=>compare('before')}><Undo2 size={16}/>着手前</button>
          {item.reply&&<button aria-pressed={view==='reply'} aria-label={'応手例 '+answer} onClick={()=>compare('reply')}><CornerDownRight size={16}/>応手例<span><MoveKey pos={actual} move={item.reply} guide={guide} passive/></span></button>}
          {!answer&&better&&<small>実戦と{flagged(item)?'改善案':'別案'}を押して比較</small>}
        </div>
        <button className="primary review-practice" onClick={()=>configure(true)}><GitBranch size={19}/><span>{item.ply}手目の</span>直前から練習</button>
      </div>
      <p className="review-note">短い先読みによる評価です。目安としてお使いください。</p>
    </section>
    {settings&&<Practice t={t} pos={before} human={item.side} level={r.level} close={()=>configure(false)}/>}
  </div>
}
