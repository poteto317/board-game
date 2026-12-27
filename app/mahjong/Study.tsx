import {usePlayer} from '../usePlayer'
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {ArrowLeft,CalendarCheck,ChartNoAxesCombined,CheckCircle2,ChevronRight,Puzzle,Target} from 'lucide-react'
import {focus,planDay,practiceResult,practiceOrder,sampleProblems,topicNames,type Problem,type Review,type Topic} from '../../lib/mahjong/study'
import type {MahjongRecord} from '../../lib/mahjong/session'
import {useMahjongRecords} from './useMahjongRecords'
import {readStudy,studyData,writeStudy} from '../../lib/mahjong/storage'
import {roundName} from '../../lib/mahjong/model'
import {dayKey,goals,keepDay,progress,visibleSlots,type Goal} from '../../lib/training/daily'
import {markMahjongDaily,watchDaily} from '../../lib/training/dailyStore'
import type {Attempt} from '../../lib/training/track'
import {Modal} from '../Modal'
import {dateLabel,resultName,Week,DailyFeedback} from '../DailyStatus'
import {useToday} from '../useDaily'
import type {MahjongProps} from './Setup'
import {reviewLog} from './Review'
import {Trends} from './StudyTrends'
import {Quiz} from './Quiz'

type Phase='drill'|'weakness'|'daily'|'trends'
const titles={drill:'次の一手',weakness:'弱点分析',daily:'今日の練習',trends:'上達の推移'}

function useReviews(only?:MahjongRecord){
  const rows=useMahjongRecords(only)
  const jobs=useMemo(()=>(only?[only]:rows??[]).flatMap(r=>r.logs.map((_,part)=>({r,part}))),[only,rows])
  const [status,set]=useState({finished:0,reviews:[] as Review[]})
  useEffect(()=>{
    let i=0,timer=0
    const reviews:Review[]=[]
    function run(){
      const {r,part}=jobs[i++]
      const review=reviewLog(r,part)
      if(review)reviews.push(review)
      if(i===jobs.length||i%5===0)set({finished:i,reviews:reviews.slice()})
      if(i<jobs.length)timer=window.setTimeout(run,1)
    }
    if(jobs.length)timer=window.setTimeout(run,1)
    return ()=>clearTimeout(timer)
  },[jobs])
  return {...status,total:jobs.length,loading:!only&&rows===null}
}

