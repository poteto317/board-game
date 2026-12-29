import type {Scene} from '../../lib/hockey/analysis'
import type {Pose} from '../../lib/hockey/tape'
import {padR,type Point} from '../../lib/hockey/physics'
import {blue,circle} from './rink'

type Pen=CanvasRenderingContext2D

function trace(c:Pen,poses:Pose[],where:(pose:Pose)=>Point,color:string){
  c.beginPath()
  for(const [i,pose] of poses.entries()){
    const {x,y}=where(pose)
    if(!i||pose.tick-poses[i-1].tick>2)c.moveTo(x,y)
    else c.lineTo(x,y)
  }
  c.strokeStyle='#021027cc';c.lineWidth=15;c.stroke()
  c.strokeStyle=color;c.lineWidth=7;c.stroke()
  c.fillStyle=color
  for(let i=0;i<poses.length;i+=4){
    const p=where(poses[i])
    circle(c,p.x,p.y,5.5)
    c.fill()
  }
}

function alternative(c:Pen,from:Point,to:Point,action:Scene['action']){
  const ink='#62ffb5'
  c.strokeStyle=ink;c.fillStyle='#3aff9b22'
  circle(c,to.x,to.y,padR)
  c.fill()
  c.lineWidth=6;c.setLineDash([13,10]);c.stroke()
  c.setLineDash([])
  c.fillStyle=ink
  const dx=to.x-from.x,dy=to.y-from.y,distance=Math.hypot(dx,dy)
  const short=distance<padR+6
  if(!short||action==='hold'){
    circle(c,to.x,to.y,6);c.fill()
  }
  if(action!=='move')return
  c.translate(from.x,from.y)
  c.rotate(Math.atan2(dy,dx))
  const tip=short?distance:distance-13
  if(tip>padR+18){
    c.beginPath();c.moveTo(padR,0);c.lineTo(tip-13,0)
    c.lineWidth=8;c.setLineDash([14,13]);c.stroke()
  }
  c.beginPath();c.moveTo(tip,0);c.lineTo(tip-20,-13);c.lineTo(tip-20,13)
  c.closePath()
  if(short){c.strokeStyle='#021027';c.lineWidth=5;c.stroke()}
  c.fill()
}

export function drawPaths(c:Pen,{poses,target,action}:Scene){
  c.save()
  c.lineCap='round'
  c.lineJoin='round'
  trace(c,poses,f=>f.field.puck,'#ffcd55')
  trace(c,poses,f=>f.field.pads[0],blue)
  const end=poses[poses.length-1].field.pads[0]
  c.strokeStyle=blue;c.lineWidth=4
  circle(c,end.x,end.y,padR);c.stroke()
  if(target)alternative(c,poses[0].field.pads[0],target,action)
  c.restore()
}
