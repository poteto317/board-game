import {courses,height,width} from '../../lib/tag/catalog.ts'
import type {Match} from '../../lib/tag/match.ts'

export function labelsFor(m:Match,seat:number){
  const labels:{x:number;y:number;w:number;title:string;it:boolean}[]=[]
  for(const i of seat<0||seat===m.it?[m.it]:[m.it,seat]){
    const r=m.runners[i],it=i===m.it
    const title=it?i===seat?'あなた・鬼':'鬼':'あなた'
    const w=title.length*26+13
    const top=r.y-68,bottom=r.y+66
    const clear=(x:number,y:number)=>!m.runners.some(other=>other!==r&&Math.abs(other.x-x)<w/2+24&&Math.abs(other.y-y)<46)
      &&!courses[m.options.course].traps.some(t=>Math.abs(t.x-x)<w/2+t.r&&Math.abs(t.y-y)<t.r+15)
    let x=Math.min(width-w/2-5,Math.max(w/2+5,r.x))
    const first=labels[0]
    const space=first?(w+first.w)/2+10:0
    const open=(y:number)=>y>=32&&y<=height-25&&
      (!first||Math.abs(first.y-y)>=54||Math.abs(first.x-x)>=space)
    let y=top
    if(open(bottom)&&(!open(top)||!clear(x,top)&&clear(x,bottom)))y=bottom
    else if(!open(top)){
      // Both players at the same edge, with only one vertical slot. Keep
      // the tag at its anchor and shift the other caption to its nearer side.
      y=top<32?bottom:top
      const left=first.x-space,right=first.x+space
      const canLeft=left>=w/2+5,canRight=right<=width-w/2-5
      const preferLeft=clear(left,y)===clear(right,y)?r.x<first.x:clear(left,y)
      x=canLeft&&(!canRight||preferLeft)?left:right
    }
    labels.push({x,y,w,title,it})
  }
  return labels
}