type Props=MahjongProps&{close:()=>void;only?:MahjongRecord}
export function MahjongStudy({t,close,only}:Props){
  const player=usePlayer()
  const [phase,go]=useState<Phase>(!only&&t.panel==='mj-study'?'weakness':!only&&t.panel==='mj-daily'?'daily':'drill')
  const [topic,select]=useState<Topic>()
  const [quiz,open]=useState<Problem>()
  const [limit,more]=useState(12)
  const [saved,notice]=useState(true)
  const date=useToday()
  const raw=useSyncExternalStore(watchDaily,studyData,()=>null)
  const data=useMemo(()=>readStudy(raw),[raw])
  const {reviews,finished,total,loading}=useReviews(only)
  const ready=!loading&&finished===total
  const problems=useMemo(()=>reviews.flatMap(r=>r.problems),[reviews])
  const examples=useMemo(()=>sampleProblems(),[])
  const all=useMemo(()=>only?problems:[...problems,...examples],[only,problems,examples])
  const daily=phase==='daily'
  const day=useMemo(()=>planDay(data,all,date),[data,all,date])
  const counts=progress(day)
  const slots=visibleSlots(day)
  const byId=new Map(all.map(p=>[p.id,p]))
  const schedule=slots.filter(s=>!s.solved&&byId.has(s.id)).map(s=>byId.get(s.id)!)
  const ordered=useMemo(()=>practiceOrder(data,all,date),[data,all,date])
  const list=topic?ordered.filter(p=>p.topic===topic):[...ordered.filter(p=>p.played),...ordered.filter(p=>!p.played)]
  const themes=useMemo(()=>focus(reviews,data),[reviews,data])
  useEffect(()=>{
    if(!daily||!ready||date!==dayKey())return
    const timer=setTimeout(()=>{
      const current=readStudy()
      const today=planDay(current,all,date)
      if(JSON.stringify(current.days.find(d=>d.date===date))!==JSON.stringify(today)){
        notice(writeStudy({...current,...keepDay(current,today)}))
      }
      if(!markMahjongDaily())notice(false)
    },0)
    return ()=>clearTimeout(timer)
  },[daily,ready,all,date])
  function setGoal(goal:Goal){
    const current=readStudy()
    const today=planDay(current,all,dayKey(),goal)
    notice(writeStudy({...current,...keepDay(current,today)}))
    if(!markMahjongDaily())notice(false)
  }
  function record(answer:Attempt,retry:boolean){
    const current=readStudy()
    if(!quiz)return
    const now=Date.now()
    const today=current.days.find(d=>d.date===dayKey(new Date(now)))
    const scheduled=daily&&date===dayKey(new Date(now))?today??day:today
    notice(writeStudy(practiceResult(current,quiz,answer,now,scheduled,retry)))
  }
  function train(target?:Topic){
    select(target)
    more(12)
    go('drill')
  }
  const last=new Map(data.attempts.map(a=>[a.id,a]))
  const next=quiz&&(daily?schedule[0]:list.find(p=>p.id!==quiz.id&&last.get(p.id)?.outcome!=='solo'))
  function back(){
    if(quiz)return open(undefined)
    if(phase==='trends'||topic){select(undefined);go('weakness');return}
    if(only)return close()
    t.show(phase)
  }
  const title=quiz?'次の一手':titles[phase]
  return <Modal key={quiz?.id??phase} className="mj-book mahjong" title={'麻雀・'+title} close={close}
    action={<button className="link" onClick={back}><ArrowLeft size={17}/>戻る</button>}>
    <div className="mj-shelf">
      {!player&&!quiz&&<p className="drill-caption">{only?
        'ゲストの回答はホームに戻るか、次の対局を始めると消えます。':
        'ゲストの練習記録はこの画面を閉じると消えます。'}</p>}
      {!saved&&<p className="result-warning" role="alert">進み具合を保存できませんでした。画面を閉じると失われることがあります。</p>}
      {loading?<p role="status">牌譜を読み込んでいます…</p>:!ready?<p role="status">自分の打牌を確認中…　{finished} / {total}局</p>:<>
        {reviews.length<total&&<p>読み取れない牌譜を{total-reviews.length}局除きました。</p>}
        {quiz?<><Quiz p={quiz} record={record} next={next?()=>open(next):undefined} back={()=>open(undefined)}/>
          {daily&&<DailyFeedback day={day} id={quiz.id}/>}</>:
        phase==='trends'?<Trends reviews={reviews} data={data} start={topic} train={train}/>:
        daily?<>
          <div className="mj-goal">
            <div className="mj-topic"><CalendarCheck size={17}/>{dateLabel(date)}</div>
            <h3 className={counts.achieved?'mj-achieved':''}>
              {counts.achieved?<><CheckCircle2 size={22}/>今日の目標達成！</>:'今日の目標'}　{counts.done} / {counts.goal}問</h3>
            <progress aria-label="達成した問題" value={Math.min(counts.done,day.goal)} max={day.goal}/>
            <p>過去の打牌と最近の回答から、解き直したい問題を優先しています。</p>
            <div className="mj-segment" aria-label="今日の目標" role="group">
              {goals.map(g=><button key={g} aria-pressed={g===day.goal} onClick={()=>setGoal(g)}>{g}問</button>)}
            </div>
          </div>
          {!!schedule.length&&<button className="primary" onClick={()=>open(schedule[0])}>{counts.done?'次の問題へ':'今日の練習を始める'}</button>}
          {slots.map((s,i)=>{
            const p=byId.get(s.id)
            return <button key={s.id} className="mj-problem-row" disabled={!p} onClick={()=>p&&open(p)}>
              <span>{i+1}</span><b>{p?topicNames[p.topic]:'完了した問題'}<small>{p?.played?'あなたの対局':'例題'}</small></b>
              <small>{resultName(s)}</small><ChevronRight size={18}/>
            </button>
          })}
          <Week journal={data} day={day}/>
          <button className="link" onClick={()=>go('weakness')}><Target size={17}/>弱点分析</button>
        </>:phase==='weakness'?<>
          <div className="mj-prompt">
            <h3>取り組みたいテーマ</h3>
            <button className="link" onClick={()=>go('trends')}><ChartNoAxesCombined size={17}/>推移を見る</button>
          </div>
          <p>{reviews.some(r=>r.total)||data.attempts.length?'対局での悪手と直近の練習結果から、苦手な順に並べています。':'まずは例題から始めよう。対局と練習を重ねると、苦手なテーマが分かります。'}</p>
          {themes.map(({topic:key,bad,total,attempts,correct})=><div className="mj-focus" key={key}>
            <div><b>{topicNames[key]}</b>
              <p>悪手 {total?bad+' / '+total+'手':'—'}　自力正解 {attempts?correct+' / '+attempts+'問':'—'}</p></div>
            <button className="sub" onClick={()=>{select(key);go('trends')}}>推移</button>
            <button className="primary" onClick={()=>train(key)}><Puzzle size={16}/>重点練習</button>
          </div>)}
          <button className="link" onClick={()=>go('daily')}><CalendarCheck size={18}/>今日の練習</button>
          <small>手を自由に選べる局面を集計します。1台で遊んだときは対戦成績の履歴から自分の席を選べます。</small>
        </>:<>
          <div className="mj-prompt">
            <h3>{topic?topicNames[topic]:only?'この対局から出題':'どの牌を切る？'}</h3>
            {!only&&<button className="link" onClick={()=>{select(undefined);go('weakness')}}><Target size={16}/>弱点分析</button>}
          </div>
          <p>{!problems.length?only?'この対局で明確な改善候補は見つかりませんでした。':'まだ復習する打牌がありません。例題に挑戦しよう。':
            '実戦で迷いやすかった手を、切る直前から考え直してみよう。'}</p>
          {list.slice(0,limit).map((p,i)=>{
            const a=last.get(p.id)
            return <button className="mj-problem-row" key={p.id} onClick={()=>open(p)}>
              <span>{i+1}</span>
              <b>{topicNames[p.topic]}<small>{p.played?'あなたの対局・'+roundName(p.position.number)+' '+p.position.honba+'本場・'+(p.index+1)+'手目':'例題'}</small></b>
              <small>{!a?'未挑戦':a.outcome==='solo'?'自力正解':a.fixed?'解き直し済':a.outcome==='hint'?'ヒント正解':'再挑戦'}</small>
              <ChevronRight size={18}/>
            </button>
          })}
          {list.length>limit&&<button className="link" onClick={()=>more(limit+12)}>さらに表示</button>}
          {only&&!list.length&&<button className="link" onClick={close}>戻る</button>}
        </>}
      </>}
    </div>
  </Modal>
}
