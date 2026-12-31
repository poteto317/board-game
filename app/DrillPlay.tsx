import {useHintDisplay} from './Settings'
import {useLayoutEffect,useMemo,useRef,useState} from 'react'
import {CheckCircle2,ChevronRight,Eye,GitBranch,Hand,Puzzle,RotateCcw,Lightbulb,Trophy} from 'lucide-react'
import {Illegal,play,sideName,titles,type Action,type Position} from '../lib/game'
import {declarePoints} from '../lib/shogi'
import {strengthName} from '../lib/cpu/opponent'
import {movePlaces,analysisPlaces} from '../lib/places'
import {gradeNames,same} from '../lib/review/types'
import type {Result} from '../lib/results'
import {replayPositions} from '../lib/replay'
import {clue} from '../lib/drill/clue'
import {positionOf,type Focus,type Question} from '../lib/drill/questions'
import {judge,solved,type Answer} from '../lib/drill/judge'
import {Modal} from './Modal'
import {Practice} from './Practice'
import {Field} from './Field'
import {GoBoard,ShogiBoard} from './JapaneseBoards'
import {Board,type Comparison} from './ReviewBoard'
import {usePlaces,MoveKey,PlaceHelp,PlaceText} from './Places'
import {saveFirst,saveCorrection} from '../lib/training/storage'
import {topicInfo} from '../lib/training/topics'
import type {Attempt} from '../lib/training/track'
import {remember} from './useDrills'
import {dailyAnswer} from '../lib/training/dailyStore'
import {progress} from '../lib/training/daily'
import {DailyFeedback,type Schedule} from './DailyStatus'
import type {useTable} from './useTable'

type Table=ReturnType<typeof useTable>
const modes={cpu:'CPU',practice:'練習',online:'オンライン',shared:'1台で対戦'}
export function timeLabel(r:Result){
  const d=new Date(r.at)
  const pad=(n:number)=>String(n).padStart(2,'0')
  return (d.getMonth()+1)+'/'+d.getDate()+' '+pad(d.getHours())+':'+pad(d.getMinutes())
}
export function sourceLabel(r:Result){
  return timeLabel(r)+'　'+modes[r.mode]+(r.level?'・'+strengthName(r.kind,r):'')
}

type RoundProps={questions:Question[];t:Table;close:()=>void;focused?:boolean;daily?:Schedule}
export function Round({questions,t,close,focused=false,daily}:RoundProps){
  const [list,setList]=useState(questions)
  const [index,setIndex]=useState(0)
  const [missed,setMissed]=useState<Question[]>([])
  const [round,setRound]=useState(0)
  const summary=daily?progress(daily.day):undefined
  const q=list[index]
  const record=q?.record
  const frames=useMemo(()=>record?replayPositions(record):null,[record])
  const pos=useMemo(()=>q?positionOf(q,frames):null,[q,frames])
  const total=list.length
  const last=index===total-1
  function next(first:boolean){
    if(!first)setMissed(old=>old.concat(q))
    setIndex(n=>n+1)
  }
  function restart(repeat:Question[]){
    setList(repeat);setIndex(0);setMissed([]);setRound(n=>n+1)
  }
  const anchor=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const dialog=anchor.current?.closest('dialog')
    if(dialog){dialog.scrollTop=0;dialog.focus({preventScroll:true})}
  },[index,round])
  return <Modal title={daily?'今日の練習':focused?'重点練習':'次の一手'} icon={<Puzzle size={23}/>} close={close}
    className={'replay-dialog drill-dialog '+(q&&pos?'playing':'shelf')}
    action={q&&<span className="drill-number">{q.sample&&!daily?'例題':(index+1)+' / '+total+' 問'}</span>}>
    <div ref={anchor}>
      {!q&&summary?<div className="drill-end daily-end" role="status">
        {summary.achieved?<Trophy size={36}/>:<Puzzle size={36}/>}
        <h3>{summary.achieved?'今日の目標達成！':'目標まであと'+summary.left+'問'}</h3>
        <p>正解 <strong>{summary.done}</strong>問　自力正解 {summary.solo}問</p>
        <button className="primary drill-finish" onClick={close}>今日のメニューに戻る</button>
      </div>:!q?<div className="drill-end" role="status">
        <Trophy size={36}/><h3>{list[0].sample?'例題を解きました':'おつかれさま！'}</h3>
        <p>{focused?'自力正解':'一発正解'} <strong>{total-missed.length}</strong> / {total} 問</p>
        {!!missed.length&&<button className="primary drill-missed" onClick={()=>restart(missed)}>
          <RotateCcw size={18}/>もう一度考える（{missed.length}問）</button>}
        {(!missed.length||missed.length<total)&&<button className="sub drill-again" onClick={()=>restart(list)}>もう一周する</button>}
        <button className="link drill-finish" onClick={close}>{focused?'弱点分析に戻る':'戻る'}</button>
      </div>:pos?<PuzzleBoard key={round+'-'+index} q={q} pos={pos} t={t} next={next} last={last} focused={focused} daily={daily}/>:
      <div className="drill-end"><p role="alert">この局面は復元できません。</p>
        <button className="sub" onClick={last?close:()=>next(false)}>{last?'戻る':'次の問題'}</button></div>}
    </div>
  </Modal>
}

