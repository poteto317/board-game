import {courses,height,width,type CourseId} from '../../lib/tag/catalog'
import {protection,type Match} from '../../lib/tag/match'
import {runner} from './animals'
import {box,oval,path,segment,spark,type Brush} from './ink'
import {landscape} from './landscape'
import {labelsFor} from './labels'

export const colors=['#46e5ff','#ffca45','#dd9bff','#79f385']
const layers=new WeakMap<Brush,{key:CourseId;bitmap:HTMLCanvasElement}>()
function backdrop(c:Brush,key:CourseId){
  let entry=layers.get(c)
  if(!entry||entry.key!==key){
    const bitmap=document.createElement('canvas')
    bitmap.width=width*2
    bitmap.height=height*2
    landscape(bitmap.getContext('2d')!,key)
    entry={key,bitmap}
    layers.set(c,entry)
  }
  c.drawImage(entry.bitmap,0,0,width,height)
}
function arc(c:Brush,x:number,y:number,r:number,color:string,w:number,amount=1){
  c.beginPath()
  c.arc(x,y,r,-Math.PI/2,Math.PI*2*amount-Math.PI/2)
  c.strokeStyle=color;c.lineWidth=w;c.stroke()
}
function label(c:Brush,text:string,x:number,y:number,w:number,fill:string,ink:string){
  box(c,x-w/2-2,y-19,w+4,41,14,'#182038')
  box(c,x-w/2,y-17,w,34,12,fill)
  c.font='bold 26px "Yu Gothic UI",sans-serif'
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle=ink
  c.fillText(text,x,y+1,w-6)
}

function animal(c:Brush,m:Match,i:number,seat:number,time:number){
  const r=m.runners[i],it=i===m.it,mine=i===seat
  const {x,y}=r,t=time*.001
  const stride=r.speed>8?Math.sin(t*19+i):0
  const facing=r.speed>5?Math.cos(r.angle):x<width/2?0.25:-0.25
  const color=colors[i]
  if(r.dash){
    c.save();c.translate(x,y);c.rotate(r.angle)
    for(const v of [-17,-4,12]){
      const d=54+Math.sin(t*25+v)*12
      segment(c,-d,v,-12,v,8,color+'c7')
      segment(c,-d+9,v,-15,v,3.6,'#fff')
    }
    c.restore()
  }
  oval(c,x,y+10,32,22,'#102a4343')
  const pit=r.stuck&&courses[m.options.course].traps[r.trap].kind==='pit'
  if(it){
    arc(c,x,y,36,'#821d42',9)
    arc(c,x,y,36,'#ff395d',6)
    if(m.lock){
      arc(c,x,y,42,'#fff6c4',5,m.lock/protection)
      if(time&&m.lock>19)arc(c,x,y,41+(protection-m.lock)*1.6,'#fff4baa0',4)
    }
  }
  if(mine)arc(c,x,y,31,'#fff',8)
  arc(c,x,y,29,'#24344a',6)
  arc(c,x,y,29,color,4)
  runner(c,r.actor,x,y+7+(pit?5:0),pit?43:59,facing,stride,
    r.stuck>0||!!time&&(t+i*.65)%3.3<.095,it?'#ff3356':color)
  if(r.stuck){
    arc(c,x,y,33,'#fff6ae',6,r.stuck/(pit?42:27))
    for(let j=0;j<3;j++){
      const w=t*5+j*Math.PI*2/3
      spark(c,x+Math.cos(w)*26,y-24+Math.sin(w)*11,10,'#fff8a2')
    }
  }else if(r.speed>3){
    c.save()
    c.translate(x,y);c.rotate(r.angle);c.translate(37,0)
    path(c,'M11 0L-2 -8L-2 8Z',mine?'#ffffff':color,'#213448',2)
    c.restore()
  }
}

export function paint(c:Brush,m:Match,seat:number,time:number,reduce:boolean){
  const t=reduce?0:time
  c.save()
  c.scale(c.canvas.width/width,c.canvas.height/height)
  c.lineJoin=c.lineCap='round'
  backdrop(c,m.options.course)
  const order=m.runners.map((_,i)=>i).sort((a,b)=>Number(a===seat)-Number(b===seat)||m.runners[a].y-m.runners[b].y)
  for(const i of order)animal(c,m,i,seat,t)
  // Place labels last so a runner crossing another runner cannot hide the
  // current tag. The local and tag labels have priority over remote numbers.
  for(const i of order){
    const {x,y}=m.runners[i]
    const u=Math.min(width-30,Math.max(30,x+(x>width-72?-29:29)))
    label(c,String(i+1),u,y>height-64?y-23:y+24,31,colors[i],'#142337')
  }
  for(const {x,y,w,title,it} of labelsFor(m,seat)){
    if(it){
      for(const sign of [-1,1]){
        c.save();c.translate(x+sign*(w/2-5),y-11);c.scale(sign,1)
        path(c,'M-10 1L4 -17L8 1Z','#ffe75f','#812441',2.7)
        c.restore()
      }
    }
    label(c,title,x,y,w,it?'#e62249':'#f6ffff',it?'#fff':'#10293e')
  }
  c.restore()
}
