import {courses,edge,height,width,type CourseId,type Trap,type Wall} from '../../lib/tag/catalog'
import {blend,box,light,oval,rounded,segment,spark,type Brush} from './ink'

const palettes={
  meadow:['#188faf','#47d4cf','#c8f07b','#77d681','#3e9a5f','#fff3a9'],
  woods:['#13697a','#38c2af','#8bdd96','#4cbba1','#1f8267','#caff9d'],
  ruins:['#974354','#ff9882','#ffcf81','#f08b59','#ac4c4e','#fff1b9'],
  coast:['#142359','#2269aa','#477ca8','#315583','#192e59','#72eee3']
}
function noise(){
  let state=4837
  return ()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
}

function flower(c:Brush,x:number,y:number,s:number,color:string){
  for(let i=0;i<5;i++)oval(c,x+Math.cos(i*1.257)*s,y+Math.sin(i*1.257)*s,s*.83,s*.83,color)
  oval(c,x,y,s*.72,s*.72,'#ffb342')
}

function turf(c:Brush,key:CourseId){
  const [water,wave,top,low,shade,lightColor]=palettes[key]
  const rand=noise(),w=width-2*edge,h=height-2*edge
  const coast=key==='coast'
  c.fillStyle=blend(c,0,height,wave,water)
  c.fillRect(0,0,width,height)
  c.lineCap='round'
  for(let i=0;i<550;i++){
    const x=rand()*width,y=rand()*height
    if(x>70&&x<830&&y>70&&y<650)continue
    if(i%13===0)spark(c,x,y,rand()*7+3,'#faffffc4')
    else oval(c,x,y,3+rand()*22,1+rand()*4,i%2?'#bffaf855':'#02546f29')
  }
  box(c,edge-11,edge-9,w+22,h+29,58,'#e3ffffae')
  box(c,edge-7,edge-6,w+14,h+21,53,shade)
  box(c,edge-7,edge-6,w+14,h+12,53,lightColor)
  box(c,edge-2,edge-2,w+4,h+4,48,shade)
  box(c,edge,edge,w,h,47,blend(c,edge,height-edge,top,low))
  c.save()
  c.clip()
  for(let y=0;y<height;y+=60)for(let x=0;x<width;x+=60){
    if((x+y)%120===0){
      c.fillStyle=coast?'#0d285c14':'#ffffff12'
      c.fillRect(x,y,60,60)
    }
  }
  // Lighter racing lines make shortcuts and the open sprint lanes visible.
  c.lineJoin='round'
  c.strokeStyle=coast?'#55e8da26':'#fff7b53e'
  c.lineWidth=74
  c.beginPath()
  if(key==='meadow'){
    for(const y of [108,361,611]){c.moveTo(74,y);c.lineTo(826,y)}
  }else if(key==='coast'){
    rounded(c,103,100,694,520,84)
  }else if(key==='woods'){
    c.moveTo(78,105)
    for(const [x,y] of [[343,105],[343,296],[537,296],[537,106],[795,106],[795,600],[535,600],[535,326],[293,326],[293,607],[90,607]])c.lineTo(x,y)
  }else{
    c.moveTo(95,361);c.lineTo(808,361)
    c.moveTo(310,84);c.lineTo(310,259);c.lineTo(605,443);c.lineTo(605,610)
  }
  c.stroke()
  if(coast){
    c.lineWidth=2
    c.setLineDash([14,24])
    c.strokeStyle='#a3f9fc61'
    c.stroke()
    c.setLineDash([])
  }
  for(let n=0;n<520;n++){
    const x=rand()*width,y=rand()*height
    if(coast&&n%6===0)spark(c,x,y,rand()*4+2,'#e3ffff75')
    else if(n%4===0&&key!=='ruins'){
      segment(c,x,y,x-3,y-4,2.5,'#1a56632a')
      segment(c,x+2,y,x+4,y-5,2.5,'#1a56632a')
    }else oval(c,x,y,1+rand()*5,1+rand()*2,n%3?'#fffde741':'#49113414')
  }
  if(key==='meadow'){
    c.strokeStyle='#f9ffdf70'
    c.setLineDash([14,23]);c.lineWidth=4
    for(const y of [151,569])segment(c,84,y,815,y,3,'#fffdd598')
    c.setLineDash([])
  }
  c.restore()
  for(let i=0;i<24;i++){
    const x=68+i*33.5
    for(const y of [edge+3,height-edge-3]){
      if(i%6<4)continue
      if(coast)spark(c,x,y,rand()*5+7,'#ddfffd')
      else flower(c,x,y,2.7+rand()*3,i%3?'#fffce8':'#ffa4a4')
    }
  }
}
function hedge(c:Brush,w:Wall){
  const {x,y,w:a,h:b}=w
  box(c,x,y,a,b,14,'#195654')
  box(c,x+1,y,a-2,b-9,14,blend(c,y,y+b,'#b3ea53','#52be51','#228954'))
  const nx=Math.ceil(a/38),ny=Math.ceil(b/38)
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const u=x+(i+.5)*a/nx,v=y+(j+.5)*b/ny-5
    oval(c,u,v,19,18,light(c,u-5,v-8,24,(i+j)%2?'#c0ed51':'#92e25e','#29995c'))
    oval(c,u-4,v-6,4,7,'#e6ff966b',.74)
    oval(c,u+5,v+3,6,3,'#11635153',-.4)
  }
  flower(c,x+19,y+19,4.3,'#ffedc1')
}
function fence(c:Brush,w:Wall){
  const {x,y,w:a,h:b}=w
  box(c,x,y,a,b,10,'#874323')
  for(const v of [y+5,y+b-27]){
    box(c,x+3,v,a-6,20,6,blend(c,v,v+20,'#ffde88','#eea149','#c06b32'))
    segment(c,x+12,v+3,x+a-9,v+3,2,'#ffebb1')
    segment(c,x+a*.25,v+12,x+a*.58,v+12,3,'#b5602e55')
  }
  for(const u of [x+15,x+a/2,x+a-15]){
    box(c,u-13,y,26,b-3,5,'#8b4922')
    box(c,u-11,y-3,22,b-4,4,'#dc792d')
    box(c,u-10,y-4,20,12,4,'#ffdc83')
    for(const v of [y+16,y+b-18]){
      oval(c,u,v,4.4,4.5,'#90532b');oval(c,u,v-2,3,3,'#ffe3a6')
    }
  }
  flower(c,x+31,y+b-8,4,'#fff')
}
function stones(c:Brush,w:Wall,night:boolean){
  const {x,y,w:a,h:b}=w
  const dark=night?'#172746':'#783b49',shine=night?'#9ceff2':'#ffedb0'
  box(c,x,y,a,b,12,dark)
  const nx=Math.round(a/65),ny=Math.round(b/72)
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const u=x+i*a/nx,v=y+j*b/ny,p=a/nx,q=b/ny
    box(c,u+2,v+2,p-4,q-6,10,night?'#274074':'#b44e40')
    box(c,u+2,v-2,p-4,q-12,10,blend(c,v,v+q,...(night?['#7dc5de','#405c99']:['#ffcf81','#d57943'])))
    segment(c,u+14,v+2,u+p-14,v+2,4,shine)
    c.save()
    c.translate(u+p/2,v+q/2-7)
    c.rotate(Math.PI/4)
    box(c,-13,-13,26,26,3,night?'#244674':'#b06541')
    box(c,-9,-9,18,18,2,night?'#59e6ee':'#ffcc67')
    if(night)oval(c,0,0,42,42,light(c,0,0,42,'#77fff896','#6dffed00'))
    c.restore()
  }
}
export function hazard(c:Brush,t:Trap){
  const {x,y,r,kind}=t
  const web=kind==='web'
  c.save()
  c.translate(x,y)
  oval(c,0,4,r+6,r+5,'#31303e45')
  oval(c,0,0,r+5,r+5,web?'#593574':'#6e3531')
  c.lineCap='butt'
  c.beginPath()
  c.arc(0,0,r+1,0,Math.PI*2)
  c.setLineDash([8,7])
  c.strokeStyle=web?'#ffa5ff':'#ffd74d';c.lineWidth=7;c.stroke()
  c.setLineDash([])
  oval(c,0,0,r-2,r-2,web?blend(c,-r,r,'#9163ce','#4a2779'):blend(c,-r,r,'#502338','#151029','#321936'))
  if(web){
    for(let i=0;i<8;i++){
      c.rotate(Math.PI/4)
      segment(c,0,0,0,-r+1,2.5,'#ffe7ff')
      for(const d of [13,23]){
        c.beginPath();c.moveTo(0,-d);c.quadraticCurveTo(d*.29,-d*.64,d*.707,-d*.707)
        c.strokeStyle='#fff4ff';c.lineWidth=2.7;c.stroke()
      }
    }
    oval(c,0,0,5,5,'#fff')
  }else{
    c.lineJoin=c.lineCap='round'
    for(const v of [-6,6]){
      segment(c,-12,v-4,0,v+4,5,'#ffbf5f')
      segment(c,0,v+4,12,v-4,5,'#ffbf5f')
    }
  }
  c.restore()
}

export function landscape(c:Brush,key:CourseId){
  const course=courses[key]
  c.save()
  c.scale(c.canvas.width/width,c.canvas.height/height)
  turf(c,key)
  for(const w of course.walls)box(c,w.x-4,w.y+7,w.w+8,w.h+2,16,'#20304739')
  for(const w of course.walls){
    if(key==='meadow')fence(c,w)
    else if(key==='woods')hedge(c,w)
    else stones(c,w,key==='coast')
  }
  for(const t of course.traps)hazard(c,t)
  c.restore()
}
