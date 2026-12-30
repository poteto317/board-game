import {frames,marks,total,totals} from '../../lib/bowling/score'

export function Scorecard({rolls,names,turn,over}:{rolls:number[][];names:string[];turn:number;over:boolean}){
  return <div className={'bw-card count-'+names.length}>
    {names.map((name,player)=>{
      const list=frames(rolls[player]),running=totals(rolls[player])
      const current=!over&&turn===player
      return <table key={player} className={current?'current':''} aria-label={name+'の得点 '+total(rolls[player])+'点'}>
        <caption><span>{name}</span><b>{total(rolls[player])}</b></caption>
        <tbody>
          <tr>{running.map((_,i)=><td key={i} data-frame={i+1}>{list[i]?marks(list[i],i).join(' '):''}</td>)}</tr>
          <tr className="bw-total">{running.map((sum,i)=><td key={i}>{sum??''}</td>)}</tr>
        </tbody>
      </table>
    })}
  </div>
}
