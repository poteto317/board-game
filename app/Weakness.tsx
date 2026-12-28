import {useMemo,useState} from 'react'
import {createPortal} from 'react-dom'
import {CalendarCheck,ChartSpline,ChevronDown,Info,Puzzle,Smartphone,Target} from 'lucide-react'
import {games,titles,sideName,type Kind,type Side} from '../lib/game'
import type {Result} from '../lib/results'
import {eligible,type Question} from '../lib/drill/questions'
import {example} from '../lib/drill/examples'
import {savedSeat,setSeat} from '../lib/training/storage'
import {lastDailyGame} from '../lib/training/dailyStore'
import {DailyMenu} from './DailyMenu'
import {useToday} from './useDaily'
import {Modal} from './Modal'
import {Round,timeLabel} from './DrillPlay'
import {FocusReport} from './FocusReport'
import {TrendReport} from './TrendReport'
import type {Scope} from '../lib/training/trends'
import {PokerPack} from './poker/Pack'
import {StudyGames} from './StudyGames'
import {useDrills,type ChosenSeats} from './useDrills'
import type {useTable} from './useTable'

type Table=ReturnType<typeof useTable>
type StudyKind=Kind|'poker'
type Props={t:Table;kind?:StudyKind}
export function WeaknessLink({t,kind,onClose,className='weakness-link'}:Props&{onClose?:()=>void;className?:string}){
  const [active,show]=useState(false)
  return <>
    <button className={className} onClick={()=>show(true)}><Target size={17}/>弱点分析</button>
    {active&&<Weakness t={t} kind={kind} close={()=>{show(false);onClose?.()}}/>}
  </>
}

type Section=Scope|'daily'
type Mode={scope?:Section;view:(topic?:Section)=>void}
export function Weakness({t,kind,close,daily=false}:Props&{close:()=>void;daily?:boolean}){
  const [scope,view]=useState<Section|undefined>(daily?'daily':undefined)
  const menu=scope==='daily'
  return createPortal(<Modal className="replay-dialog drill-dialog shelf weakness-dialog"
    title={menu?'今日の練習':'弱点分析'} icon={menu?<CalendarCheck size={24}/>:<Target size={24}/>} close={close}>
    <Library t={t} kind={kind} scope={scope} view={view}/>
  </Modal>,document.body)
}

function Library({t,kind:initial,scope,view}:Props&Mode){
  const date=useToday()
  const daily=scope==='daily'
  const graph=!!scope&&!daily
  const [records]=useState(()=>t.results.rows.filter(eligible))
  const [kind,choose]=useState<StudyKind>(()=>initial??(daily?lastDailyGame():undefined)??records.find(r=>r.mode!=='shared')?.kind??records[0]?.kind??games[0])
  function game(next:Kind){
    if(next!==kind&&graph)view('all')
    choose(next)
  }
  const current=useMemo(()=>records.filter(r=>r.kind===kind),[records,kind])
  return <div className={'drill-library training '+kind}>
    <StudyGames mahjong={()=>t.show(daily?'mj-daily':'mj-study')} kind={kind} choose={game}
      date={daily?date:undefined} poker={scope?undefined:()=>choose('poker')}/>
    {kind==='poker'?<PokerPack focus/>:<>
    <div className="trend-tabs" role="group" aria-label="分析の表示">
      <button aria-pressed={!scope} onClick={()=>view(undefined)}><Target size={18}/>弱点と練習</button>
      <button className="trend-open" aria-pressed={graph} onClick={()=>view(graph?scope:'all')}><ChartSpline size={18}/>改善グラフ</button>
      <button className="daily-tab" aria-pressed={daily} onClick={()=>view('daily')}><CalendarCheck size={18}/>今日の練習</button>
    </div>
    <Game key={kind} kind={kind} records={current} t={t} scope={scope} view={view}/>
    <details className="training-about">
      <summary><Info size={16}/>分析と出題順の決め方<ChevronDown size={15}/></summary>
      <p>保存したCPU対戦、オンライン対戦、棋譜から始めた練習が対象です。1台での対戦は、自分の手番を指定した対局だけを含めます。</p>
      <p>CPUが「悪手」「疑問手」と判定した自分の手を分類します。複数の対局で繰り返したミス、悪手、練習でつまずいた問題を重視します。1局しかないテーマは傾向を見る参考です。</p>
      <p>自力正解率は、ヒントを使わずに最初の一手で正解した回数を、練習回数で割ったものです。解答を先に見た回も含みます。その場の解き直し、手を選ばずにスキップした問題、例題は回数に含めません。</p>
      <p>最後に間違えた問題、ヒントや解答を使った問題は要復習です。次回、自力で正解すると優先度が下がります。「次の一手」の正解数は過去に一度でも解けた問題の数です。以前の版の「正解済み」「要復習」は出題順に使い、自力正解率には含めません。</p>
      <p>今日の練習はゲームごとに作り、端末の日付が変わると更新します。目標は正解まで解いた問題数です。ヒントや解き直しでも正解すれば達成に近づきます。同じ問題は1日1問分です。</p>
      <p>分析はCPUの短い先読みによる目安です。問題を解いても対戦成績は変わりません。</p>
    </details>
    </>}
  </div>
}