type PuzzleProps={q:Question;pos:Position;t:Table;next:(first:boolean)=>void;last:boolean;focused:boolean;daily?:Schedule}
function PuzzleBoard({q,pos,t,next,last,focused,daily}:PuzzleProps){
  const [answer,setAnswer]=useState<Answer>()
  const [reveal,show]=useState(false)
  const first=useRef<{outcome:Attempt;at:number}|undefined>(undefined)
  const usedHint=useRef(false)
  const [enabled,hint,toggle]=useHintDisplay(false)
  const [error,setError]=useState('')
  const [practice,playOn]=useState(false)
  const [volatile,warn]=useState(false)
  const root=useRef<HTMLDivElement>(null)
  const {record,item}=q
  const {kind,turn}=pos
  const royal=!!(pos.shogi||pos.fen)
  const reverse=royal&&turn===1
  const open=!!answer&&solved(answer.verdict)||reveal
  function observe(outcome:Attempt){
    if(!first.current){
      const result=q.key?saveFirst(q.key,outcome):{saved:true,at:0}
      first.current={at:result.at,outcome}
      if(!result.saved)warn(true)
    }else if(q.key&&(outcome==='solo'||outcome==='hint')&&!saveCorrection(q.key,first.current.at)){
      warn(true)
    }
    const task=daily?.ids.get(q)??q.key
    if(task&&!dailyAnswer(kind,task,outcome,daily?.day.date))warn(true)
    if(!remember(q,outcome==='solo'||outcome==='hint'?'solved':'review'))warn(true)
  }
  function revealAnswer(){
    if(!answer)observe('reveal')
    show(true)
  }
  function move(input:Action){
    if(answer||open)return
    try{
      const result=judge(pos,item,input)
      observe(solved(result.verdict)?usedHint.current?'hint':'solo':'miss')
      setError('')
      setAnswer(result)
    }catch(e){
      setError(e instanceof Illegal?e.message||'そこには指せません。':'判定できません。別の手を試してください。')
    }
  }
  function reset(){
    setAnswer(undefined);show(false);setError('');toggle(false)
    const dialog=root.current?.closest('dialog')
    if(dialog)dialog.scrollTop=0
  }
  const input={move,setError}
  const feedback=answer?.verdict==='repeat'?(q.sample?'例題と同じ手です':'実戦と同じ手です'):answer?.verdict==='retry'?'もう一歩！':'別の候補です'
  return <div className={'drill-puzzle '+kind} ref={root}>
    <header className="drill-meta">
      <b>{titles[kind]}{pos.go?' '+pos.go.n+'路':''}・{item.ply}手目</b>
      <span>{record?sourceLabel(record):daily?'今日の基礎問題':'練習用の例題'}</span>
      <strong>あなたは{sideName(kind,turn)}</strong>
    </header>
    {focused&&<div className="focus-theme">{topicInfo(kind,item.topic??'other').name}</div>}
    {open?<Solution pos={pos} item={item} answer={answer} reverse={reverse} sample={!!q.sample}>
      {daily&&<DailyFeedback day={daily.day} id={daily.ids.get(q)}/>}
      <div className="drill-actions">
        <button className="sub drill-retry" onClick={reset}><RotateCcw size={16}/>解き直す</button>
        <button className="primary drill-next" onClick={()=>next(first.current?.outcome==='solo'||(!focused&&first.current?.outcome==='hint'))}>
          {last?'結果を見る':'次の問題'}<ChevronRight size={17}/></button>
      </div>
      {record&&<button className="link drill-branch" onClick={()=>playOn(true)}><GitBranch size={16}/>出題局面からCPUと対戦</button>}
    </Solution>:<div className={'replay-view drill-view '+kind}>
      <div className={'replay-board '+(answer?'answered':'answering')}>
        {answer?<Board pos={play(pos,answer.move)} reverse={reverse} marks={{view:'actual',move:answer.move}}/>:
          pos.go?<GoBoard pos={pos} t={input} disabled={false}/>:
          pos.shogi?<ShogiBoard pos={pos} t={input} reverse={reverse} disabled={false}/>:
          <Field pos={pos} reverse={reverse} disabled={false} move={move}/>}
      </div>
      <section className="drill-controls">
        <div className="drill-prompt" role="status">
          <h3>{answer?feedback:royal?'次はどう指す？':kind==='reversi'?'どこに置く？':'どこに打つ？'}</h3>
          <p>{answer?(answer.verdict==='other'?'改善案と比べるか、別の手も試してみよう。':'別の手を考えてみよう。解答で理由を確認できます。'):
            pos.shogi?'盤上の駒や持ち駒を選び、指す場所をタップ。':
            pos.fen?'自分の駒を選び、動かす先をタップ。':kind==='reversi'?'石を置きたいマスをタップ。':
            pos.go&&pos.go.n>9?'交点を選び、青い輪の場所で決定。':'石を打ちたい交点をタップ。'}</p>
        </div>
        {hint&&<p role="status" className="drill-clue">{clue(pos,item)}</p>}
        {error&&<p role="alert" className="drill-alert">{error}</p>}
        {!answer&&pos.go&&<button className="sub drill-pass" onClick={()=>move({control:'pass',to:-1})}><Hand size={16}/>パス</button>}
        {!answer&&declarePoints(pos)>0&&<button className="sub" onClick={()=>move({control:'declare',to:-1})}>入玉宣言</button>}
        {answer&&<button className="primary drill-retry" onClick={reset}><RotateCcw size={16}/>もう一度考える</button>}
        <div className="drill-actions">
          {enabled&&<button className="sub drill-hint" aria-pressed={hint} onClick={()=>{usedHint.current=true;toggle(!hint)}}><Lightbulb size={16}/>{hint?'隠す':'ヒント'}</button>}
          <button className="sub drill-reveal" onClick={revealAnswer}><Eye size={17}/>解答を見る</button>
          {!last&&<button className="link drill-skip" onClick={()=>next(false)}>スキップ<ChevronRight size={15}/></button>}
        </div>
      </section>
    </div>}
    {volatile&&<p className="drill-alert" role="alert">進み具合を保存できません。画面を閉じると消えます。</p>}
    {practice&&<Practice pos={pos} t={t} choice={record} human={turn} close={()=>playOn(false)}/>}
  </div>
}

