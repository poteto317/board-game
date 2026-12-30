import {frames,marks,nextThrow,total,totals} from '../../lib/bowling/score'

export function Scorecard({rolls,names,turn,over}:{rolls:number[][];names:string[];turn:number;over:boolean}){
  return <div className={'bw-card count-'+names.length}>
    {names.map((name,player)=>{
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
  </div>
}
