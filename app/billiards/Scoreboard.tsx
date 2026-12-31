import {onTable,type Game} from '../../lib/billiards/game'
import {Ball} from './Art'

const groupNames={solid:'ソリッド',stripe:'ストライプ'}

function Remaining({game:g,ids}:{game:Game;ids:number[]}){
  return <svg className="bl-remaining" aria-hidden="true" viewBox={'0 0 '+(ids.length*28)+' 28'}>
    {ids.map((id,i)=><g key={id} transform={'translate('+(14+28*i)+' 14)'}>
      {g.balls[id]?<Ball id={id}/>:<circle r="10" fill="#031716" stroke="#ffffff33" strokeWidth="2"/>}
    </g>)}
  </svg>
}

export function Scoreboard({game:g,names}:{game:Game;names:string[]}){
  if(g.players===1)return <div className="mm-score count-1">
    <span>打数 <b>{g.shots}</b></span><span>反則 <b>{g.fouls}</b></span>
    <Remaining game={g} ids={[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15]}/>
    <span className="mm-left">残り <b>{g.balls.filter((b,i)=>b&&i).length}<small>球</small></b></span>
  </div>
  return <div className="mm-score count-2">{names.map((name,i)=>{
    const group=g.groups[i]
    const left=group?onTable(g.balls,group):null
    return <span key={i} className={g.turn===i?'current':''}>
      <span title={name}>{name}</span>
      {g.turn===i&&<strong>手番</strong>}
      <small>{group?groupNames[group]+(left?' 残り'+left:' 次は8番'):'グループ未定'}</small>
      {group&&<Remaining game={g} ids={group==='solid'?[1,2,3,4,5,6,7]:[9,10,11,12,13,14,15]}/>}
    </span>
  })}</div>
}
