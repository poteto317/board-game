import {useId,useState} from 'react'
import {Check,Target,PenLine} from 'lucide-react'
import {rate,hits,improvement,type Metric,type Point,type Unit} from '../lib/training/trends'

const windowSize=7
const pad=(n:number)=>String(n).padStart(2,'0')
function date(at:number,year=true){
  const d=new Date(at)
  return (year?d.getFullYear()+'/':'')+(d.getMonth()+1)+'/'+d.getDate()
}
function label(p:Point,unit:Unit,game:boolean,short=false){
  const noun=game?'局':'回'
  if(unit==='month'){
    const d=new Date(p.start)
    return d.getFullYear()+'/'+(d.getMonth()+1)
  }
  if(unit==='week')return date(p.start,!short)+(short?'〜':'からの週')
  if(unit==='day')return date(p.start,!short)
  if(short)return p.last+noun+'目'
  if(p.first===p.last){
    const d=new Date(p.from)
    return p.first+noun+'目　'+date(p.from)+' '+pad(d.getHours())+':'+pad(d.getMinutes())
  }
  return p.first+'〜'+p.last+noun+'目　'+date(p.from)+(date(p.from)===date(p.to)?'':'〜'+date(p.to))
}

type Props={points:Point[];metric:Metric;unit:Unit;include:boolean;toggle?:()=>void}
export function RateChart({points,metric,unit,include,toggle}:Props){
  const game=metric==='games'
  const name=game?(include?'悪手・疑問手率':'悪手率'):(include?'正解率':'自力正解率')
  return <section className={'rate-card '+metric} aria-label={game?'対局の推移':'練習の推移'}>
    <div className="rate-heading">
      <h3>{game?<Target size={18}/>:<PenLine size={18}/>}{game?'対局':'練習'}の{name}</h3>
      {toggle&&!!points.length&&<button className="rate-switch" aria-pressed={include} onClick={toggle}>
        <span>{include&&<Check size={12} strokeWidth={3}/>}</span>{game?'疑問手も含む':'ヒント正解も含む'}
      </button>}
    </div>
    {points.length?<History key={unit+'-'+points.length} game={game} points={points} unit={unit} include={include}/>:
      <p className="rate-empty">{game?'自分の手がある対局を終えると、悪手の割合が表示されます。':
        '「次の一手」や重点練習に挑戦すると、ここに正解率が表示されます。'}</p>}
  </section>
}

type HistoryProps=Pick<Props,'unit'|'points'|'include'>&{game:boolean}
function History({points,unit,game,include}:HistoryProps){
  const latest=points.length-1
  const [end,setEnd]=useState(latest)
  const [selected,select]=useState(latest)
  const start=Math.max(0,end-windowSize+1)
  const visible=points.slice(start,end+1)
  const point=points[selected],prior=points[selected-1]
  const change=improvement(point,prior,game?'games':'practice',include)
  const amount=game?'手':'回'
  const direction=game?'低いほど良い':'高いほど良い'
  const denom=game?'自分の':'回答'
  const action=game?(include?'悪手・疑問手':'悪手'):(include?'正解':'自力正解')
  const period=!game||unit==='single'||unit==='five'?'':(point.last-point.first+1)+'局　'
  function page(older:boolean){
    const nextEnd=older?Math.max(windowSize-1,start):Math.min(latest,end+windowSize-1)
    setEnd(nextEnd)
    select(older?start-1:nextEnd)
  }
  return <>
    <div className="rate-readout" aria-live="polite" aria-atomic="true">
      <div className="rate-line">
        <strong className="rate-value">{rate(point,include)}<small>%</small></strong>
        <div className="rate-change">
          {change===null?<span>{points.length===1?'最初の記録':'比較の起点'}</span>:
            <b className={change>0?'improved':change<0?'declined':'steady'}>{change===0?'変化なし':
              Math.abs(change)+'ポイント'+(change>0?'改善':'悪化')}</b>}
          <small>{prior?'前の記録 '+rate(prior,include)+'%　':''}{direction}</small>
        </div>
      </div>
      <div className="rate-date"><span>{selected===latest?'最新':'選択中'}</span>{label(point,unit,game)}</div>
      <div className="rate-fraction">{period}{denom}{point.total}{amount}のうち{action} {hits(point,include)}{amount}</div>
    </div>
    <Line points={visible} full={points} unit={unit} game={game} include={include} active={selected-start}
      select={i=>select(start+i)}/>
    {points.length>windowSize&&<div className="rate-pager">
      <button disabled={start===0} onClick={()=>page(true)}>古い記録</button>
      <span>{start+1}〜{end+1} / {points.length}</span>
      <button disabled={end===latest} onClick={()=>page(false)}>新しい記録</button>
    </div>}
    {points.length===1&&<p className="trend-one">{unit==='single'?
      (game?'もう1局で変化を比較できます。':'もう1回の回答で変化を比較できます。'):
      'この区切りでは記録が1つです。「1回ずつ」でも確認できます。'}</p>}
  </>
}

type LineProps=HistoryProps&{active:number;full:Point[];select:(i:number)=>void}
function Line({points,unit,game,include,active,full,select}:LineProps){
  const uid='area'+useId().replace(/[^a-z0-9]/gi,'')
  const peak=full.reduce((v,p)=>Math.max(v,rate(p,include)),0)
  // Keep the same axis across history pages. Low mistake rates need room.
  const ceiling=game?([5,10,20,40,60,80].find(n=>n>=peak)??100):100
  const height=(p:Point)=>rate(p,include)/ceiling*100
  const x=(i:number)=>(i+.5)/points.length*100
  const last=points.length-1
  const ticks=last<3?points.map((_,i)=>i):last%2===0?[0,last/2,last]:[0,last]
  const path=points.map((p,i)=>(i?'L':'M')+x(i)+' '+(100-height(p))).join(' ')
  return <div className="trend-plot">
    <div className="trend-axis">
      {[ceiling,ceiling/2,0].map(n=><span key={n}>{n}%</span>)}
    </div>
    <div className="trend-canvas" role="group" aria-label="点を選んで内訳を表示">
      <div className="trend-grid" aria-hidden="true"/>
      {!!last&&<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={uid} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".3"/>
          <stop offset="100%" stopColor="currentColor" stopOpacity=".015"/>
        </linearGradient></defs>
        <path d={path+' L'+x(last)+' 100 L'+x(0)+' 100 Z'} fill={'url(#'+uid+')'}/>
        <path d={path} vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"/>
      </svg>}
      <div className="trend-points">
        {points.map((p,i)=><button key={p.first} type="button" aria-pressed={i===active}
          aria-label={label(p,unit,game)+'、'+rate(p,include)+'%'} onClick={()=>select(i)}>
          <i style={{bottom:height(p)+'%'}}/>
        </button>)}
      </div>
    </div>
    <div className="trend-ticks" aria-hidden="true">
      {ticks.map(i=><span key={i} style={{left:'clamp(1.8em, '+x(i)+'%, 100% - 1.8em)'}}>{label(points[i],unit,game,true)}</span>)}
    </div>
  </div>
}
