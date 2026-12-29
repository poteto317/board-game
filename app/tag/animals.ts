import type {ActorId} from '../../lib/tag/catalog'
import {blend,light,oval,path,segment,spark,type Brush} from './ink'

// Light, coat, outline, marking and muzzle colours. The same artwork is used
// for the choice buttons, the cover, the runners and the finish order.
const fur={
  fox:['#ffda69','#fa7827','#783325','#973022','#fff4d5'],
  cheetah:['#fff087','#ffa936','#804220','#713424','#ffedb9'],
  wolf:['#b1daef','#6787b3','#2b3552','#384964','#effbff'],
  bison:['#c9854b','#854738','#432332','#562534','#e89b64'],
  tanuki:['#eda66b','#a16445','#4a2e30','#482c37','#fff1cf'],
  rabbit:['#fffcf4','#ffdcd4','#9d5262','#c35e73','#fff7e8']
}
const both=[-1,1]
const eye='#2c2030'
function mirror(c:Brush,paint:()=>void){
  for(const side of both){c.save();c.scale(side,1);paint();c.restore()}
}
function ears(c:Brush,id:ActorId){
  const [sun,coat,line,dark]=fur[id]
  mirror(c,()=>{
    if(id==='rabbit'){
      path(c,'M11 -24C5 -47 11 -83 25 -82C42 -81 36 -43 28 -20Z',blend(c,-72,-23,sun,coat),line,3)
      path(c,'M18 -32C14 -49 19 -75 25 -73Q35 -68 25 -31Z','#ff9fa8')
    }else if(id==='bison'){
      path(c,'M24 -21Q50 -12 53 -42Q64 -8 34 -5Z',blend(c,-38,-9,'#fffbd2','#ffc97b'),line,3)
    }else if(id==='wolf'||id==='fox'){
      path(c,'M10 -27Q27 -54 39 -52Q46 -50 37 -12Z',blend(c,-47,-14,sun,coat),line,3.6)
      path(c,'M21 -30Q30 -42 36 -44L33 -20Z',dark)
      path(c,'M25 -28L34 -36L31 -20Z','#ffb799')
    }else{
      oval(c,31,-25,16,15,line)
      oval(c,31,-25,13,12,coat)
      oval(c,31,-24,9,8,dark)
      oval(c,31,-21,7,5,'#f4a38a')
    }
  })
}

function markings(c:Brush,id:ActorId){
  const [,coat,,dark,cream]=fur[id]
  if(id==='bison'){
    path(c,'M-44 -7Q-50 -27 -34 -28Q-33 -44 -16 -38C-13 -56 13 -53 13 -40Q35 -48 36 -29Q49 -27 42 -10Q30 -26 17 -15Q8 -9 2 -17Q-4 -3 -15 -16Q-29 -25 -44 -7Z',blend(c,-46,-12,'#ffc66c',coat),dark,3)
    path(c,'M-21 -31Q-12 -42 -4 -32Q-16 -33 -21 -23M4 -39Q11 -46 17 -37Q9 -40 6 -32','#ffe7a399')
    oval(c,0,19,29,16,dark)
    oval(c,0,17,28,15,cream)
    mirror(c,()=>oval(c,11,15,3.8,5,dark,.3))
    return
  }
  if(id==='fox'||id==='wolf'){
    path(c,'M-43 2L-37 7L-41 9Q-28 32 0 35Q28 32 41 9L37 7L43 2Q25 -3 0 15Q-25 -3 -43 2Z',cream)
    if(id==='wolf'){
      path(c,'M-34 -18Q-18 -20 0 6Q18 -20 34 -18Q23 -35 0 -34Q-23 -35 -34 -18Z',dark)
      path(c,'M-33 10L-24 -6Q-9 -17 0 9Q9 -17 24 -6L33 10L0 30Z',cream)
    }
    path(c,'M-16 -28Q-8 -40 -1 -40L-3 -34Q6 -42 14 -38L10 -33L18 -26Z',coat)
  }
  if(id==='tanuki'){
    oval(c,0,8,42,25,cream)
    mirror(c,()=>{
      oval(c,21,1,21,14.8,dark,.38)
      oval(c,21,-19,7,4,cream,.12)
    })
  }
  if(id==='cheetah'){
    mirror(c,()=>{
      path(c,'M17 -3Q20 18 34 20Q26 15 24 -1Z',dark)
      oval(c,28,-16,4.5,3.6,dark,-.45)
      oval(c,37,-4,3.8,3.2,dark)
      oval(c,14,-26,4.2,3.5,dark)
      oval(c,7,-17,3.2,3.5,dark)
    })
    oval(c,0,18,23,14,cream)
  }
  if(id==='rabbit')oval(c,0,12,25,19,cream)
  mirror(c,()=>oval(c,7,13,10,7.5,cream))
}

