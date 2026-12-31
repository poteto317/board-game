import {lane,spots} from '../../lib/bowling/physics'

/** An overhead view makes a split legible even when the back row is occluded. */
export function PinMap({pins}:{pins:boolean[]}){
  return <div className="bw-map">
    <svg viewBox="-26 -6 52 44" aria-hidden="true">
      {spots.map((p,i)=><g key={i} transform={'translate('+p.x+' '+(31-(p.y-lane.head))+')'}>
        <circle r="4.9" fill={pins[i]?'#ffefd0':'#17152f'} stroke={pins[i]?'#fffbef':'#595779'} strokeWidth=".45"/>
        {pins[i]&&<text fontSize="5.8" fontWeight="850" textAnchor="middle" fill="#372142" y="2.1">{i+1}</text>}
      </g>)}
    </svg>
    <div>残りピン<span><b>{pins.filter(Boolean).length}</b> 本</span></div>
  </div>
}
