import {Check} from 'lucide-react'
import {levelNames,levels,type Level} from '../lib/cpu/level'

export function Bot({level='normal'}:{level?:Level}){
  return <svg aria-hidden="true" className={'bot '+level} viewBox="0 0 64 54" fill="none">
    <g fill="currentColor">
      <path d="M30 13V5h4v8z"/><circle cx="32" cy="5.5" r="4.4"/>
      <rect x="1" y="23" width="11" height="18" rx="5"/>
      <rect x="52" y="23" width="11" height="18" rx="5"/>
      <rect x="7" y="11" width="50" height="40" rx="14"/>
    </g>
    <path d="M9 43q3 8 12 8h22q9 0 12-8-4 4-12 4H21q-8 0-12-4" fill="#252144" opacity=".24"/>
    <path d="M16 16q2-2 8-2h8" stroke="white" strokeWidth="2" opacity=".6" strokeLinecap="round"/>
    <rect x="12" y="19" width="40" height="24" rx="10" fill="#24213d"/>
    <g stroke="currentColor" strokeWidth="4.5" strokeLinecap="round">
      {level==='easy'?<path d="M19 32q4-8 8 0m10 0q4-8 8 0"/>:
        level==='hard'?<path d="m19 27 8 5m10 0 8-5"/>:<path d="M23 27v6m18-6v6"/>}
    </g>
    <path d={level==='hard'?'M29 36h6':'M29 35q3 4 6 0'} stroke="white" strokeWidth="2" strokeLinecap="round"/>
  </svg>
}

export function LevelPicker({level,choose}:{level:Level;choose:(level:Level)=>void}){
  return <div className="levels" role="group" aria-label="CPUの強さ">
    {levels.map(l=><button key={l} className={'level '+l} aria-pressed={level===l} onClick={()=>choose(l)}>
      <Bot level={l}/>{levelNames[l]}{level===l&&<Check size={16} strokeWidth={3} aria-hidden="true"/>}
    </button>)}
  </div>
}
