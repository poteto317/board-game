import {useEffect,useState,type ReactNode} from 'react'
import {createPortal} from 'react-dom'
import {CircleCheck,Puzzle,RotateCcw} from 'lucide-react'
import {scan,type Batch} from '../../lib/poker/pack'
import {handConflict,practiceRound,visitFailed} from '../../lib/poker/practice'
import type {PokerResult} from '../../lib/poker/records'
import {Modal} from '../Modal'
import {usePlayer} from '../usePlayer'
import {schedule} from './schedule'
import {Trial,type Outcome,type Source} from './Trial'

type Close={close:()=>void}
function Frame({children,close}:Close&{children:ReactNode}){
  return createPortal(<Modal className="pk-replay pk-drill" title="ポーカーの次の一手"
    icon={<Puzzle size={21}/>} close={close}>{children}</Modal>,document.body)
}

export function HandDrill({record,close}:Close&{record:PokerResult}){
  usePlayer()
  const [batch,set]=useState<Batch>()
  const [failed,fail]=useState(false)
  useEffect(()=>schedule(scan([record],set),()=>{},()=>fail(true)),[record])
  if(batch?.conflicts||handConflict(record.id))return <Frame close={close}>
    <p className="pk-empty" role="alert">対戦記録の同期が競合しました。画面を読み込み直してください。</p>
  </Frame>
  if(batch?.items.length)return <PokerRound items={batch.items} close={close}/>
  return <Frame close={close}>
    <div className="pk-empty" role="status">
      {failed||batch?.analysisFailed?'このハンドを分析できませんでした。':
        batch?.failed||batch?.missing?'このハンドを読み込めませんでした。':
        batch?'このハンドに悪手候補はありません。':'あなたの手を調べています…'}
    </div>
  </Frame>
}

const needsReview=(visit:Outcome)=>visit!=='skip'&&(visit.answer==='miss'||visit.answer==='reveal')
type SummaryProps=Close&{items:Source[];answers:Outcome[];again:(items:Source[])=>void}
function Summary({items,answers,again,close}:SummaryProps){
  usePlayer()
  const outcomes=answers.map(visit=>visit==='skip'?visit:visit.answer)
  const count=(answer:typeof outcomes[number])=>outcomes.filter(a=>a===answer).length
  const review=items.filter((_,i)=>needsReview(answers[i]))
  const {list:retry,blocked}=practiceRound(review)
  const total=items.length-count('skip')
  const lost=answers.some((visit,i)=>{
    const item=items[i]
    return visit!=='skip'&&'record' in item&&visitFailed(item,visit)
  })
  return <div className="pk-round-result">
    <CircleCheck size={38}/>
    <h3>今回のまとめ</h3>
    {total>0?<>
      <p>初回正解 <strong>{total-review.length}</strong> / {total}問</p>
      <dl>
        <div><dt>自力で正解</dt><dd>{count('solo')}問</dd></div>
        <div><dt>ヒントで正解</dt><dd>{count('hint')}問</dd></div>
        <div><dt>要復習</dt><dd>{review.length}問</dd></div>
      </dl>
    </>:<p>集計対象の回答はありません。</p>}
    {count('skip')>0&&<p>読み込めなかった{count('skip')}問は集計に含めていません。</p>}
    {lost&&<p className="pk-warning" role="alert">一部の練習結果を保存できませんでした。</p>}
    {blocked>0&&<p>練習記録を確認できないため、再出題から{blocked}問を除外しました。</p>}
    {retry.length>0?<p>最初に間違えた問題と、答えを見た問題をもう一度解けます。</p>:
      total>0&&!review.length&&<p>今回の要復習はありません。</p>}
    {retry.length>0&&<button className="pk-gold" onClick={()=>again(retry)}><RotateCcw size={18}/>要復習だけもう一度</button>}
    <button className="sub" onClick={close}>練習を終える</button>
  </div>
}

export function PokerRound({items,close}:Close&{items:Source[]}){
  const [{list,blocked},set]=useState(()=>practiceRound(items))
  const [answers,record]=useState<Outcome[]>([])
  const index=answers.length
  function again(retry:Source[]){
    set(practiceRound(retry))
    record([])
  }
  return <Frame close={close}>
    {index<list.length?<div className="pk-question-meter">
      <progress max={list.length} value={index+1}/>
      <span>{index+1} / {list.length}問</span>
    </div>:null}
    <div className="pk-pages" key={index}>
      {blocked>0&&<p className="pk-warning" role="status">練習記録を読み込めないか競合したため、{blocked}問を除外しました。</p>}
      {!list.length?<p className="pk-empty">出題できる問題がありません。記録を読み込み直してください。</p>:
        index<list.length?<Trial item={list[index]} last={index+1===list.length} next={outcome=>record([...answers,outcome])}/>:
        <Summary items={list} answers={answers} again={again} close={close}/>}
    </div>
  </Frame>
}