function Game({kind,records,t,scope,view}:Mode&{kind:Kind;records:Result[];t:Table}){
  const shared=useMemo(()=>records.filter(r=>r.mode==='shared'),[records])
  const [seats,choose]=useState<ChosenSeats>(()=>{
    const known=new Map<string,Side>()
    for(const r of shared){
      const side=savedSeat(r.id)
      if(side!==undefined)known.set(r.id,side)
    }
    return known
  })
  const [volatile,warn]=useState(false)
  const [recent,limit]=useState(false)
  const [revision,bump]=useState(0)
  const mine=useMemo(()=>records.filter(r=>r.mode!=='shared'||seats.has(r.id)),[records,seats])
  const limited=!scope&&recent&&mine.length>10
  const subset=useMemo(()=>limited?mine.slice(0,10):mine,[mine,limited])
  function change(id:string,value:string){
    const next=new Map(seats)
    const side=value==='0'?0:value==='1'?1:undefined
    if(side===undefined)next.delete(id)
    else next.set(id,side)
    if(!setSeat(id,side))warn(true)
    if(scope&&scope!=='daily')view('all')
    choose(next);bump(n=>n+1)
  }
  return <>
    {!scope&&mine.length>10&&<div className="training-period" role="group" aria-label="分析する対局">
      <button aria-pressed={!recent} onClick={()=>limit(false)}>全対局</button>
      <button aria-pressed={recent} onClick={()=>limit(true)}>直近10局</button>
    </div>}
    <Scan key={revision+'-'+limited} scope={scope} view={view} chooseSeat={shared.length>0&&!mine.length} kind={kind} t={t} records={subset} seats={seats}/>
    {!!shared.length&&<details className="training-seats">
      <summary><Smartphone size={18}/>1台での対戦を含める<span>{seats.size} / {shared.length}局</span><ChevronDown size={16}/></summary>
      <p>自分の手番を選ぶと、次回からも分析に含めます。</p>
      {shared.map(r=><label key={r.id}>
        <span>{timeLabel(r)}・{r.ply}手{r.size?'・'+r.size+'路':''}</span>
        <select value={seats.get(r.id)??''} onChange={e=>change(r.id,e.target.value)}>
          <option value="">含めない</option>
          <option value="0">{sideName(kind,0)}</option>
          <option value="1">{sideName(kind,1)}</option>
        </select>
      </label>)}
      {volatile&&<p role="alert">手番の選択はこの画面を開いている間だけ有効です。</p>}
    </details>}
  </>
}

function Scan({records,seats,t,kind,chooseSeat,scope,view}:Mode&{records:Result[];seats:ChosenSeats;t:Table;kind:Kind;chooseSeat:boolean}){
  const {items,matches,busy,checked,steps,failed}=useDrills(records,undefined,seats)
  const [run,begin]=useState<Question[]>()
  const [round,setRound]=useState(0)
  const gamesRead=checked-failed
  function finish(){
    begin(undefined);setRound(n=>n+1)
  }
  return <>
    {busy&&<div className="scan-status" role="status">
      <span className="drill-scanning">棋譜を分析中　{checked+1} / {records.length}局{steps?'・'+steps+'手':''}</span>
      <progress value={checked} max={records.length}/>
    </div>}
    {failed>0&&<p className="result-warning">読み込めなかった{failed}局を除きました。</p>}
    {scope==='daily'?(!busy&&<DailyMenu items={items} matches={matches} t={t} kind={kind} chooseSeat={chooseSeat}/>):scope?<TrendReport items={items} matches={matches} scope={scope} view={view} revision={round}
      begin={begin} busy={busy} chooseSeat={chooseSeat}/>:items.length?
      <FocusReport key={round} items={items} gamesRead={gamesRead} matches={busy?undefined:matches} begin={begin} view={view}/>:!busy&&
      <section className="training-empty">
        <Target size={32}/>
        <h3>{gamesRead?'見直す手はありません':chooseSeat?'自分の手番を選んでください':'まだ分析できる棋譜がありません'}</h3>
        <p>{gamesRead?titles[kind]+'の'+gamesRead+'局で、自分の手に悪手・疑問手は見つかりませんでした。':
          chooseSeat?'下の「1台での対戦を含める」から、対局ごとに自分の手番を指定できます。':
          'ログインして対局すると、記録した棋譜から見直したい局面を自動で分類します。'}</p>
        <button className="sub training-sample" onClick={()=>begin([example(kind)])}>
          <Puzzle size={18}/>{titles[kind]}の例題で試す</button>
        <small>例題は分析と正解数に含まれません</small>
      </section>}
    {run&&createPortal(<Round t={t} questions={run} focused={!run[0].sample} close={finish}/>,document.body)}
  </>
}
