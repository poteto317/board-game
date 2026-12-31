import {ChartNoAxesColumn,ChevronRight} from 'lucide-react'
import {frames,marks,nextThrow,total,totals} from '../../lib/bowling/score'

type Props={rolls:number[][];names:string[];turn:number;over:boolean;inspect?:()=>void}

export function Scorecard({rolls,names,turn,over,inspect}:Props){
  const compact=!!inspect&&names.length>=3
  return <div className={'bw-card count-'+names.length}>
    {names.map((name,player)=>{
      if(compact&&player!==turn)return null
      const list=frames(rolls[player]),running=totals(rolls[player]),score=total(rolls[player])
      const next=!over&&turn===player?nextThrow(rolls[player]):null
      return <table key={player} className={next?'current':''} aria-label={name+'の得点 '+score+'点'}>
        <caption><div><span title={name}>{name}</span>
          {next&&<strong>{next.frame}フレーム · {next.ball}投目</strong>}
          <span><b>{score}</b> 点</span>
        </div></caption>
        <thead><tr>{running.map((_,i)=><th key={i} scope="col" aria-current={next?.frame===i+1?'step':undefined}>{i+1}</th>)}</tr></thead>
        <tbody>
          <tr>{running.map((_,i)=><td key={i} data-frame={i+1} className={next?.frame===i+1?'now':''}>
            {list[i]?marks(list[i],i).join(' '):''}
          </td>)}</tr>
          <tr className="bw-total">{running.map((sum,i)=><td className={next?.frame===i+1?'now':''} key={i}>{sum??''}</td>)}</tr>
        </tbody>
      </table>
    })}
    {inspect&&<button className="bw-other" onClick={inspect} aria-label={names.length===1?'スコア詳細を見る':'全員のスコアを見る'}>
      <ChartNoAxesColumn size={18}/>
      <span className="bw-detail-label">スコア詳細</span>
      {compact&&names.map((name,i)=>i!==turn&&<span key={i}>{name} <b>{total(rolls[i])}</b>点</span>)}
      <ChevronRight size={16}/>
    </button>}
  </div>
}
