import type {Player} from '../player/identity.ts'
import {newResultId,type Finish} from '../results.ts'
import {H,W,type Side} from './physics.ts'
import {capture,newTape,type Tape} from './tape.ts'
import {advance,fps,newRink,windowSize,type Rink,type Sample} from './sync.ts'

export type RinkAction='watch'|'ready'|'pause'|'again'|'quit'
export type RinkMove={round:number;run:number}&(
  {type:RinkAction}|{type:'play';start:number;samples:Sample[]}
)

type Round={
  game:{kind:'hockey';outcome?:{winner:Side|null;reason:string}}
  round:number
  run:number
  status:'standby'|'playing'|'paused'|'over'|'closed'
  ready:Side[]
  votes:Side[]
  reason?:'manual'|'offline'
  pausedBy?:Side
  finished?:Finish
  tape?:Tape
  rink:Rink
  frame:number
}

export type HockeyRoom=Round&{
  hk:1
  table:string
  hostPlayer?:Player
  guestPlayer?:Player
  invited?:Player
  queue:[Sample[],Sample[]]
  seen:[number,number]
  startAt:number
  startFrame:number
}
export const timeout=5000

function fresh(round:number):Round{
  return {game:{kind:'hockey'},round,run:0,status:'standby',ready:[],votes:[],frame:0,
    rink:newRink(crypto.getRandomValues(new Uint32Array(1))[0])}
}
export function createHockey(profile?:Player,invited?:Player):HockeyRoom{
  return {...fresh(1),hk:1,table:newResultId(),hostPlayer:profile,invited,
    queue:[[],[]],seen:[0,0],startAt:0,startFrame:0}
}

function validSample(a:unknown):a is Sample{
  return a===null||Array.isArray(a)&&a.length===2&&
    Number.isInteger(a[0])&&a[0]>=0&&a[0]<=W&&Number.isInteger(a[1])&&a[1]>=H/2&&a[1]<=H
}

export function validMove(value:unknown):value is RinkMove{
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const m=value as RinkMove
  if(!Number.isSafeInteger(m.round)||!Number.isSafeInteger(m.run))return false
  const count=Object.keys(m).length
  if(m.type==='play')return count===5&&Number.isSafeInteger(m.start)&&m.start>=0&&
    Array.isArray(m.samples)&&m.samples.length<=windowSize&&m.samples.every(validSample)
  return count===3&&['watch','ready','pause','again','quit'].includes(m.type)
}

export function elapsed(r:HockeyRoom,now:number){
  return r.status==='playing'?r.startFrame+Math.floor((now-r.startAt)*fps/1000):r.frame
}

function stop(r:HockeyRoom,by?:Side){
  r.status='paused'
  r.reason=by===undefined?'offline':'manual'
  r.pausedBy=by
  r.ready=[]
  r.queue=[[],[]]
  r.run++
}

export function timedOut(r:HockeyRoom,now:number){
  return r.status==='playing'&&r.seen.some(t=>now-t>=timeout)
}

// A paused session retains only the common checkpoint. An old tab cannot
// advance the new run with packets collected before the interruption.
export function interrupted(r:HockeyRoom,now:number){
  if(!timedOut(r,now))return false
  stop(r)
  return true
}

function ready(r:HockeyRoom,seat:Side,now:number){
  r.seen[seat]=now
  if(!r.ready.includes(seat))r.ready.push(seat)
  if(r.ready.length<2)return
  if(!r.run&&!r.frame&&(r.hostPlayer||r.guestPlayer)){
    r.tape=newTape()
    capture(r.tape,0,r.rink)
  }
  // Give both players time to return to their pads after a manual pause.
  r.startAt=now+(r.rink.phase==='play'?1200:0)
  r.startFrame=r.frame
  r.seen=[now,now]
  r.status='playing'
  r.run++
  r.ready=[]
  delete r.reason
  delete r.pausedBy
}

function play(r:HockeyRoom,seat:Side,now:number,start:number,samples:Sample[]){
  const q=r.queue[seat],ack=r.frame+q.length
  if(start>ack)return 'conflict'
  const due=elapsed(r,now)
  // A retried packet may overlap an earlier one. Keep the first input at
  // each position. Bound both clocks and memory even if the other seat stalls.
  const end=Math.min(start+samples.length,r.frame+windowSize,due+6)
  // A live network loop can outlast a suspended renderer. Only newly
  // accepted input (including explicit idle frames) proves it is advancing.
  if(end>ack)r.seen[seat]=now
  for(let i=ack;i<end;i++)q.push(samples[i-start])
  const [a,b]=r.queue
  const count=Math.min(a.length,b.length,due-r.frame)
  if(end<=ack&&count<=0)return 'read'
  for(let i=0;i<count;i++){
    advance(r.rink,a[i],b[i])
    r.frame++
    if(r.tape)capture(r.tape,r.frame,r.rink)
    if(r.rink.phase==='over'){
      r.game.outcome={winner:r.rink.scorer!,reason:'5点先取'}
      r.finished={id:newResultId(),at:now}
      r.status='over'
      r.queue=[[],[]]
      return 'write'
    }
  }
  if(count>0){a.splice(0,count);b.splice(0,count)}
  return 'write'
}

export function updateHockey(r:HockeyRoom,seat:Side,m:RinkMove,now:number):'write'|'read'|'conflict'{
  // A spectator of its own ready vote may learn of the new run without
  // writing to it. Control packets remain bound to the exact generation.
  if(m.round!==r.round||m.run!==r.run)return m.type==='watch'?'read':'conflict'
  if(m.type==='quit'){
    if(r.status==='closed')return 'read'
    r.status='closed'
    if(!r.finished)delete r.tape
    r.game.outcome??={winner:null,reason:'途中終了'}
    r.votes=[]
    r.ready=[]
    r.queue=[[],[]]
    return 'write'
  }
  if(interrupted(r,now))return 'write'
  const before=r.ready.length
  r.ready=r.ready.filter(s=>now-r.seen[s]<timeout)
  if(m.type==='watch'){
    if(r.ready.includes(seat)&&now-r.seen[seat]>=800){
      r.seen[seat]=now
      return 'write'
    }
    return before===r.ready.length?'read':'write'
  }
  if(m.type==='again'){
    if(r.status!=='over')return 'conflict'
    if(r.votes.includes(seat))return 'read'
    r.votes.push(seat)
    if(r.votes.length===2){
      Object.assign(r,fresh(r.round+1))
      delete r.finished
      delete r.tape
    }
    return 'write'
  }
  if(r.game.outcome)return 'conflict'
  if(m.type==='pause'){
    if(r.status==='playing')stop(r,seat)
    else r.ready=r.ready.filter(s=>s!==seat)
    return 'write'
  }
  if(m.type==='ready'&&r.status!=='playing'){
    ready(r,seat,now)
    return 'write'
  }
  if(m.type==='play'&&r.status==='playing')return play(r,seat,now,m.start,m.samples)
  return 'conflict'
}
