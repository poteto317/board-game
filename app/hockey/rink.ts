import {goalHalf,H,W} from '../../lib/hockey/physics'

export const border=28
export const blue='#25ddff',red='#ff4868'
type Pen=CanvasRenderingContext2D

export function circle(c:Pen,x:number,y:number,r:number){
  c.beginPath()
  c.arc(x,y,r,0,Math.PI*2)
}
function stroke(c:Pen,color:string,width:number){
  c.strokeStyle=color
  c.lineWidth=width
  c.stroke()
}
function line(c:Pen,x:number,y:number,u:number,v:number){
  c.beginPath()
  c.moveTo(x,y)
  c.lineTo(u,v)
}
function screw(c:Pen,x:number,y:number){
  circle(c,x,y,4.9)
  c.fillStyle='#05091b'
  c.fill()
  stroke(c,'#71809c',1)
  line(c,x-2,y+2,x+2,y-2)
  stroke(c,'#8794b0',1.2)
}

function half(c:Pen,color:string){
  const center=W/2,left=center-goalHalf,right=center+goalHalf
  c.save()
  const pool=c.createRadialGradient(center,0,0,center,0,440)
  pool.addColorStop(0,color+'34')
  pool.addColorStop(1,color+'00')
  c.fillStyle=pool;c.fillRect(0,0,W,H/2)
  // Goal arc, two face-off rings and the blue/red line.
  c.beginPath()
  c.arc(center,0,146,0,Math.PI)
  c.fillStyle=color+'0d';c.fill()
  stroke(c,color+'99',2.5)
  c.beginPath();c.arc(center,0,136,0,Math.PI)
  stroke(c,color+'55',1)
  line(c,0,284,W,284);stroke(c,color+'66',3)
  for(const x of [104,W-104]){
    circle(c,x,198,44);stroke(c,color+'47',2)
    circle(c,x,198,5);c.fillStyle=color+'66';c.fill()
    for(const sign of [-1,1]){
      line(c,x-7,198+sign*44,x+7,198+sign*44)
      stroke(c,color+'aa',4)
    }
  }
  // Recessed opening, with a light at the back and two goalposts.
  c.fillStyle='#030712'
  c.fillRect(left,-border,2*goalHalf,border+2)
  for(let x=left+8;x<right;x+=8){
    line(c,x,-24,x,-6);stroke(c,color+'43',1.5)
  }
  const gate=c.createLinearGradient(0,-border,0,6)
  gate.addColorStop(0,color+'99');gate.addColorStop(1,color+'00')
  c.fillStyle=gate;c.fillRect(left,-border,goalHalf*2,border+6)
  line(c,left,-24,right,-24);stroke(c,color,5);stroke(c,'#fffaff',1.6)
  line(c,left,0,right,0)
  c.setLineDash([6,6]);stroke(c,color+'99',1.6);c.setLineDash([])
  for(const sign of [1,-1]){
    c.save()
    if(sign===-1){c.translate(W,0);c.scale(-1,1)}
    c.lineJoin='round'
    c.beginPath()
    c.moveTo(left-4,-11);c.lineTo(4,-11);c.lineTo(-11,4);c.lineTo(-11,H/2)
    stroke(c,'#010819',14)
    stroke(c,color+'55',9)
    c.shadowColor=color;c.shadowBlur=14
    stroke(c,color,5)
    c.shadowBlur=0
    stroke(c,'#f1ffff',1.7)
    for(let y=24;y<H/2-12;y+=16){
      line(c,-3,y,y%80===24?10:4,y)
      stroke(c,color+'66',1.5)
    }
    const tint=c.createLinearGradient(0,0,38,0)
    tint.addColorStop(0,color+'38');tint.addColorStop(1,color+'00')
    c.fillStyle=tint;c.fillRect(0,0,38,H/2)
    line(c,left,-21,left,0)
    c.lineCap='round';stroke(c,color,11);stroke(c,'#fdfdff',4)
    for(const x of [17,left-22])screw(c,x,-18)
    for(const y of [80,252,411])screw(c,-19,y)
    c.lineCap='butt'
    for(let j=0;j<7;j++){
      line(c,46+j*10,-22,39+j*10,-15);stroke(c,color+'99',4)
    }
    for(let i=0;i<3;i++){
      c.beginPath()
      c.moveTo(center-36+i*13,51);c.lineTo(center-30+i*13,44)
      stroke(c,color+'ae',3)
    }
    c.restore()
  }
  c.restore()
}

function centerMark(c:Pen){
  c.save()
  c.translate(W/2,H/2)
  const ink='#9cd2eb'
  for(const side of [-1,1]){
    line(c,side*93,0,side*W/2,0)
    stroke(c,ink+'95',2)
    for(let i=0;i<3;i++){
      line(c,side*(127+i*15),-7,side*(127+i*15),7)
      stroke(c,ink+'88',2)
    }
  }
  circle(c,0,0,94);stroke(c,ink+'9a',3)
  circle(c,0,0,84);stroke(c,ink+'77',1.5)
  circle(c,0,0,36);stroke(c,ink+'70',2)
  c.fillStyle=ink+'20'
  for(let i=0;i<2;i++){
    c.rotate(Math.PI)
    for(let j=0;j<3;j++){
      const y=-14+12*j
      c.beginPath()
      c.moveTo(41,y);c.lineTo(70-j*5,y);c.lineTo(64-j*5,y+7);c.lineTo(41,y+7)
      c.fill()
    }
  }
  c.restore()
}

export function drawRink(c:Pen){
  const b=border
  const frame=c.createLinearGradient(-b,-b,W+b,H+b)
  for(const [i,v] of ['#718198','#18273c','#283752','#142039','#64748e'].entries())frame.addColorStop(i/4,v)
  c.fillStyle=frame
  c.fillRect(-b,-b,W+b*2,H+b*2)
  c.strokeStyle='#adbfe877';c.lineWidth=2
  c.strokeRect(-b+2,-b+2,W+b*2-4,H+b*2-4)
  const glass=c.createLinearGradient(0,0,W,H)
  glass.addColorStop(0,'#240f26');glass.addColorStop(.38,'#102238')
  glass.addColorStop(.57,'#162b43');glass.addColorStop(1,'#06253d')
  c.fillStyle=glass;c.fillRect(0,0,W,H)
  for(let y=8;y<H;y+=13)for(let x=6;x<W;x+=13){
    circle(c,x,y+1,1.48);c.fillStyle='#ffffff19';c.fill()
    circle(c,x,y,1.55);c.fillStyle='#031124b5';c.fill()
  }
  half(c,red)
  c.save();c.translate(W,H);c.rotate(Math.PI);half(c,blue);c.restore()
  centerMark(c)
}
