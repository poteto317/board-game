import {winning,type Match} from './match.ts'
import {H,W,puckR,padR,goalHalf,type Body,type Field,type Side} from './physics.ts'

type State=Pick<Match,'phase'|'scorer'|'field'>
export type Tape={data:string;stride:number;last?:number;pending?:string}
// Review the final 1.4 seconds at the original 30 Hz, even in a long match.
export const approachTicks=42
export type Pose=State&{tick:number;score:[number,number]}

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const width=15,maxSamples=12000
// The puck can travel up to one physics step beyond the scoring plane.
const margin=puckR+8
export const newTape=():Tape=>({data:'',stride:1})

// Three 30-bit words per sample. The first holds a 30 Hz timestamp and
// two state bits. The remaining words hold six 10-bit table coordinates.
function word(n:number){
  return alphabet[n>>>24]+alphabet[(n>>>18)&63]+alphabet[(n>>>12)&63]+alphabet[(n>>>6)&63]+alphabet[n&63]
}
function read(data:string,start:number){
  let n=0
  for(let i=start;i<start+5;i++)n=n*64+alphabet.indexOf(data[i])
  return n
}
function triple(a:number,b:number,c:number){
  return word((Math.round(a)<<20)|(Math.round(b)<<10)|Math.round(c))
}

function thin(tape:Tape){
  const {data}=tape
  const kept:string[]=[]
  let next=-1,goal=Infinity
  tape.stride*=2
  for(let i=data.length-width;i>=0;i-=width){
    const head=read(data,i),kind=head&3,tick=head>>>2
    if(kind>=2)goal=tick
    // Preserve phase boundaries and the approach to goals already recorded.
    if(kind!==1||next!==1||i===0||(read(data,i-width)&3)!==1||goal-tick<=approachTicks||tick%tape.stride===0){
      kept.push(data.slice(i,i+width))
    }
    next=kind
  }
  if(kept.length>maxSamples){
    tape.stride=0
    tape.data=''
    delete tape.pending
  }else tape.data=kept.reverse().join('')
}

export function capture(tape:Tape,frame:number,{field,phase,scorer}:State){
  if(!tape.stride)return
  if(frame>=2**28){
    tape.stride=0
    tape.data=''
    return
  }
  const kind=phase==='ready'?0:phase==='play'?1:2+scorer!
  if(kind===tape.last&&kind!==1)return
  const {puck:p,pads:[a,b]}=field
  const sample=word(frame*4+kind)+triple(p.x,p.y+margin,a.x)+triple(a.y,b.x,b.y)
  record(tape,sample,kind)
}

// Delay downsampling until a position is too old to be part of a goal.
// The small tail is part of the room checkpoint, including across a pause.
function record(tape:Tape,sample:string,kind:number){
  const tail=tape.pending??''
  if(kind===1&&tape.last===1){
    const recent=tail+sample
    if(recent.length<=approachTicks*width){
      tape.pending=recent
      return
    }
    tape.pending=recent.slice(width)
    if((read(recent,0)>>>2)%tape.stride)return
    tape.data+=recent.slice(0,width)
  }else{
    tape.data+=tail+sample
    delete tape.pending
    tape.last=kind
  }
  if(tape.data.length>maxSamples*width)thin(tape)
}

function body(x:number,y:number,side:Side):Body{
  return {x:side?W-x:x,y:side?H-y:y,vx:0,vy:0}
}

function validField({puck:p,pads:[a,b]}:Field,kind:number){
  if([a,b].some(m=>m.x<padR||m.x>W-padR)||a.y<H/2+padR||a.y>H-padR||b.y<padR||b.y>H/2-padR)return false
  if(p.x<puckR||p.x>W-puckR||p.y < -margin||p.y>H+margin)return false
  if(!kind)return p.x===W/2&&p.y===H/2&&a.x===W/2&&b.x===W/2&&a.y===H-124&&b.y===124
  if(kind===1)return p.y>=-puckR&&p.y<=H+puckR
  return Math.abs(p.x-W/2)<=goalHalf+8&&(kind===2?p.y<=-puckR:p.y>=H+puckR)
}

// Decode into the viewer's axes. The score is derived from validated goals,
// never read from a later frame during a seek.
export function unpack(data:string,side:Side):Pose[]|null{
  if((side!==0&&side!==1)||typeof data!=='string'||!data||data.length>width*maxSamples||
    data.length%width||/[^A-Za-z0-9_-]/.test(data))return null
  const frames:Pose[]=[]
  let score:[number,number]=[0,0]
  for(let i=0;i<data.length;i+=width){
    const head=read(data,i),tick=head>>>2,kind=head&3
    const prev=frames[frames.length-1]
    if(!prev){
      if(tick!==0||kind!==0)return null
    }else if(tick<=prev.tick||prev.phase==='over'||
      (prev.phase==='ready'&&kind!==1)||(prev.phase==='goal'&&kind!==0))return null
    const x=read(data,i+5),y=read(data,i+10)
    const puck=body(x>>>20,((x>>>10)&1023)-margin,side)
    const a=body(x&1023,y>>>20,side),b=body((y>>>10)&1023,y&1023,side)
    const field:Field={puck,pads:side?[b,a]:[a,b],solo:false}
    const scorer=kind<2?undefined:((kind-2)^side) as Side
    if(!validField(field,scorer===undefined?kind:scorer+2))return null
    let phase:Pose['phase']=kind?'play':'ready'
    if(scorer!==undefined){
      score=[...score]
      score[scorer]++
      phase=score[scorer]===winning?'over':'goal'
    }
    frames.push({field,phase,score,scorer,tick})
  }
  return frames[frames.length-1].phase==='over'?frames:null
}
