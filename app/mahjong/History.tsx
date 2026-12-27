import {useEffect,useMemo,useState} from 'react'
import {createPortal} from 'react-dom'
import {ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,CirclePlay,GitBranch,Pause,Play,Puzzle,ScanSearch} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {actionNames,type ActionType} from '../../lib/mahjong/actions'
import {place} from '../../lib/mahjong/match'
import {formats,roundName,seats,wind,type Seat} from '../../lib/mahjong/model'
import {branch,replay} from '../../lib/mahjong/record'
import {finish,type MahjongRecord} from '../../lib/mahjong/session'
import {recordSeat} from '../../lib/mahjong/storage'
import {name,tiles} from '../../lib/mahjong/tiles'
import {view} from '../../lib/mahjong/view'
import {topicNames} from '../../lib/mahjong/study'
import {Modal} from '../Modal'
import {Rack} from './Controls'
import {defaultNames,Felt,Melds} from './Felt'
import {Tally} from './Finish'
import {Comparison,reviewLog} from './Review'
import {StartTable,type MahjongProps} from './Setup'
import {MahjongStudy} from './Study'
import {modeName} from './useMahjong'

type Props=MahjongProps&{r:MahjongRecord}
type Screen='replay'|'analysis'|'study'
export function MahjongPast({r,t,choose}:Props&{choose:(s:Seat)=>void}){
  const [page,open]=useState<Screen>()
  const who=recordSeat(r)
  const {rank,outcome}=place(r.points,who,r.quit)
  const date=new Date(r.at)
  const shared=r.mode==='shared'
  return <li className="past-game playable mahjong">
    <span className={'past-mark '+outcome}>{rank}位<br/>{outcome==='draw'?'引き分け':outcome==='win'?'勝ち':'負け'}</span>
    <div className="past-info">
      <div><b>麻雀・{formats[r.format]}</b>
        {r.people<4&&<span className={'past-level '+r.level}>{levelNames[r.level]}</span>}</div>
      <small>{modeName[r.mode]}・{r.logs.length}局{r.quit!==undefined?'・投了':''}</small>
      <small>{shared?<select aria-label="成績に使う自分の席" value={who} onChange={e=>choose(Number(e.target.value) as Seat)}>
        {seats.slice(0,r.people).map(s=><option key={s} value={s}>プレイヤー{s+1}</option>)}
      </select>:wind(who,r.logs[0].start.dealer)+'家から開始'}　{r.points[who].toLocaleString('ja-JP')}点</small>
    </div>
    <div className="past-extra">
      <time dateTime={date.toISOString()}>{date.toLocaleString('ja-JP',{dateStyle:'short',timeStyle:'short'})}</time>
      <div className="past-tools">
        <button className="play-record" onClick={()=>open('replay')}><CirclePlay size={16}/>牌譜を再生</button>
        <button className="inspect-record" onClick={()=>open('analysis')}><ScanSearch size={16}/>CPU分析</button>
        <button className="drill-record" onClick={()=>open('study')}><Puzzle size={16}/>次の一手</button>
      </div>
    </div>
    {page&&createPortal(page==='study'?<MahjongStudy t={t} only={r} close={()=>open(undefined)}/>:
      <History r={r} t={t} analyze={page==='analysis'} close={()=>open(undefined)}/>,document.body)}
  </li>
}

export function CurrentHistory({t}:MahjongProps){
  const {session,live}=t.mj
  const [r]=useState(()=>live?.record??(session?.match.done?finish(session):null))
  return r?<History t={t} r={r} close={()=>t.show(null)} analyze/>:
    <Modal title="牌譜" close={()=>t.show(null)}>この対局が終了すると再生できます。</Modal>
}

function describe(step:string|undefined,names:string[]){
  if(!step)return '配牌'
  const actor=names[Number(step[0])]
  const [key,part]=step.slice(1).split(':')
  const action=key==='resign'?'投了':actionNames[key as ActionType]
  const faces=part?tiles(part).map(name).join(''):''
  return actor+'の'+action+(faces?'・'+faces:'')
}