type Scene=Comparison|'attempt'
type SolutionProps={pos:Position;item:Focus;answer?:Answer;reverse:boolean;sample:boolean;children:React.ReactNode}
function Solution({pos,item,answer,reverse,sample,children}:SolutionProps){
  const separate=answer&&!same(answer.move,item.move)&&!same(answer.move,item.better)
  const [scene,select]=useState<Scene>(answer?.verdict==='alternative'?'attempt':'better')
  const options:Partial<Record<Scene,string>>={
    better:'改善案',actual:sample?'例題の手':'実戦',reply:item.reply?'応手例':undefined,
    attempt:separate?'今回の手':undefined,before:'着手前'
  }
  const move=scene==='before'?undefined:scene==='attempt'?answer!.move:scene==='better'?item.better:scene==='reply'?item.reply!:item.move
  const base=useMemo(()=>scene==='reply'?play(pos,item.move):pos,[scene,pos,item])
  const shown=useMemo(()=>move?play(base,move):pos,[base,move,pos])
  const text=scene==='attempt'?answer!.reason:scene==='better'?item.tip:scene==='before'?'':item.reason
  const pins=useMemo(()=>scene==='before'?analysisPlaces(pos,{...item,reply:undefined,title:'',reason:'',tip:''}):
    movePlaces(base,move,text,scene==='actual'?'played':scene==='reply'?'reply':'target'),[scene,base,move,text,pos,item])
  const guide=usePlaces(pins)
  const correct=answer&&solved(answer.verdict)
  const label=correct?answer.verdict==='correct'?'正解！':'別解も正解！':'解答例'
  return <div className={'replay-view drill-view solution '+pos.kind}>
    <div className="replay-board">
      <Board pos={shown} reverse={reverse} marks={scene==='attempt'?{view:'better',move:item.move,better:move}:{view:scene,...item}} guide={guide}/>
    </div>
    <section className="drill-controls">
      <div className={'drill-verdict'+(correct?' right':'')} role="status">
        {correct&&<CheckCircle2 size={20}/>}<h3>{label}</h3>
        {scene==='actual'?<small>{options.actual}は{gradeNames[item.grade]}・{item.title}</small>:
          scene==='reply'?<small>{options.actual}の後の相手の手</small>:
          <small>{scene==='before'?'2つの手を見比べよう':scene==='attempt'?'今回選んだ手':'CPUの改善案'}</small>}
      </div>
      <div role="group" className="drill-scenes" aria-label="解答の比較">
        {(Object.keys(options) as Scene[]).map(key=>options[key]&&<button key={key} data-view={key}
          aria-pressed={scene===key} onClick={()=>select(key)}>{options[key]}</button>)}
      </div>
      <div className="drill-explain" aria-live="polite">
        {move?<><b>{scene==='reply'?(sample?'例題':'実戦')+'の手への応手':options[scene]}</b>
          <MoveKey pos={base} move={move} guide={guide}/>
          <p><PlaceText pos={base} text={text} guide={guide}/></p></>:
          <><div><b>{options.actual}</b><MoveKey pos={pos} move={item.move} guide={guide}/></div>
            <div><b>改善案</b><MoveKey pos={pos} move={item.better} guide={guide}/></div></>}
        <PlaceHelp guide={guide}/>
      </div>
      {children}
    </section>
  </div>
}
