import {H,W,goalHalf,padR,playerSpeed,puckR,type Point,type Side} from './physics.ts'
import {fps} from './sync.ts'
import {approachTicks,type Pose} from './tape.ts'
import type {Film} from './timeline.ts'

export type Scene={
  start:number
  end:number
  scorer:Side
  poses:Pose[]
  title:string
  actual:string
  advice:string
  action?:'move'|'hold'
  target?:Point
  deadline?:number
}
const center=W/2
const contact=padR+puckR
const lane=(x:number)=>Math.abs(x-center)<24?'中央':x<center?'左':'右'
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)
const pad=(p:Pose)=>p.field.pads[0]

function attack(poses:Pose[],course:string){
  const last=pad(poses[poses.length-1])
  const back=last.y>=H-200&&Math.abs(last.x-center)<goalHalf-padR&&
    poses.some(p=>pad(p).y<H-270)
  if(back)return {
    title:'前に出た後の戻り',
    actual:course+'青は前からゴール前の中央に戻れた。',
    advice:'この戻りを続けよう。中央にいると、左右どちらへの跳ね返りにも動き出しやすい。'
  }
  return {
    title:'得点のコース',
    actual:course+'その時、青は自陣の'+lane(last.x)+'にいた。',
    advice:'パックが相手側にある間に、青を自分のゴール前の中央へ。次の返球に備えよう。'
  }
}

// A low bank can pass too close to the end rail for the usual head-on
// block. Place the pad on the legal back line in front of a lateral shot,
// keeping the two discs exactly tangent at the observed point.
function guard(p:Point,q:Point){
  const room=H-padR-p.y
  if(room>=contact)return {x:p.x,y:p.y+contact}
  const dx=q.x-p.x
  if(room<=0||Math.abs(dx)<=q.y-p.y||dx*(center-p.x)<=0)return
  const x=p.x+Math.sign(dx)*Math.sqrt(contact**2-room**2)
  return {x,y:H-padR}
}

// Use the recorded approach. A last glance off the lip of the goal does
// not erase the line before it. Never project a trajectory past a bounce.
function intercept(poses:Pose[]){
  let horizontal=0
  for(let i=poses.length-2;i>0;i--){
    const here=poses[i],next=poses[i+1]
    const p=here.field.puck,q=next.field.puck,dx=q.x-p.x
    if(next.tick-here.tick>2||q.y<p.y||p.y<H-205)return
    if(p.y>=H-puckR)continue
    if(Math.abs(dx)>2){
      if(horizontal*dx<0)return
      horizontal=dx
    }
    const target=guard(p,q)
    if(!target||Math.abs(target.x-center)>goalHalf+padR||q.y===p.y)continue
    // The pad was already in contact or close to the proposed line. The
    // saved positions are insufficient to assign a positional mistake.
    if(distance(p,pad(here))<=contact+5||distance(target,pad(here))<padR)return
    const deadline=here.tick
    let first=i
    while(first>0&&deadline-poses[first-1].tick<=fps*.65&&poses[first].tick-poses[first-1].tick<=2)first--
    const before=poses[first]
    const available=(deadline-before.tick)/fps
    // Leave time to settle before the puck arrives, not merely before it scores.
    if(available<.22||distance(target,pad(before))>=playerSpeed*(available-.08))return
    return {first,here,deadline,target}
  }
}

function direction(from:Point,to:Point){
  const dx=to.x-from.x,dy=to.y-from.y
  const h=Math.abs(dx)<16?'':dx<0?'左':'右'
  const v=Math.abs(dy)<16?'':dy>0?'下':'上'
  return h+v
}

function defend(poses:Pose[],course:string){
  const stop=intercept(poses)
  if(!stop)return {
    first:0,title:'ゴール前の動きを確認',
    actual:course+'この記録だけでは、守る位置を一つに絞れない。',
    advice:'低速でパックの向きを確かめよう。青をゴール前の中央に置き、左右に小さく動かしてみよう。'
  }
  const {first,here,deadline,target}=stop
  const from=pad(poses[first]),end=pad(here)
  const open=lane(here.field.puck.x)
  const where='パックがゴール前の'+open+'を通った時、'
  const dx=end.x-from.x
  const advanced=end.y<target.y-padR*3
  const side=end.x<target.x?'左':'右'
  const position=advanced?'青は前に出ていて、後ろが空いた。':
    Math.abs(end.x-target.x)<padR?'青とパックの進路がずれていた。':
    Math.abs(dx)>padR&&Math.abs(end.x-target.x)>Math.abs(from.x-target.x)&&dx*(end.x-target.x)>0?'青は'+side+'へ動き、コースから離れた。':
    '青はコースの'+side+'側にいて、正面が空いた。'
  const move=direction(from,target)||'すぐそば'
  // Recommend staying only when the recorded approach crosses the pad there.
  const hold=distance(from,target)<padR*.65&&poses.some(p=>p.tick>=deadline&&distance(p.field.puck,from)<=contact)
  const action:Scene['action']=hold?'hold':'move'
  const advice=hold?'ここではパックを追わず、輪の位置を保って正面で待とう。':
    'ここで'+move+'の輪へ'+(target.y>from.y+padR?'戻り':'動き')+'、パックが来る前に'+open+'のコースをふさごう。'
  return {first,action,target:hold?{x:from.x,y:from.y}:target,deadline,title:hold?'守る位置をキープ':advanced?'追う前に守りを固める':'コースに先回り',
    actual:where+position,advice}
}

function review(frames:Pose[],index:number):Scene{
  const goal=frames[index],scorer=goal.scorer!,end=goal.tick
  let first=index-1
  while(first>0&&frames[first-1].phase==='play'&&end-frames[first-1].tick<=approachTicks)first--
  const rally=frames.slice(first,index+1)
  const course='パックが'+(scorer?'自分':'相手')+'のゴールの'+lane(goal.field.puck.x)+'に入った。'
  const {first:anchor,...detail}=scorer===0?{first:0,...attack(rally,course)}:defend(rally,course)
  const poses=rally.slice(anchor)
  return {start:poses[0].tick,end,scorer,poses,...detail}
}

export function analyze(film:Film):Scene[]{
  return film.goals.map(i=>review(film.frames,i))
}