function History({r,t,analyze,close}:Props&{analyze:boolean;close:()=>void}){
  const [part,select]=useState(analyze?r.logs.length-1:0)
  const [seat,sit]=useState(()=>recordSeat(r))
  const [index,go]=useState(r.anchor)
  const [show,inspect]=useState(analyze)
  const [practice,train]=useState(false)
  const [playing,play]=useState(false)
  const [problems,solve]=useState(false)
  const log=r.logs[part],end=log.steps.length
  const names=defaultNames(recordSeat(r),r.people,r.people>1)
  if(r.mode==='online')names[r.seat]='あなた'
  const report=useMemo(()=>show?reviewLog(r,part,seat):undefined,[r,show,part,seat])
  const v=useMemo(()=>{
    try{return view(replay(log,index),seat)}catch{return null}
  },[log,index,seat])
  function jump(i:number){play(false);go(i)}
  useEffect(()=>{
    if(!playing)return
    const timer=setTimeout(()=>{
      go(index+1)
      if(index+1>=end)play(false)
    },1150)
    return ()=>clearTimeout(timer)
  },[playing,index,end])
  if(practice&&v&&!v.result)return <StartTable t={t} mode="practice" from={branch(log,index)} initial={seat} back={()=>train(false)}/>
  if(problems)return <MahjongStudy t={t} only={r} close={()=>solve(false)}/>
  const active=report?.problems.find(p=>p.index===index)
  return <Modal className="mj-book" title="麻雀の牌譜" close={close} icon={<CirclePlay size={22}/>}>
    <div className="mj-replay">
      <div className="mj-switch">
        <select aria-label="局を選ぶ" value={part} onChange={e=>{select(Number(e.target.value));jump(0)}}>
          {r.logs.map(({start},i)=><option key={i} value={i}>{roundName(start.number)} {start.honba}本場</option>)}
        </select>
        <select aria-label="手牌を見る席" value={seat} onChange={e=>{sit(Number(e.target.value) as Seat);play(false)}}>
          {seats.map(s=><option key={s} value={s}>{wind(s,log.start.dealer)}家・{names[s]}</option>)}
        </select>
      </div>
      {!v?<p role="alert">この局の牌譜を読み取れません。別の局を選んでください。</p>:<>
        <Felt v={v} names={names}/>
        <Melds melds={v.own.melds}/>
        <Rack v={v} hint={active?.best.option} mark={active?.played}/>
        <div className="mj-timeline"><strong aria-live="polite">{describe(log.steps[index-1],names)}</strong>
          <b>{index} / {end}手</b></div>
        <input type="range" min={0} max={end} aria-label="再生する手" value={index} onChange={e=>jump(Number(e.target.value))}/>
        <div className="mj-steps">
          <button aria-label="最初の手" disabled={index===0} onClick={()=>jump(0)}><ChevronsLeft/></button>
          <button aria-label="前の手" disabled={index===0} onClick={()=>jump(index-1)}><ChevronLeft/></button>
          <button aria-label={playing?'一時停止':'自動再生'} disabled={!end} onClick={()=>{if(index===end)go(0);play(!playing)}}>
            {playing?<Pause/>:<Play/>}
          </button>
          <button aria-label="次の手" disabled={index>=end} onClick={()=>jump(index+1)}><ChevronRight/></button>
          <button aria-label="この局の結果" disabled={index>=end} onClick={()=>jump(end)}><ChevronsRight/></button>
        </div>
        <div className="mj-actions">
          <button className="sub" onClick={()=>{play(false);inspect(!show)}}><ScanSearch size={18}/>{show?'分析を閉じる':'分析を見る'}</button>
          <button className="primary" disabled={!!v.result} onClick={()=>{play(false);train(true)}}><GitBranch size={17}/>ここから練習</button>
        </div>
        {v.result&&<Tally v={v} names={names}/>}
        {show&&<section className="mj-review">
          <h3>{names[seat]}の打牌を分析</h3>
          {!report?<p>この局は分析できません。</p>:<>
            <p>{report.total}回の選択を確認し、{report.problems.length}手に改善のヒントが見つかりました。</p>
            {active&&<Comparison p={active}/>}
            {report.problems.map(p=><button key={p.id} className="mj-analysis-item" aria-pressed={p===active}
              onClick={()=>jump(p.index)}><span>{p.index+1}手目</span>{topicNames[p.topic]}<ChevronRight size={16}/></button>)}
            {!!report.problems.length&&seat===recordSeat(r)&&<button className="link" onClick={()=>{play(false);solve(true)}}>
              <Puzzle size={17}/>この対局から出題</button>}
          </>}
          <small>その時点で自分に見えた情報で比べます。指摘した手を選ぶと、打牌の直前に戻ります。</small>
        </section>}
      </>}
    </div>
  </Modal>
}
