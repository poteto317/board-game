import {useMemo,useState,type ReactNode} from 'react'
import {ChartNoAxesColumn,Check,ChevronDown,Globe,History,LayoutGrid,Smartphone,GitBranch,CirclePlay,ScanSearch,Trophy,Puzzle,Target} from 'lucide-react'
import {titles,sideName,type Kind} from '../lib/game'
import {roomTitles,roomKinds,type RoomKind} from '../lib/roomKinds'
import {levels,levelNames} from '../lib/cpu/level'
import {strengthKey,strengthName} from '../lib/cpu/opponent'
import {ladderOf} from '../lib/cpu/ladder'
import {localResult,onlineResult,byLevel,modes,rateText,resultType,summarize,type Mode,type Result,type Summary} from '../lib/results'
import {tagText} from '../lib/player/identity'
import {usePlayer} from './usePlayer'
import {Modal} from './Modal'
import {Drills} from './Drills'
import {WeaknessLink} from './Weakness'
import {eligible} from '../lib/drill/questions'
import {Replay} from './Replay'
import {AnalysisLink,hasMoves} from './Analysis'
import {hasLine} from '../lib/replay'
import {Art} from './Pieces'
import {Bot} from './Solo'
import type {useTable} from './useTable'

import {readResults as readCards,type DaifugoResult} from '../lib/daifugo/records'
import {readResults as readPoker,summary as pokerSummary,type PokerResult} from '../lib/poker/records'
import {isUnoGameKind,readUno,unoScopeKind,unoSummary,type UnoResult} from '../lib/uno/clientBridge'
import {renderUnoPast,unoRecordNote,unoResultLabel,unoResultsGridClass} from './uno/uiBridge'
import {readMemory,memorySummary,type MemoryResult} from '../lib/memory/records'
import {readBowling,bowlingSummary,type BowlingResult} from '../lib/bowling/records'
import {readBilliards,billiardsSummary,type BilliardsResult} from '../lib/billiards/records'
import {readSpeed,speedSummary,type SpeedResult} from '../lib/speed/records'
import {TagPast} from './tag/History'
import {readTag,tagSummary,type TagResult} from '../lib/tag/records'
import {readHockey,hockeySummary,type HockeyResult} from '../lib/hockey/records'
import {HockeyPast} from './hockey/History'
import {PokerPast} from './poker/History'
import {CardPast,cardSummary} from './daifugo/History'
import {useMahjongRecords} from './mahjong/useMahjongRecords'
import {chooseSeat,inGroup,summarize as mahjongSummary} from '../lib/mahjong/storage'
import {seats as players,wind} from '../lib/mahjong/model'
import type {MahjongRecord} from '../lib/mahjong/session'
import {MahjongPast} from './mahjong/History'

type Table=ReturnType<typeof useTable>
type Scope=RoomKind|'all'
const vsOnly=(kind:Scope)=>isUnoGameKind(kind)||['bowling','billiards','memory','speed','tag','hockey','daifugo','poker'].includes(kind)
const labels={practice:'練習',cpu:'CPU対戦',online:'オンライン',shared:'1台で対戦'}
const name=(kind:Scope)=>kind==='all'?'全ゲーム':(roomTitles[kind]??'')
const seats=['先手','後手'] as const
const number=(n:number)=>n.toLocaleString('ja-JP')

