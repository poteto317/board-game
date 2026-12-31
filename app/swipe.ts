type Point={x:number;y:number}

// Positions are in the unrotated SVG viewBox. Displacements and the visible
// length of the playing surface are in CSS pixels, independent of zoom and DPR.
export type Stroke={from:Point;to:Point;dx:number;dy:number;span:number;tap:boolean}

/** Zero means not armed. A held finger can aim without losing power. */
export function powerFor(distance:number,span:number){
  const threshold=Math.max(14,Math.min(22,span*.03))
  const full=Math.max(72,Math.min(220,span/3))
  if(distance<threshold)return 0
  return Math.min(100,1+Math.round((distance-threshold)*99/(full-threshold)))
}
