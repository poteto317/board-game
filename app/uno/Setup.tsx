import {UsersRound} from 'lucide-react'
import type {Options} from '../../lib/uno/room'
import {LevelPicker} from '../LevelPicker'

export type SetupMode='cpu'|'shared'|'room'|'friend'
const seats=[2,3,4] as const

export function normalizeUnoOptions(count:2|3|4,people:number,level:Options['level']):Options{
  return {count,people,level:count-people>0?level:'normal'}
}

export function UnoFields({mode,settings,change,disabled=false}:{
  mode:SetupMode;settings:Options;change:(next:Options)=>void;disabled?:boolean
}){
  const {count,people,level}=settings
  const bots=count-people
  return <div className="uno-form solo-setup">
    <fieldset disabled={disabled}><legend>卓の人数</legend>
      <div className="uno-options">{seats.map(n=>
        <button type="button" key={n} aria-pressed={n===count}
          onClick={()=>{
            const nextPeople=mode==='friend'?2:mode==='cpu'?1:Math.min(people,n)
            change(normalizeUnoOptions(n,nextPeople,level))
          }}>{n}人</button>
      )}</div>
    </fieldset>
    {(mode==='room'||mode==='shared')&&<fieldset disabled={disabled}><legend>{mode==='room'?'接続する人数（自分を含む）':'この端末で遊ぶ人数'}</legend>
      <div className="uno-options">{Array.from({length:count-1},(_,i)=>i+2).map(n=>
        <button type="button" key={n} aria-label={n+(mode==='room'?'人で接続':'人で操作')} aria-pressed={n===people}
          onClick={()=>change(normalizeUnoOptions(count,n,level))}>{n}人</button>
      )}</div>
    </fieldset>}
    <p className="uno-summary-line"><UsersRound size={17}/>
      {mode==='cpu'?'あなた':mode==='friend'?'あなたとフレンド':people+'人で参加'}
      {bots>0?' ＋ CPU '+bots+'人':'・CPUなし'}
    </p>
    {bots>0&&<fieldset disabled={disabled}><legend>CPUの強さ</legend>
      <LevelPicker level={level} choose={v=>change({...settings,level:v})}/>
    </fieldset>}
  </div>
}