function merge(...parts:Summary[]):Summary{
  const sum=(key:'wins'|'losses'|'draws'|'played')=>parts.reduce((n,s)=>n+s[key],0)
  const wins=sum('wins'),losses=sum('losses')
  return {wins,losses,draws:sum('draws'),played:sum('played'),rate:wins+losses?wins/(wins+losses):null}
}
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
      <div className="result-scope"><strong>{name(kind)}</strong><span>{number(s.played)}{kind==='bowling'||kind==='billiards'||kind==='memory'||kind==='speed'||kind==='tag'||kind==='hockey'?'試合':kind==='mahjong'?'対局':'局'}</span></div>
      <div className="counters">
        <div className="win"><b>{number(s.wins)}</b><small>{shared?'先手勝ち':'勝ち'}</small></div>
        <div className="loss"><b>{number(s.losses)}</b><small>{shared?'後手勝ち':'負け'}</small></div>
        <div className="draw"><b>{number(s.draws)}</b><small>引き分け</small></div>
      </div>
    </div>
  </section>
}
function StatRow({icon,label,s,id}:{icon?:ReactNode;label:string;s:Summary;id:string}){
  return <tr data-row={id} data-level={levels.some(l=>l===id)?id:undefined} className={s.played?'':'unplayed'}>
    <th scope="row"><div>{icon}{label}</div></th>
    <td className="win">{number(s.wins)}</td><td className="loss">{number(s.losses)}</td><td>{number(s.draws)}</td>
    <td className="result-rate">
      <div><span aria-hidden="true"><i style={{width:(s.rate??0)*100+'%'}}/></span><b>{rateText(s)}</b></div>
    </td>
  </tr>
}
type Listing={uno:UnoResult[];bowling:BowlingResult[];billiards:BilliardsResult[];memory:MemoryResult[];speed:SpeedResult[];rows:Result[];extra:MahjongRecord[];cards:DaifugoResult[];poker:PokerResult[];hockey:HockeyResult[];tag:TagResult[]}
function levelOptions(kind:Scope,rows:Result[]){
  const classic=levels.map(level=>({id:String(level),label:levelNames[level],level}))
  const list=(game:Kind)=>ladderOf(game)!
    .history(new Set(rows.filter(r=>r.kind===game).map(strengthKey)))
    .map(cpu=>({id:strengthKey(cpu)!,label:strengthName(game,cpu),level:cpu.level}))
  if(ladderOf(kind))return list(kind as Kind)
  if(kind!=='all')return classic
  // The original three rows add up every game. Numbered levels follow them.
  const numbered=(game:Kind)=>list(game).filter(({id,level})=>id!==level)
  // Reversi had numbered levels first and keeps its shorter labels.
  const named=(game:Kind)=>numbered(game).map(row=>({...row,label:titles[game]+' '+row.label}))
  return [...classic,...numbered('reversi'),...named('chess'),...named('gomoku'),...named('go')]
}

