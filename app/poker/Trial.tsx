import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {attempt,grade,restore,type Exercise,type Grade,type Problem} from '../../lib/poker/drill'
import {example} from '../../lib/poker/examples'
import {variants,type Move,type Variant} from '../../lib/poker/model'
import {practiceEvidence,recordVisit,skipPending,visitFailed,type Visit} from '../../lib/poker/practice'
import {readReplay} from '../../lib/poker/records'
import {usePlayer} from '../usePlayer'
import {Feedback} from './Feedback'
import {Question} from './Question'
import {schedule} from './schedule'

export type Source=Exercise|{example:Variant}
export type Outcome=Visit|'skip'
type Props={item:Source;last:boolean;next:(answer:Outcome)=>void}

function Skip({blocked,last,next}:Pick<Props,'last'|'next'>&{blocked:boolean}){
  return <div className="pk-empty">
    <p role="alert">{blocked?'練習記録を読み込めないか競合したため、この問題はスキップします。':'この問題を読み込めませんでした。'}</p>
    <button className="sub" onClick={()=>next('skip')}>{last?'まとめを見る':'次の問題'}</button>
  </div>
}

export function Trial(props:Props){
  const {item}=props
  // Recheck before restoring a question from the fixed list.
  const [problem,set]=useState<Problem|null|'blocked'|undefined>(()=>{
    if('example' in item)return
    if(practiceEvidence(item)==='blocked')return 'blocked'
    return restore(item,readReplay(item.record))
  })
  useEffect(()=>{
    if('example' in item)return schedule(example(item.example),set,()=>set(null))
  },[item])
  if(problem===undefined)return <p className="pk-empty" role="status">例題を準備しています…</p>
  if(!problem||problem==='blocked')return <Skip {...props} blocked={problem==='blocked'}/>
  return <Play {...props} problem={problem}/>
}

function Play({item,problem,last,next}:Props&{problem:Problem}){
  const player=usePlayer()
  const {v,finding}=problem
  const exercise='record' in item?item:undefined
  const record=exercise?.record
  const people=record?.mode==='online'?v.count-(record.bots??0):1
  const [first,visit]=useState<Visit>()
  const [result,show]=useState<Grade|'reveal'|'skip'>()
  const blocked=result==='skip'||skipPending(exercise,first)
  const [busy,wait]=useState(false)
  const [failed,fail]=useState(false)
  const submitted=useRef(false)
  const task=useRef<(()=>void)|null>(null)
  const page=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>()=>task.current?.(),[])
  useLayoutEffect(()=>{
    if(blocked){
      task.current?.()
      task.current=null
    }
  },[blocked])
  useLayoutEffect(()=>{
    const el=page.current
    if(el?.parentElement)el.parentElement.scrollTop=0
    el?.focus({preventScroll:true})
  },[result])
  if(blocked)return <Skip blocked last={last} next={next}/>
  const lost=exercise&&first&&visitFailed(exercise,first)
  function finish(value:Grade|undefined,hint:boolean){
    // A save can finish between the last render and this callback.
    if(skipPending(exercise,first)){show('skip');return}
    visit(recordVisit(exercise,attempt(value,hint),first))
    show(value??'reveal')
  }
  function retry(){
    submitted.current=false
    show(undefined)
  }
  function submit(move:Move|undefined,hint:boolean){
    // A reveal can be followed by another click before React renders.
    // Commit to the first action even when no grading task is scheduled.
    if(submitted.current)return
    submitted.current=true
    fail(false)
    if(!move){finish(undefined,hint);return}
    wait(true)
    task.current=schedule(grade(problem,move),value=>{
      task.current=null
      wait(false)
      finish(value,hint)
    },()=>{
      task.current=null
      submitted.current=false
      wait(false)
      fail(true)
    })
  }
  return <div className="pk-trial" ref={page} tabIndex={-1}>
    <div className="pk-trial-title">
      <span>{variants[v.variant]} ・ {v.count}人卓</span>
      <b>{exercise?finding.step+'手目': '例題 ・ 保存なし'}</b>
    </div>
    {lost?<p className="pk-warning" role="alert">練習結果を保存できませんでした。次の問題には進めます。</p>:
      exercise&&first&&player?.sync==='retry'&&<p className="pk-warning" role="status">保存を再試行しています。</p>}
    {failed&&<p className="pk-warning" role="alert">採点できませんでした。もう一度選んでください。</p>}
    {result&&first?<Feedback problem={problem} sample={!exercise} grade={result==='reveal'?undefined:result}
      last={last} retry={retry} next={()=>next(first)}/>:
      <Question v={v} step={finding.step} people={people} busy={busy} submit={submit}/>}
  </div>
}
