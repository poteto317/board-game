import {H,W,padR,puckR,type Field,type Hit,type Point} from '../../lib/hockey/physics'
import {blue,red,border,drawRink,circle} from './rink'

type Pen=CanvasRenderingContext2D
type Spark=Point&{age:number;color:string}
const fullW=W+2*border,fullH=H+2*border

function layer(width:number,height:number){
  const buffer=document.createElement('canvas')
  buffer.width=width;buffer.height=height
  return buffer.getContext('2d')!
}

function disc(r:number,palette:string[],knob:boolean){
  const c=layer(256,256)
  c.translate(128,128);c.scale(64/r,64/r)
  const [light,top,mid,low,shade]=palette
  const ring=(radius:number,y:number,paint:string|CanvasGradient)=>{
    circle(c,0,y,r*radius)
    c.fillStyle=paint;c.fill()
  }
  const metal=c.createLinearGradient(-r,-r*.65,r,r*.85)
  ;[mid,light,mid,shade,low,top].forEach((color,i)=>metal.addColorStop(i/5,color))
  const cap=c.createRadialGradient(-.25*r,-.36*r,.02*r,0,0,.91*r)
  cap.addColorStop(0,light);cap.addColorStop(.32,top)
  cap.addColorStop(.7,mid);cap.addColorStop(1,low)
  c.shadowColor='#020514ee';c.shadowBlur=16;c.shadowOffsetY=10
  ring(1.04,3,shade)
  c.shadowOffsetY=0;c.shadowColor=mid;c.shadowBlur=22
  ring(1,0,metal)
  c.shadowBlur=0
  ring(.95,0,shade)
  ring(.91,-1,cap)
  ring(.83,-1,metal)
  ring(.77,-1,cap)
  if(knob){
    ring(.7,-1,low)
    ring(.63,0,mid)
    ring(.56,0,shade)
    ring(.54,-2,metal)
    ring(.5,-5,cap)
    ring(.42,-5,mid)
    const shine=c.createLinearGradient(-8,-20,4,8)
    shine.addColorStop(0,light);shine.addColorStop(.48,top);shine.addColorStop(1,mid)
    ring(.396,-5,shine)
    c.beginPath();c.arc(0,-4,r*.45,3.4,5.06)
    c.lineCap='round';c.strokeStyle=light;c.lineWidth=1.85;c.stroke()
  }else{
    ring(.72,-1,'#fff9ae')
    ring(.61,-1,'#ffba22')
    ring(.47,-1,'#ffde53')
  }
  return c.canvas
}
const mark=(c:Pen,sprite:HTMLCanvasElement,p:Point,r:number)=>{
  c.drawImage(sprite,p.x-2*r,p.y-2*r,4*r,4*r)
}

function orient(c:Pen,wide:boolean){
  c.scale(c.canvas.width/(wide?fullH:fullW),c.canvas.height/(wide?fullW:fullH))
  c.translate(border,border)
  if(wide){c.translate(H,0);c.rotate(Math.PI/2)}
}

export function painter(el:HTMLCanvasElement){
  const c=el.getContext('2d')!
  const pads=[disc(padR,['#eeffff','#7efaff',blue,'#037ed7','#002e69'],true),
    disc(padR,['#fff3df','#ff9b97',red,'#bf144b','#5b0a32'],true)]
  const gold=disc(puckR,['#fffede','#ffed7d','#ffbb21','#e37100','#783008'],false)
  let surface:HTMLCanvasElement
  const sparks:Spark[]=[],trail:Point[]=[]
  function clear(){
    trail.length=0;sparks.length=0
  }
  function resize(width:number,height:number,wide:boolean){
    const scale=Math.min(width/(wide?fullH:fullW),height/(wide?fullW:fullH))
    const w=(wide?fullH:fullW)*scale,h=(wide?fullW:fullH)*scale
    const ratio=Math.min(window.devicePixelRatio||1,2.5,1800/Math.max(w,h))
    el.style.width=w+'px';el.style.height=h+'px'
    el.width=Math.round(w*ratio);el.height=Math.round(h*ratio)
    const base=layer(el.width,el.height)
    orient(base,wide)
    drawRink(base)
    surface=base.canvas
    orient(c,wide)
    clear()
  }
  const flash:Hit=(x,y,v,kind)=>{
    if(v>150&&sparks.length<8)sparks.push({x,y,age:0,color:kind==='pad'?'#fff8b1':y<H/2?red:blue})
  }
  function effects(p:Point,seconds:number){
    c.save()
    for(let i=sparks.length-1;i>=0;i--){
      const s=sparks[i]
      s.age+=seconds
      if(s.age>=.22){sparks.splice(i,1);continue}
      const k=s.age/.22
      c.globalAlpha=1-k
      circle(c,s.x,s.y,6+32*k)
      c.lineWidth=3-2*k;c.strokeStyle=s.color;c.stroke()
      c.fillStyle=s.color
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4+i,d=(j%2?46:61)*k+10
        circle(c,s.x+d*Math.cos(a),s.y+d*Math.sin(a),2.9-2*k);c.fill()
      }
    }
    c.lineCap='round'
    for(let i=1;i<trail.length;i++){
      const k=i/trail.length
      c.beginPath();c.moveTo(trail[i-1].x,trail[i-1].y);c.lineTo(trail[i].x,trail[i].y)
      c.strokeStyle='#ffc72f';c.lineWidth=25*k;c.globalAlpha=.38*k;c.stroke()
    }
    if(seconds>0){
      trail.push({x:p.x,y:p.y})
      if(trail.length>8)trail.shift()
    }
    c.restore()
  }
  function draw(f:Field,seconds:number,motion:boolean,overlay?:(c:Pen)=>void){
    c.save();c.resetTransform();c.drawImage(surface,0,0);c.restore()
    const p=f.puck
    if(motion)effects(p,seconds)
    else clear()
    mark(c,pads[0],f.pads[0],padR)
    if(!f.solo)mark(c,pads[1],f.pads[1],padR)
    mark(c,gold,p,puckR)
    overlay?.(c)
  }
  return {resize,flash,draw,clear}
}
