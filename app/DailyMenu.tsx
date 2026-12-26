import {useEffect,useMemo,useState,useSyncExternalStore} from 'react'
import {createPortal} from 'react-dom'
import {Check,ChevronDown,Info,Play,RotateCcw,Sparkles,Trophy} from 'lucide-react'
import {titles,type Kind} from '../lib/game'
import type {Question} from '../lib/drill/questions'
import type {MatchCount} from '../lib/training/reviewIndex'
import {topicInfo} from '../lib/training/topics'
import {goals,progress,visibleSlots,type Day,type Goal} from '../lib/training/daily'
import {storeMenu,volatileMenu,watchDaily} from '../lib/training/dailyStore'
import {makeMenu,type Task} from '../lib/training/menu'
import {trainingBook} from './useDrills'
import {useJournal,useToday} from './useDaily'
import {dateLabel,resultName,Week} from './DailyStatus'
import {Round} from './DrillPlay'
import type {useTable} from './useTable'

type Props={kind:Kind;items:Question[];matches:MatchCount[];t:ReturnType<typeof useTable>;chooseSeat:boolean}
type Run={questions:Question[];ids:Map<Question,string>}

export function DailyMenu(props:Props){
  const date=useToday()
  return date?<Plan key={date} date={date} {...props}/>:null
}

function Plan({kind,date,items,matches,t,chooseSeat}:Props&{date:string}){
  const journal=useJournal(kind)
  const [run,begin]=useState<Run>()
  const warning=useSyncExternalStore(watchDaily,()=>volatileMenu(kind),()=>false)
  const {day,tasks}=useMemo(()=>makeMenu(kind,date,journal,trainingBook(items),matches),[date,kind,journal,items,matches])
  const steps=visibleSlots(day).map(slot=>({slot,task:tasks.find(t=>t.id===slot.id)!}))
  const personal=steps.filter(s=>s.task.personal).length
  const status=progress(day)
  const remaining=steps.filter(s=>!s.slot.solved).map(s=>s.task)
  useEffect(()=>{
    storeMenu(kind,day)
  },[day,kind])
  function target(goal:Goal){
    storeMenu(kind,day,goal)
  }
  function start(selection:Task[]){
    const ids=new Map<Question,string>()
    for(const task of selection)ids.set(task.question(),task.id)
    begin({questions:[...ids.keys()],ids})
  }
  return <section className="daily-plan" aria-label={titles[kind]+'の練習メニュー'}>
    <GoalCard day={day} target={target}/>
    {warning&&<p role="alert" className="drill-alert">進み具合を保存できません。この画面を開いている間だけ記録します。</p>}
    <button className={(status.achieved?'sub':'primary')+' daily-start'} onClick={()=>start(remaining.length?remaining:steps.map(s=>s.task))}>
      {status.achieved?<><RotateCcw size={18}/>今日の問題をおさらい</>:<><Play size={17} fill="currentColor"/>
        {steps.some(s=>s.slot.first)?'続きから練習':'練習を始める'}（{remaining.length}問）</>}
    </button>
    <div className="daily-list-title"><h3>今日のメニュー</h3><span>{personal?'自分の対局から'+personal+'問':'基礎からスタート'}</span></div>
    <div className="daily-list">
      {steps.map(({task,slot},i)=><button key={task.id} className={'daily-task'+(slot.solved?' solved':slot.first?' attempted':'')}
        onClick={()=>start([task])} data-topic={task.topic} data-source={task.personal?'personal':'basic'}>
        <span className="daily-order">{slot.solved?<Check size={17} strokeWidth={3}/>:i+1}</span>
        <span className="daily-text"><strong>{topicInfo(kind,task.topic).name}</strong>
          <small>{task.reason}</small></span>
        <span className="daily-state">{slot.first?resultName(slot):task.label}</span>
      </button>)}
    </div>
    {personal<steps.length&&<p className="daily-note"><Sparkles size={16}/>
      <span>{chooseSeat?'下の「1台での対戦を含める」で自分の手番を選ぶと、対局からも出題できます。':
        !personal?'自分の対局で見直す手が見つかると、ここに優先して出題します。':
        '不足分は日替わりの基礎問題で補っています。'}基礎問題は今日の目標にだけ加算します。</span></p>}
    <Week day={day} journal={journal}/>
    <details className="daily-method">
      <summary><Info size={16}/>メニューと達成のルール<ChevronDown size={16}/></summary>
      <p>ゲーム別に、要復習の手、繰り返すミス、最近の悪手率や自力正解率が悪くなったテーマを優先します。改善したテーマは間隔をあけておさらいします。</p>
      <p>正解するまで挑戦してください。ヒントや解き直しで正解しても1問。解答を見ただけの場合とスキップは未達成です。自力正解はその日の最初の挑戦で、ヒントなしで正解した数です。</p>
      <p>メニューにある自分の問題は「次の一手」や重点練習から解いても進みます。基礎問題は弱点分析や改善グラフに混ざりません。</p>
      <p>この端末の午前0時に新しい日になります。目標は翌日も同じです。新しい棋譜が増えると、未挑戦の問題を選び直します。</p>
    </details>
    {run&&createPortal(<Round questions={run.questions} t={t} focused daily={{day,ids:run.ids}} close={()=>begin(undefined)}/>,document.body)}
  </section>
}

function GoalCard({day,target}:{day:Day;target:(goal:Goal)=>void}){
  const p=progress(day)
  const percent=Math.round(Math.min(1,p.done/p.goal)*100)
  return <section className={'daily-goal'+(p.achieved?' achieved':'')}>
    <div className="daily-ring" role="progressbar" aria-label="今日の目標" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}
      aria-valuetext={p.done+'問正解、目標'+p.goal+'問'}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="44"/>
        <circle cx="50" cy="50" r="44" pathLength="100" strokeDasharray={percent+' 100'}/>
      </svg>
      <strong>{p.done}<small>問</small></strong><span>目標 {p.goal}問</span>
    </div>
    <div className="daily-overview" role="status">
      <span>{dateLabel(day.date)}</span>
      <h3>{p.achieved?<><Trophy size={21}/>目標達成！</>:'あと'+p.left+'問で達成'}</h3>
      <b>自力正解 {p.solo}問</b>
    </div>
    <div className="daily-goals" role="group" aria-label="1日の目標">
      <strong>1日の目標</strong>
      {goals.map(n=><button key={n} data-goal={n} aria-pressed={n===p.goal} onClick={()=>target(n)}>{n}問</button>)}
    </div>
  </section>
}