function Breakdown({uno,bowling,billiards,memory,speed,rows,extra,cards,poker,hockey,tag,mode,kind}:Listing&{mode:Mode;kind:Scope}){
  const cpu=mode==='cpu'||mode==='practice'
  if(cpu&&ladderOf(kind)&&!rows.length)return null
  if((kind==='bowling'||kind==='billiards'||kind==='memory'||kind==='speed'||kind==='hockey')&&!cpu)return null
  return <table className={'result-table '+mode}>
    <caption>{cpu?'CPUの強さ別':isUnoGameKind(kind)||kind==='tag'||kind==='daifugo'||kind==='poker'?'卓の人数別':kind==='mahjong'?'最初の席別':mode==='online'?'あなたの手番別':'手番別の成績'}</caption>
    <thead><tr><th scope="col">{cpu?'強さ':isUnoGameKind(kind)||kind==='tag'||kind==='daifugo'||kind==='poker'?'人数':kind==='mahjong'?'席':'手番'}</th>
      {['勝ち','負け','引分','勝率'].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
    <tbody>
      {cpu?levelOptions(kind,rows).map(({id,label,level:l})=><StatRow id={id} key={id} label={label} icon={<Bot level={l}/>} s={id!==l?byLevel(rows,id,mode):merge(
        byLevel(rows,l,mode),mahjongSummary(extra,mode,l),cardSummary(cards,l),pokerSummary(poker,l),hockeySummary(hockey,l),tagSummary(tag,l),speedSummary(speed,l),memorySummary(memory,l),billiardsSummary(billiards,l),bowlingSummary(bowling,l),unoSummary(uno,l)
      )}/>):
        isUnoGameKind(kind)?[2,3,4].map(n=><StatRow key={n} id={'un-'+n} label={n+'人'} s={unoSummary(uno.filter(r=>r.count===n))}/>):
        kind==='tag'?[2,3,4].map(n=><StatRow key={n} id={'tg-'+n} label={n+'人'} s={tagSummary(tag.filter(r=>r.players===n))}/>):
        kind==='poker'?[2,3,4,5,6].map(n=><StatRow key={n} id={'pk-'+n} label={n+'人'} s={pokerSummary(poker.filter(r=>r.count===n))}/>):
        kind==='daifugo'?[3,4,5,6].map(n=><StatRow key={n} id={'df-'+n} label={n+'人'} s={cardSummary(cards.filter(r=>r.count===n))}/>):
        kind==='mahjong'?players.map(seat=>{
          const matches=extra.filter(r=>mode==='shared'?r.people>seat:r.seat===seat)
          return <StatRow id={'mj-'+seat} key={seat} label={wind(seat,0)+'家'} s={mahjongSummary(matches,mode,undefined,seat)}/>
        }):([0,1] as const).map(side=>{
          // Both seats share one history on the same device.
          const seat=mode==='shared'?summarize(rows,side):summarize(rows.filter(r=>r.side===side))
          return <StatRow id={String(side)} key={side} label={seats[side]} s={seat}/>
        })}
      {!cpu&&kind==='all'&&uno.length>0&&<StatRow id={unoScopeKind??''} label={unoResultLabel} s={unoSummary(uno)}/>}
      {!cpu&&kind==='all'&&bowling.length>0&&<StatRow id="bowling" label="ボウリング" s={bowlingSummary(bowling)}/>}
      {!cpu&&kind==='all'&&billiards.length>0&&<StatRow id="billiards" label="ビリヤード" s={billiardsSummary(billiards)}/>}
      {!cpu&&kind==='all'&&memory.length>0&&<StatRow id="memory" label="神経衰弱" s={memorySummary(memory)}/>}
      {!cpu&&kind==='all'&&speed.length>0&&<StatRow id="speed" label="スピード" s={speedSummary(speed)}/>}
      {!cpu&&kind==='all'&&tag.length>0&&<StatRow id="tag" label="鬼ごっこ" s={tagSummary(tag)}/>}
      {!cpu&&kind==='all'&&hockey.length>0&&<StatRow id="hockey" label="エアホッケー" s={hockeySummary(hockey)}/>}
      {!cpu&&kind==='all'&&poker.length>0&&<StatRow id="poker" label="ポーカー" s={pokerSummary(poker)}/>}
      {!cpu&&kind==='all'&&cards.length>0&&<StatRow id="daifugo" label="大富豪" s={cardSummary(cards)}/>}
      {!cpu&&kind==='all'&&extra.length>0&&<StatRow id="mahjong" label="麻雀" s={mahjongSummary(extra,mode)}/>}
    </tbody>
  </table>
}

function PastGame({r,open,solve}:{r:Result;solve:(r:Result)=>void;open:(r:Result,analyze?:boolean)=>void}){
  const value=resultType(r)
  const shared=r.mode==='shared'
  const result=value==='draw'?'引き分け':shared?seats[r.winner!]+'勝ち':value==='win'?'勝ち':'負け'
  const dt=new Date(r.at)
  const two=(n:number)=>String(n).padStart(2,'0')
  const date=dt.getFullYear()+'/'+two(dt.getMonth()+1)+'/'+two(dt.getDate())
  const seat=r.kind==='shogi'?seats[r.side]:seats[r.side]+'・'+sideName(r.kind,r.side)
  return <li className={'past-game '+r.kind+(hasLine(r)?' playable':'')}>
    <span className={'past-mark '+value}>{result}</span>
    <div className="past-info">
      <div><b>{titles[r.kind]}{r.size?' '+r.size+'路':''}</b>
        {r.level&&<span className={'past-level '+r.level}>{strengthName(r.kind,r)}</span>}
      </div>
      {r.opponent&&<small className="past-opponent">対戦相手　{r.opponent.name} {tagText(r.opponent.tag)}</small>}
      <small>{shared?'':seat+' ｜ '}{r.line?.start?.ply?r.line.start.ply+'〜':''}{r.ply}手・{r.reason}</small>
    </div>
    <div className="past-extra">
      <time dateTime={dt.toISOString()}>{date} {two(dt.getHours())+':'+two(dt.getMinutes())}</time>
      {hasLine(r)?<div className="past-tools"><button className="play-record" aria-label={titles[r.kind]+' '+r.ply+'手の棋譜を再生'} onClick={()=>open(r)}>
        <CirclePlay size={17}/>棋譜再生
      </button>
      {hasMoves(r)&&<button className="inspect-record" aria-label={titles[r.kind]+' '+r.ply+'手のCPU分析'} onClick={()=>open(r,true)}>
        <ScanSearch size={16}/>CPU分析
      </button>}
      {eligible(r)&&<button className="drill-record" aria-label={titles[r.kind]+' '+r.ply+'手の次の一手'} onClick={()=>solve(r)}>
        <Puzzle size={16}/>次の一手
      </button>}
      </div>:<small>棋譜なし</small>}
    </div>
  </li>
}
function PairGamePast({r}:{r:SpeedResult|MemoryResult|BilliardsResult|BowlingResult}){
  const kind='score' in r?'bowling':'potted' in r?'billiards':'pairs' in r?'memory':'speed'
  const time=new Date(r.at)
  return <li className={'past-game '+kind}>
    <span className={'past-mark '+r.result}>{r.result==='win'?'勝ち':r.result==='loss'?'負け':'引分'}</span>
    <div className="past-info">
      <div><b>{roomTitles[kind]??''}</b><span className={'past-level '+r.level}>{r.level==='online'?'オンライン':levelNames[r.level]}</span></div>
      {'score' in r?<small>自分 {r.score}点・相手 {r.rival}点{r.resigned?'（投了）':''}</small>:
        'potted' in r?<small>落とした球　自分 {r.potted}個・相手 {r.rival}個</small>:
        'pairs' in r?<small>{r.size}枚　自分 {r.pairs}組・相手 {r.rival}組{r.pairs+r.rival<r.size/2?'（投了）':''}</small>:
        <small>残り　自分 {r.left}枚・相手 {r.rival}枚{r.left>0&&r.rival>0?'（投了）':''}</small>}
    </div>
    <time dateTime={time.toISOString()}>{time.toLocaleDateString('ja-JP')}
      <span>{time.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})}</span>
    </time>
  </li>
}
function Log({kind,uno,bowling,billiards,memory,speed,rows,extra,cards,poker,hockey,tag,cpu,t,refresh}:Listing&{kind:Scope;cpu:boolean;t:Table;refresh:(ok:boolean)=>void}){
  const [drill,drillFor]=useState<Result>()
  const [record,show]=useState<{r:Result;analyze:boolean}|null>(null)
  const open=(r:Result,analyze=false)=>show({r,analyze})
  const [filter,setFilter]=useState('all')
  const [limit,setLimit]=useState(10)
  // Valid legacy records can carry extra fields. Their source determines
  // how they render, even when optional property names overlap.
  const all=[
    ...rows.map(record=>({source:'board' as const,record})),
    ...extra.map(record=>({source:'mahjong' as const,record})),
    ...uno.map(record=>({source:'uno' as const,record})),
    ...bowling.map(record=>({source:'bowling' as const,record})),
    ...billiards.map(record=>({source:'billiards' as const,record})),
    ...memory.map(record=>({source:'memory' as const,record})),
    ...speed.map(record=>({source:'speed' as const,record})),
    ...tag.map(record=>({source:'tag' as const,record})),
    ...hockey.map(record=>({source:'hockey' as const,record})),
    ...poker.map(record=>({source:'poker' as const,record})),
    ...cards.map(record=>({source:'daifugo' as const,record}))
  ].sort((a,b)=>b.record.at-a.record.at)
  const filtered=filter==='all'?all:all.filter(item=>(item.source==='board'?strengthKey(item.record):item.record.level)===filter)
  return <section className="result-log">
    <header>
      <h3><History size={19}/>対戦履歴</h3>
      {cpu&&<label className="filter-level">
        <select aria-label="履歴の強さ" value={filter} onChange={e=>{setLimit(10);setFilter(e.target.value)}}>
          <option value="all">すべての強さ</option>
          {levelOptions(kind,rows).map(({id,label})=><option value={id} key={id}>{label}</option>)}
        </select><ChevronDown size={16} aria-hidden="true"/>
      </label>}
    </header>
    {filtered.length?<ul>{filtered.slice(0,limit).map(({source,record:r})=>
      source==='uno'?renderUnoPast(r,'un-'+r.id):
      source==='bowling'||source==='billiards'||source==='memory'||source==='speed'?<PairGamePast key={source+'-'+r.id} r={r}/>:
      source==='tag'?<TagPast key={'tg-'+r.id} r={r}/>:
      source==='hockey'?<HockeyPast key={'hk-'+r.id} r={r}/>:source==='poker'?<PokerPast key={'pk-'+r.id} r={r}/>:source==='daifugo'?<CardPast key={'df-'+r.id} r={r}/>:source==='mahjong'?
      <MahjongPast key={'mj-'+r.id} t={t} r={r} choose={s=>refresh(chooseSeat(r,s))}/>:<PastGame key={r.id} r={r} open={open} solve={drillFor}/>)}</ul>:
      <div className="result-empty"><Trophy size={24}/>まだ記録がありません。<small>対局が終わると自動で記録されます。</small></div>}
    {filtered.length>limit&&<button className="link more-records" onClick={()=>setLimit(n=>n+10)}>もっと見る（残り{number(filtered.length-limit)}局）</button>}
    {drill&&<Drills t={t} record={drill} close={()=>drillFor(undefined)}/>}
    {record&&<Replay {...record} t={t} close={()=>show(null)}/>}
  </section>
}

