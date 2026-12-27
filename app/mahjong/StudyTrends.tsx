import {useState} from 'react'
import {recentChange,series,type Unit} from '../../lib/training/trends'
import {topicNames,topics,type Review,type Study,type Topic} from '../../lib/mahjong/study'
import {RateChart} from '../RateChart'

const units:Record<Unit,string>={single:'1回ずつ',five:'5回',day:'日',week:'週',month:'月'}
function changeText(metric:string,sample:ReturnType<typeof recentChange>){
  if(!sample)return
  const {size,then,now,change}=sample
  return <p>{metric}　{then}% → {now}%（{change===0?'変化なし':Math.abs(change)+'ポイント'+(change>0?'改善':'悪化')}）
    <small>直近{size}件とその前の{size}件を比較</small></p>
}

type Props={reviews:Review[];data:Study;start?:Topic;train:(topic:Topic)=>void}
export function Trends({reviews,data,start,train}:Props){
  const [unit,group]=useState<Unit>('single')
  const [topic,select]=useState<Topic|''>(start??'')
  const [include,toggle]=useState(false)
  const games=reviews.filter(r=>r.total).map(r=>({at:r.at,total:r.total,extra:0,
    hit:r.problems.filter(p=>!topic||topic===p.topic).length}))
  const practice=data.attempts.filter(a=>!topic||topic===a.topic).map(a=>({
    at:a.at,total:1,hit:Number(a.outcome==='solo'),extra:Number(a.outcome==='hint')
  }))
  return <div className="mj-trends">
    <div className="mj-prompt mj-scope">
      <select aria-label="分析するテーマ" value={topic} onChange={e=>select(e.target.value as Topic|'')}>
        <option value="">すべてのテーマ</option>
        {topics.map(t=><option key={t} value={t}>{topicNames[t]}</option>)}
      </select>
      {topic&&<button className="link" onClick={()=>train(topic)}>重点練習</button>}
    </div>
    <div className="trend-units">
      {(Object.keys(units) as Unit[]).map(u=><button key={u} aria-pressed={u===unit} onClick={()=>group(u)}>{units[u]}</button>)}
    </div>
    <RateChart key={'g'+topic} metric="games" points={series(games,unit)} unit={unit} include={false}/>
    {changeText('悪手率',recentChange(games,'games'))}
    <RateChart key={'p'+topic} metric="practice" points={series(practice,unit)} unit={unit} include={include} toggle={()=>toggle(!include)}/>
    {changeText(include?'正解率':'自力正解率',recentChange(practice,'practice',include))}
    <small>悪手率は選択肢のある打牌のうち、分析で改善候補が見つかった手の割合です。正解率には各問題を開いた後の最初の回答を使います。</small>
  </div>
}