function face(c:Brush,id:ActorId,blink:boolean,look:number){
  const [sun,coat,line]=fur[id]
  ears(c,id)
  path(c,'M0 -35C28 -35 40 -21 43 0C44 19 27 35 0 35C-27 35 -44 19 -43 0C-40 -21 -28 -35 0 -35Z',light(c,-14,-32,69,sun,coat),line,3.6)
  markings(c,id)
  c.save()
  c.translate(look*3,0)
  for(const sign of both){
    const x=sign*19,y=id==='bison'?-1:1
    if(blink)segment(c,x-5,y,x+5,y,3.8,eye)
    else{
      oval(c,x,y,7.4,9.5,id==='tanuki'?'#ffde9b':'#fffefa')
      oval(c,x+look*1.7,y-.5,6.2,8.3,eye)
      oval(c,x+look*1.7-2,y-4,2.35,2.5,'#fff')
      oval(c,x+look*1.7+2,y+3.5,1.1,1.1,'#c08a72')
    }
    if(id!=='bison')oval(c,sign*30,11,6.5,3.5,id==='rabbit'?'#fa888e':'#ff9071ba')
  }
  if(id!=='bison'){
    path(c,'M-6 8Q-6 4 0 5Q6 4 6 8Q5 12 0 13Q-5 12 -6 8Z',id==='rabbit'?'#d55367':eye)
    path(c,'M-7 15Q0 18 7 15Q6 23 0 23Q-6 23 -7 15Z',eye)
    oval(c,0,20,4,2.5,'#fc8f90')
  }else oval(c,0,25,5,1.8,line)
  c.restore()
  path(c,'M-27 -23Q-17 -33 -5 -29Q-21 -26 -28 -19Z','#ffffff61')
}

export function portrait(c:Brush,id:ActorId,x:number,y:number,size:number){
  c.save()
  c.translate(x,y+(id==='rabbit'?size*.065:0))
  const scale=size/(id==='rabbit'?120:102)
  c.scale(scale,scale)
  c.lineJoin=c.lineCap='round'
  face(c,id,false,0)
  c.restore()
}

export function runner(c:Brush,id:ActorId,x:number,y:number,size:number,look:number,stride:number,blink:boolean,scarf:string){
  const [,coat,line,dark,cream]=fur[id]
  c.save()
  c.translate(x,y)
  c.lineJoin=c.lineCap='round'
  const scale=size/102
  c.scale(look<0?-scale:scale,scale)
  const bounce=Math.abs(stride)*3
  if(id==='fox'||id==='wolf'||id==='tanuki'){
    c.save()
    c.translate(-18,19)
    c.rotate(stride*.25)
    path(c,'M3 5C-33 23 -43 3 -51 -18C-25 -19 -15 -10 3 5Z',coat,line,3.5)
    path(c,'M-48 -16L-32 -15L-34 -10L-27 -6L-38 -1Z',id==='tanuki'?dark:cream)
    c.restore()
  }
  if(id==='cheetah')path(c,'M-16 23Q-52 28 -49 3Q-48 -3 -43 2Q-42 18 -14 13',coat,line,3)
  for(const sign of both){
    const x=sign*(14+Math.abs(stride)*10),y=32-sign*stride*5
    segment(c,sign*10,20-bounce,x,y,16,line)
    segment(c,sign*10,20-bounce,x,y,11,coat)
  }
  oval(c,-6,18-bounce,26,24,line)
  oval(c,-6,16-bounce,24,22,coat)
  oval(c,2,19-bounce,15,18,cream)
  for(const sign of both){
    const reach=sign*stride
    const foot=sign*(14+Math.abs(stride)*10)
    oval(c,foot,34-reach*5,10,10,line)
    oval(c,foot,32-reach*5,8.5,9,cream)
    oval(c,sign*25-reach*6,15+reach*9,10,11,line)
    oval(c,sign*25-reach*6,14+reach*9,8,9,coat)
  }
  path(c,'M-16 9Q-42 -6 -61 5L-53 8L-61 16Q-44 10 -25 17Z',scarf,line,2.4)
  oval(c,-2,9-bounce,25,8,scarf)
  c.translate(Math.abs(look)*5,-15-bounce)
  c.rotate(.08+stride*.06)
  face(c,id,blink,Math.abs(look))
  c.restore()
}

export function poster(c:Brush){
  const w=c.canvas.width,h=c.canvas.height
  c.save()
  const scale=Math.max(w/720,h/420)
  c.translate(w/2,h/2)
  c.scale(scale,scale)
  c.fillStyle=blend(c,-200,80,'#37cecc','#9eede0','#fff6a8')
  c.fillRect(-360,-210,720,420)
  oval(c,170,-82,103,103,'#fff7ac')
  for(const [x,y] of [[-290,-80],[40,-95],[337,-17]]){
    oval(c,x,y,82,15,'#ffffffbe')
    oval(c,x-18,y-12,28,24,'#fff')
    oval(c,x+10,y-6,23,18,'#fff')
  }
  path(c,'M-360 32Q-183 -142 33 26Q266 -124 360 -48V210H-360Z','#40b795')
  path(c,'M-360 11Q-241 -49 -91 63Q239 -47 360 -22V210H-360Z',blend(c,0,210,'#d1f85d','#4bcf78','#13988a'))
  path(c,'M-360 142L360 62V149L-360 200Z','#ffcf76')
  for(const [x,y] of [[-277,105],[35,71],[270,27]])for(const k of [-1,1]){
    oval(c,x+k*16,y,11,28,'#148a67',k*.7)
    oval(c,x+k*8,y-4,8,20,'#86dd4b',k*.3)
  }
  c.lineCap='round'
  for(let i=0;i<5;i++)segment(c,-374,41+i*21,-185+i*17,29+i*18,6-i*.72,'#fffbd8c9')
  oval(c,-121,127,110,17,'#8e6a393d',-.095)
  oval(c,151,104,107,17,'#8e6a393d',-.095)
  runner(c,'fox',-112,37,224,.9,.95,false,'#f24359')
  runner(c,'rabbit',146,24,187,.55,-.98,false,'#00bbb6')
  for(const [x,y,r] of [[-305,-85,28],[-274,-67,11],[12,-21,20],[302,-70,25],[251,86,13],[-283,134,16]])spark(c,x,y,r,'#fff')
  c.restore()
}