export function ResultBook({t}:{t:Table}){
  const player=usePlayer()
  const {pos,live,local,results}=t
  const mj=t.mj.session?.mode
  const [mode,setMode]=useState<Mode>(t.uno||t.pk.live||t.df.live||t.mj.live?'online':mj==='coach'?'practice':mj?mj:live?'online':local?.practice?'practice':local&&!local.cpu?'shared':'cpu')
  const [kind,setKind]=useState<Scope>((t.uno&&unoScopeKind)||(t.pk.active?'poker':t.df.active?'daifugo':t.mj.active?'mahjong':pos?.kind??'all'))
  const history=useMahjongRecords()
  const mahjong=history??[]
  const needsHistory=kind==='all'||kind==='mahjong'
  const [failed,warn]=useState(false)
  const [,refreshSeats]=useState(0)
  function refresh(ok:boolean){refreshSeats(n=>n+1);warn(!ok)}
  const extra=needsHistory?mahjong.filter(r=>inGroup(r,mode)):[]
  const rows=useMemo(()=>results.rows.filter(r=>r.mode===mode&&(kind==='all'||r.kind===kind)),[mode,kind,results.rows])
  const cards=useMemo(()=>kind==='daifugo'||kind==='all'?readCards().filter(r=>r.mode===mode):[],[kind,mode,t.df.current,player?.sync])
  const poker=kind==='poker'||kind==='all'?readPoker().filter(r=>r.mode===mode):[]
  const uno=isUnoGameKind(kind)||kind==='all'?readUno(mode):[]
  const bowling=kind==='bowling'||kind==='all'?readBowling(mode):[]
  const billiards=kind==='billiards'||kind==='all'?readBilliards(mode):[]
  const memory=kind==='memory'||kind==='all'?readMemory(mode):[]
  const speed=kind==='speed'||kind==='all'?readSpeed(mode):[]
  const tag=kind==='tag'||kind==='all'?readTag(mode):[]
  const hockey=kind==='hockey'||kind==='all'?readHockey(mode):[]
  const summary=merge(summarize(rows),mahjongSummary(extra,mode),cardSummary(cards),pokerSummary(poker),hockeySummary(hockey),tagSummary(tag),speedSummary(speed),memorySummary(memory),billiardsSummary(billiards),bowlingSummary(bowling),unoSummary(uno))
  const showPractice=mode==='practice'||mahjong.some(r=>inGroup(r,'practice'))||results.rows.some(r=>r.mode==='practice')
  if(!player)return <Modal className="guest-results" title="対戦成績" icon={<Trophy size={23}/>} close={()=>t.show(null)}>
    <p><strong>ゲストの対戦記録は保存されません。</strong><br/>棋譜やCPU分析に対応したゲームでは終局画面で確認できます。</p>
    <p>{location.protocol==='file:'?'履歴を残すには、Web版で対局前にログインしてください。':'履歴を残すには、対局前にログインしてください。'}</p>
    {!t.active&&location.protocol!=='file:'&&<button className="primary" onClick={()=>t.show('account')}>ログイン</button>}
  </Modal>
  return <Modal title="対戦成績" icon={<Trophy aria-hidden="true" size={23}/>} className="result-book" action={isUnoGameKind(kind)||kind==='bowling'||kind==='billiards'||kind==='memory'||kind==='speed'||kind==='tag'||kind==='daifugo'||kind==='hockey'?null:kind==='mahjong'?
    <button className="weakness-link" onClick={()=>t.show('mj-study')}><Target size={17}/>弱点分析</button>:<WeaknessLink t={t} kind={kind==='all'?undefined:kind}/>} close={()=>t.show(null)}>
    <div className={'record-view '+kind+' '+unoResultsGridClass}>
      <div className={'result-modes'+(showPractice?' with-practice':'')} role="group" aria-label="対戦方法">
        {modes.filter(m=>vsOnly(kind)?m==='online'||m==='cpu':m!=='practice'||showPractice).map(m=><button key={m} data-mode={m} onClick={()=>setMode(m)} aria-pressed={mode===m}>
          {m==='practice'?<GitBranch size={18}/>:m==='cpu'?<Bot/>:m==='online'?<Globe size={18}/>:<Smartphone size={18}/>}{labels[m]}
        </button>)}
      </div>
      <div className="result-games" role="group" aria-label="ゲームを絞り込む">
        {(['all',...roomKinds] as Scope[]).map(k=><button key={k} className={'result-game '+k}
          aria-label={name(k)} aria-pressed={kind===k} onClick={()=>{if(vsOnly(k)&&mode!=='online')setMode('cpu');setKind(k)}}>
          {k==='all'?<span className="all-icon"><LayoutGrid size={27}/></span>:<Art kind={k}/>}
          <b>{k==='all'?'全体':k==='hockey'?<><span>エア</span>ホッケー</>:name(k)}</b>
          {kind===k&&<span className="result-tick"><Check size={13} strokeWidth={3}/></span>}
        </button>)}
      </div>
      {results.volatile&&<p role="alert" className="result-warning">記録を保存できません。画面を閉じると未保存の記録が消えます。</p>}
      {failed&&<p role="alert" className="result-warning">自分の席を保存できませんでした。</p>}
      {!needsHistory||history!==null?<>
        <Totals kind={kind} s={summary} shared={mode==='shared'&&kind!=='mahjong'&&!extra.length}/>
        <Breakdown uno={uno} bowling={bowling} billiards={billiards} memory={memory} speed={speed} tag={tag} hockey={hockey} poker={poker} rows={rows} cards={cards} extra={extra} mode={mode} kind={kind}/>
        <p className="result-note">勝率は引き分けを除いて計算します。{mode==='shared'&&kind!=='mahjong'?'2人対戦は先手から見た結果です。':mode==='practice'?'棋譜からの練習と解説付き練習を集計しています。':''}
          {(isUnoGameKind(kind)||uno.length>0)&&unoRecordNote}
          {(kind==='bowling'||bowling.length>0)&&'ボウリングはCPU戦とオンライン対戦の勝敗と両者の得点を記録します。'}
          {(kind==='billiards'||billiards.length>0)&&'ビリヤードはCPU戦とオンライン対戦の勝敗と落とした球の数を記録します。'}
          {(kind==='memory'||memory.length>0)&&'神経衰弱はCPU戦とオンライン対戦の勝敗と獲得した組数を記録します。'}
          {(kind==='speed'||speed.length>0)&&'スピードはCPU戦とオンライン対戦の結果を記録します。'}
          {(kind==='tag'||tag.length>0)&&'鬼ごっこは時間切れの時点で鬼だった人だけが負けです。'}
          {(kind==='hockey'||hockey.length>0)&&'エアホッケーはCPU戦とオンライン対戦で、5点先取した試合を記録します。'}
          {(kind==='poker'||poker.length>0)&&'ポーカーは1ハンドの収支がプラスなら勝ち、0なら引き分けです。'}
          {(kind==='daifugo'||cards.length>0)&&'大富豪は1位が勝ちです。CPU対戦とオンラインの順位・ルールを記録します。'}
          {(kind==='mahjong'||extra.length>0)&&<>麻雀は1位が勝ち、同点首位は引き分けです。{mode==='shared'?'合計と分析には、履歴で選んだ自分の席を使います。':''}</>}</p>
        <Log kind={kind} uno={uno} bowling={bowling} billiards={billiards} memory={memory} speed={speed} tag={tag} hockey={hockey} poker={poker} cards={cards} extra={extra} refresh={refresh} key={kind+mode} t={t} rows={rows} cpu={mode==='cpu'||mode==='practice'}/>
      </>:<p role="status">成績を読み込んでいます…</p>}
      <p className="result-storage">{player.profile.name} のアカウントの対局を表示しています。</p>
    </div>
  </Modal>
}

