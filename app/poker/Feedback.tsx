import {ArrowRight,CircleCheck,Eye,RefreshCw,RotateCcw} from 'lucide-react'
import {correct,type Grade,type Problem} from '../../lib/poker/drill'
import {sameMove} from '../../lib/poker/review'
import {Cards} from '../daifugo/Cards'
import {evidence,Method,Option} from './Comparison'

const titles={best:'正解！',also:'正解！ 別解です',repeat:'実戦と同じ手です',retry:'もう一歩',reveal:'答えと考え方'}

type Props={problem:Problem;grade?:Grade;sample:boolean;last:boolean;retry:()=>void;next:()=>void}
export function Feedback({problem,grade,sample,last,retry,next}:Props){
  const {v,finding}=problem
  const status=grade?.verdict??'reveal'
  const a=grade?.advice
  const best=a?.best??finding.best
  const original=sample?'例題の手':'実際の手'
  const reason=a&&(!sameMove(best.move,finding.best.move)||!a.gap&&!sameMove(best.move,a.actual.move))
    ?a.reason:finding.reason
  return <section className="pk-feedback" data-verdict={status}>
    <h3 role="status">{correct(grade)?<CircleCheck/>:grade?<RefreshCw/>:<Eye/>}{sample&&status==='repeat'?'例題と同じ手です':titles[status]}</h3>
    <div className="pk-context">
      <span>手札<Cards cards={v.hand}/></span>
      {v.board.length>0&&<span>場<Cards cards={v.board}/></span>}
    </div>
    <p>{reason}</p>
    {status==='also'&&<p>{original}より平均が高く、最高の手との差も判定の目安以内です。</p>}
    <div className="pk-compare">
      {a&&<Option v={v} value={a.actual} title="あなたの回答"/>}
      <Option v={v} value={finding.actual} title={original}/>
      <Option v={v} value={best} title="CPUの提案"/>
    </div>
    <div className="pk-basis">
      <span>平均は受け取りから追加分を引いた点数です。</span>
      <span>{a?'回答':original}と提案の{evidence((a??finding).gap,(a??finding).threshold)}</span>
    </div>
    <Method draw={v.variant==='draw'} practice/>
    <div className="pk-response">
      <button onClick={retry}><RotateCcw size={17}/>もう一度</button>
      <button className="pk-gold" onClick={next}>{last?'まとめを見る':'次の問題'}<ArrowRight size={18}/></button>
    </div>
  </section>
}
