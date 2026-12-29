export type Brush=CanvasRenderingContext2D
export type Ink=string|CanvasGradient
const paths=new Map<string,Path2D>()
export function path(c:Brush,definition:string,fill:Ink,outline?:Ink,line=2){
  let p=paths.get(definition)
  if(!p){
    p=new Path2D(definition)
    paths.set(definition,p)
  }
  c.fillStyle=fill
  c.fill(p)
  if(outline){c.strokeStyle=outline;c.lineWidth=line;c.stroke(p)}
}
export function oval(c:Brush,x:number,y:number,w:number,h:number,fill:Ink,angle=0){
  c.beginPath()
  c.ellipse(x,y,w,h,angle,0,Math.PI*2)
  c.fillStyle=fill
  c.fill()
}
// arcTo works on older WebViews too. Leave the path available for
// the field clip and the dashed outer lane.
export function rounded(c:Brush,x:number,y:number,w:number,h:number,radius:number){
  const r=Math.min(radius,w/2,h/2)
  c.moveTo(x+r,y)
  c.arcTo(x+w,y,x+w,y+h,r)
  c.arcTo(x+w,y+h,x,y+h,r)
  c.arcTo(x,y+h,x,y,r)
  c.arcTo(x,y,x+w,y,r)
  c.closePath()
}
export function box(c:Brush,x:number,y:number,w:number,h:number,r:number,fill:Ink){
  c.beginPath()
  rounded(c,x,y,w,h,r)
  c.fillStyle=fill
  c.fill()
}
export function blend(c:Brush,from:number,to:number,...tones:string[]){
  const grad=c.createLinearGradient(0,from,0,to)
  tones.forEach((t,i)=>grad.addColorStop(i/(tones.length-1),t))
  return grad
}
export function light(c:Brush,x:number,y:number,r:number,inner:string,outer:string){
  const grad=c.createRadialGradient(x,y,0,x,y,r)
  grad.addColorStop(0,inner)
  grad.addColorStop(1,outer)
  return grad
}
export function spark(c:Brush,x:number,y:number,r:number,fill:string){
  c.save()
  c.translate(x,y)
  c.scale(r,r)
  path(c,'M0 -1Q.11 -.1 .88 0Q.08 .13 0 1Q-.11 .12 -.88 0Q-.11 -.12 0 -1Z',fill)
  c.restore()
}
export function segment(c:Brush,x:number,y:number,u:number,v:number,w:number,color:Ink){
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
  c.lineWidth=w
  c.strokeStyle=color
  c.stroke()
}