export function ResultLink({t}:{t:Table}){
  const {pos,live,local,results}=t
  const [open,setOpen]=useState<'analysis'|'replay'|'drill'>()
  const player=usePlayer()
  // The parent keys this screen by result ID. A rematch vote changes the
  // snapshot without changing the finished game or its in-memory analysis.
  const [current]=useState(()=>player?null:local?localResult(local):live?onlineResult(live):null)
  if(!pos?.outcome)return null
  const mode=local?.practice?'practice':local?.cpu?'cpu':live?'online':'shared'
  const rows=results.rows.filter(r=>r.kind===pos.kind&&r.mode===mode&&(!local?.cpu||strengthKey(r)===strengthKey(local.cpu)))
  const s=summarize(rows)
  const record=current??rows.find(r=>r.id===(local?.id??live?.finished?.id))
  return <>
    {record&&hasLine(record)&&hasMoves(record)&&<AnalysisLink r={record} open={()=>setOpen('analysis')} drill={()=>setOpen('drill')}/>}
    <div className="finish-links">
      {player&&<button className="result-link" onClick={()=>t.show('results')}>
        <ChartNoAxesColumn size={18}/>対戦成績
        {s.played>0&&<span>{mode==='shared'?'先手':local?.cpu?strengthName(pos.kind,local.cpu)+'・':''}勝率 {rateText(s)}</span>}
      </button>}
      {record&&hasLine(record)&&<button className="instant-replay" onClick={()=>setOpen('replay')}><CirclePlay size={18}/>棋譜再生</button>}
    </div>
    {open==='drill'&&record&&<Drills t={t} record={record} close={()=>setOpen(undefined)}/>}
    {open&&open!=='drill'&&record&&<Replay r={record} t={t} analyze={open==='analysis'} close={()=>setOpen(undefined)}/>}
    {results.volatile&&<p className="result-warning" role="alert">成績はこの画面でのみ確認できます。</p>}
  </>
}
