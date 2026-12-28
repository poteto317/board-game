import {useMemo,useState} from 'react'
import {createPortal} from 'react-dom'
import {ArrowRight,Check,ChevronRight,History,Play,Puzzle,RotateCcw,Smartphone} from 'lucide-react'
import {games,titles,sideName,type Kind,type Side} from '../lib/game'
import type {Result} from '../lib/results'
import {eligible,type Question} from '../lib/drill/questions'
import {example} from '../lib/drill/examples'
import {Modal} from './Modal'
import {StudyGames} from './StudyGames'
import {PokerPack} from './poker/Pack'
import {WeaknessLink} from './Weakness'
import {progress,useDrills} from './useDrills'
import {Round,sourceLabel} from './DrillPlay'
import type {useTable} from './useTable'

type Props={t:ReturnType<typeof useTable>;close:()=>void}
type Direct=Props&{record:Result}

export function Drills({t,record,close}:Props&{record?:Result}){
  return createPortal(record?<FromGame t={t} record={record} close={close}/>:
    <Modal className="replay-dialog drill-dialog shelf" icon={<Puzzle size={23}/>} title="次の一手" close={close}>
      <Library t={t}/>
    </Modal>,document.body)
}

function Library({t}:{t:Props['t']}){
  // Keep a stable set of records while solving, even on a storage event.
  const [records]=useState(()=>t.results.rows.filter(eligible))
  // Re-read progress when a focused round updates an exercise in this pack.
  const [,refresh]=useState(0)
  const [kind,choose]=useState<Kind|'poker'>(()=>records.find(r=>r.mode!=='shared')?.kind??records[0]?.kind??games[0])
  return <div className={'drill-library '+kind}>
    {kind==='poker'?<p>自分の悪手候補の直前から、次の一手を考えよう。</p>:
      <div className="drill-intro"><p>自分の「悪手」「疑問手」の直前から、次の一手を考えよう。</p><WeaknessLink t={t} kind={kind} onClose={()=>refresh(n=>n+1)}/></div>}
    <StudyGames poker={()=>choose('poker')} mahjong={()=>t.show('mj-drill')} kind={kind} choose={choose}/>
    {kind==='poker'?<PokerPack/>:<Pack key={kind} kind={kind} records={records} t={t}/>}
  </div>
}

function Pack({kind,records,t}:{kind:Kind;records:Result[];t:Props['t']}){
  const [shared,openShared]=useState<Result>()
  const [session,begin]=useState<Question[]>()
  const mine=useMemo(()=>records.filter(r=>r.kind===kind&&r.mode!=='shared'),[records,kind])
  const pairs=useMemo(()=>records.filter(r=>r.kind===kind&&r.mode==='shared'),[records,kind])
  const {items,checked,busy,failed,steps}=useDrills(mine)
  const unplayed=items.filter(q=>progress(q)!=='solved')
  const review=unplayed.filter(q=>progress(q)==='review')
  const total=items.length,done=total-unplayed.length
  const start=unplayed.length?unplayed:items
  return <>
    <section className="drill-pack" aria-label={titles[kind]+'の練習問題'}>
      <header><h3><History size={18}/>{titles[kind]}の対局から</h3>
        {total>0&&<strong><Check size={16}/>正解 {done} / {total} 問</strong>}</header>
      {total>0&&<>
        <div className="drill-meter" aria-hidden="true"><i style={{width:done/total*100+'%'}}/></div>
        <button className="primary drill-start" onClick={()=>begin(start)}>
          <Play size={17} fill="currentColor"/>{!unplayed.length?'もう一度解く':done?'未正解を解く':'問題を解く'}（{start.length}問）
        </button>
        {(done>0&&unplayed.length>0||review.length>0)&&<div className="drill-more">
          {review.length>0&&<button className="sub drill-redo" onClick={()=>begin(review)}><RotateCcw size={16}/>要復習 {review.length}問</button>}
          {done>0&&unplayed.length>0&&<button className="sub drill-all" onClick={()=>begin(items)}>全問を解く</button>}
        </div>}
      </>}
      {busy?<p className="drill-scanning" role="status">棋譜を確認中　{checked+1} / {mine.length}局{steps?'・'+steps+'手':''}</p>:
        !total&&<div className="drill-none" role="status"><b>{mine.length>failed?'見直す手はありません':'まだ問題がありません'}</b>
          <p>{mine.length>failed?'分析した自分の手に、悪手・疑問手はありませんでした。':
            'ログインして対局すると、保存した棋譜から出題します。ゲストでも例題を解けます。'}</p></div>}
      {failed>0&&<p className="result-warning">読み込めなかった{failed}局を除きました。</p>}
      {total>0&&<p className="drill-caption">CPU対戦・オンライン・棋譜からの練習が対象です。</p>}
    </section>
    {pairs.length>0&&<details className="drill-pairs">
      <summary><Smartphone size={19}/>1台で対戦した棋譜から<span>{pairs.length}局</span><ChevronRight size={17}/></summary>
      <p>対局を選び、自分が指した手番を指定します。</p>
      {pairs.map(r=><button key={r.id} onClick={()=>openShared(r)}>
        {sourceLabel(r)}・{r.ply}手<ChevronRight size={16}/>
      </button>)}
    </details>}
    <button className="drill-sample" onClick={()=>begin([example(kind)])}>
      <Puzzle size={22}/><span>{titles[kind]}の例題で試す<small>履歴や正解数には含まれません</small></span><ArrowRight size={19}/>
    </button>
    <p className="drill-caption">問題を解いても、元の棋譜や勝率は変わりません。<br/>対戦履歴の「次の一手」からは、1局ずつ選べます。</p>
    {session&&createPortal(<Round t={t} questions={session} close={()=>begin(undefined)}/>,document.body)}
    {shared&&createPortal(<FromGame t={t} record={shared} close={()=>openShared(undefined)}/>,document.body)}
  </>
}

function FromGame({record,t,close}:Direct){
  const [seat,choose]=useState<Side|undefined>(record.mode==='shared'?undefined:record.side)
  if(seat!==undefined)return <FromSeat record={record} seat={seat} t={t}
    close={record.mode==='shared'?()=>choose(undefined):close}/>
  return <Modal title="次の一手" className="drill-source" close={close}>
    <div className={'drill-choice '+record.kind}>
      <p>{titles[record.kind]}・{sourceLabel(record)}・{record.ply}手</p>
      <h3>自分の手番を選んでください</h3>
      <div>{([0,1] as const).map(s=><button className="sub" key={s} onClick={()=>choose(s)}>
        {record.kind==='shogi'?'':s?'後手・':'先手・'}{sideName(record.kind,s)}
      </button>)}</div>
    </div>
  </Modal>
}

function FromSeat({record,seat,t,close}:Direct&{seat:Side}){
  const records=useMemo(()=>[record],[record])
  const {items,busy,failed,steps}=useDrills(records,seat)
  if(items.length)return <Round t={t} questions={items} close={close}/>
  return <Modal title="次の一手" className="drill-source" close={close}>
    <div className={'drill-choice '+record.kind}>
      <p>{titles[record.kind]}・{sourceLabel(record)}・{sideName(record.kind,seat)}の手</p>
      <h3 role="status">{busy?'棋譜を確認中… '+steps+'手':failed?'棋譜を読み込めませんでした':'この手番に悪手・疑問手はありません'}</h3>
      <button className="sub" onClick={close}>戻る</button>
    </div>
  </Modal>
}
