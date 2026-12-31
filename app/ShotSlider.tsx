import type {CSSProperties} from 'react'
import {Gauge,Spline} from 'lucide-react'

type Props={
  curve?:boolean
  value:number
  disabled:boolean
  onChange:(value:number)=>void
}

export function ShotSlider({curve=false,value,disabled,onChange}:Props){
  const label=curve?'曲がり':'強さ'
  const min=curve?-100:1
  const amount=curve?(value===0?'直進':(value<0?'左 ':'右 ')+Math.abs(value)):String(value)
  const end=(value-min)/(100-min)*100
  const start=curve?50:0
  const style={'--from':Math.min(start,end)+'%','--to':Math.max(start,end)+'%'} as CSSProperties
  return <label className="shot-slider">
    <span>{curve?<Spline size={15} aria-hidden="true"/>:<Gauge size={16} aria-hidden="true"/>}{label}<b aria-hidden="true">{amount}</b></span>
    <input type="range" min={min} max="100" step={curve?5:1} value={value} disabled={disabled}
      style={style} aria-label={label} aria-valuetext={curve?amount:undefined}
      onChange={e=>onChange(Number(e.target.value))}/>
  </label>
}
