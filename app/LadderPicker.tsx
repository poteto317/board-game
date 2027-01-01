import {Minus,Plus} from 'lucide-react'
import type {CSSProperties} from 'react'
import {titles,type GameKind} from '../lib/game'
import {ladderOf} from '../lib/cpu/ladder'
import {levels,levelNames,type Strength} from '../lib/cpu/level'
import {Bot} from './LevelPicker'

export function LadderPicker({kind,cpu,choose}:{kind:GameKind;cpu:Strength;choose:(value:Strength)=>void}){
  const ladder=ladderOf(kind)!,max=ladder.size
  const rank=ladder.rank(cpu)
  if(rank===null)return <div className="rv-picker rv-control">
    <div className="rv-readout"><Bot level={cpu.level}/><b>{ladder.name(cpu)}</b></div>
    <p className="cpu-hint">以前の対戦相手です。そのまま対戦するか、現在のレベルから選び直せます。</p>
    <button className="sub" onClick={()=>choose(ladder.at(ladder.marks[cpu.level]))}>レベルを選び直す</button>
  </div>
  const shortcuts=[
    ...levels.map(level=>({level,name:levelNames[level],n:ladder.marks[level]})),
    {level:'master',name:'最強',n:max},
  ]
  const progress=(n:number)=>(n-1)/(max-1)*100+'%'
  const update=(value:number)=>choose(ladder.at(value))
  return <div className="rv-picker" role="group" aria-label={titles[kind]+'のCPUの強さ'}>
    <div className="rv-control">
      <div className="rv-step">
        <button className="rv-minus" aria-label="レベルを1下げる" disabled={rank===1} onClick={()=>update(rank-1)}><Minus size={22}/></button>
        <div className="rv-readout">
          <Bot level={cpu.level}/>
          <output aria-live="polite" aria-label="選択中のレベル"><span>Lv.</span>{rank}<small> / {max}</small></output>
        </div>
        <button className="rv-plus" aria-label="レベルを1上げる" disabled={rank===max} onClick={()=>update(rank+1)}><Plus size={22}/></button>
      </div>
      <input type="range" aria-label="CPUレベル" min={1} max={max} step={1} value={rank}
        aria-valuetext={'レベル'+rank} onChange={e=>update(e.currentTarget.valueAsNumber)}
        style={{'--rv-progress':progress(rank)} as CSSProperties}/>
      <div className="rv-scale" aria-hidden="true">
        {shortcuts.map(({level,n})=><span key={level} style={{left:progress(n)}}>{n}</span>)}
      </div>
    </div>
    <div className="rv-classic">強さの目安</div>
    <div className="levels" role="group" aria-label="強さの目安から選ぶ">
      {shortcuts.map(({level,name,n})=>
        <button key={level} className={'level '+level} aria-pressed={n===rank} onClick={()=>update(n)}>
          <span>{name}</span><small>Lv.{n}</small>
        </button>
      )}
    </div>
  </div>
}
