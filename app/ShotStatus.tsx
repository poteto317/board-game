import {ArrowUpFromDot,Crosshair,Hand,MoveHorizontal,Pointer} from 'lucide-react'

type Props={
  active:boolean
  message:string
  ready?:number
  bowling?:boolean
  holding:boolean
  cancel?:boolean
  moving?:boolean
  placing?:boolean
}

/** Keep the live message stable while power changes on every pointermove. */
export function ShotStatus({active,message,ready,holding,cancel,moving,placing,bowling}:Props){
  const Icon=ready?Crosshair:moving||placing?MoveHorizontal:holding?Hand:Pointer
  let label=message
  if(ready)label=bowling?'離すと投げる':'離すと打つ'
  else if(moving)label='立ち位置を調整中'
  else if(holding&&!placing)label=cancel?'離してキャンセル':'長く動かすほど強く'
  return <div className={'mm-status shot-status'+(ready?' ready':'')}>
    {active&&<span className="shot-symbol" aria-hidden="true"><Icon size={18}/>
      {!holding&&!placing&&<ArrowUpFromDot size={12}/>}
    </span>}
    <span role="status" aria-atomic="true">{label}</span>
    {!!ready&&<><b aria-hidden="true">{ready}</b><small>指を戻すと取消</small></>}
  </div>
}
