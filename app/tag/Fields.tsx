import {Check,Map,Timer} from 'lucide-react'
import {actors,actorIds,courses,courseIds,seconds,type ActorId,type Options} from '../../lib/tag/catalog'
import {ActorArt,MapArt} from './Art'

const metrics=[['speed','最高速'],['accel','加速'],['turn','小回り'],['stamina','スタミナ']] as const
const scale=metrics.map(([field])=>Math.max(...actorIds.map(id=>actors[id][field])))

export function Characters({actor,choose,disabled}:{actor:ActorId;choose:(id:ActorId)=>void;disabled?:boolean}){
  const selected=actors[actor]
  return <section className="tg-characters">
    <h3>あなたのキャラ</h3>
    <div className="tg-portraits" role="group" aria-label="キャラを選ぶ">
      {actorIds.map(id=><button key={id} className="tg-actor" data-actor={id} aria-pressed={id===actor}
        disabled={disabled} onClick={()=>choose(id)}>
        <ActorArt id={id}/><span>{actors[id].name}</span>{actor===id&&<Check size={15} strokeWidth={3}/>}
      </button>)}
    </div>
    <div className="tg-detail" aria-live="polite">
      <p className="tg-trait">{selected.trait}</p>
      <div className="tg-stats">
        {metrics.map(([field,name],i)=><label key={field}>{name}
          <meter min={0} max={scale[i]} value={selected[field]} aria-label={name}/>
        </label>)}
      </div>
    </div>
  </section>
}

export function Courses({options,change,disabled}:{options:Options;change?:(o:Options)=>void;disabled?:boolean}){
  const selected=courses[options.course]
  return <section className="tg-courses">
    <h3><Map size={17}/>マップ{!change&&'・主催者が設定'}</h3>
    {change?<div className="tg-maps" role="group" aria-label="マップを選ぶ">
      {courseIds.map(id=><button key={id} className="tg-map" data-course={id} aria-pressed={options.course===id}
        disabled={disabled} onClick={()=>change({...options,course:id})}>
        <MapArt id={id}/><span>{courses[id].name}</span>
        {options.course===id&&<Check size={15} strokeWidth={3}/>}
      </button>)}
    </div>:<div className="tg-current-map">
      <MapArt id={options.course}/>
      <strong>{selected.name}<small><Timer size={15}/>{options.seconds}秒</small></strong>
    </div>}
    <p className="tg-map-tip" aria-live="polite">{selected.tip}<br/>
      <b>おすすめ</b> {selected.best.map(id=>actors[id].name).join('・')}
    </p>
  </section>
}

export function Duration({options,change,disabled}:{options:Options;change:(o:Options)=>void;disabled?:boolean}){
  return <div className="tg-time">
    <h3>制限時間</h3>
    <div className="tg-tabs" role="group" aria-label="制限時間">
      {seconds.map(n=><button key={n} disabled={disabled} aria-pressed={options.seconds===n}
        onClick={()=>change({...options,seconds:n})}>{n}秒</button>)}
    </div>
  </div>
}
