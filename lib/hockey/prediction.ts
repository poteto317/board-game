import type {Match} from './match.ts'
import {clamp,H,W,type Hit,type Point} from './physics.ts'
import type {HockeySnapshot} from './room.ts'
import {advance,fps,perspective,windowSize,type Rink,type Sample} from './sync.ts'

export function sample(point:Point|null):Sample{
  if(!point||!Number.isFinite(point.x)||!Number.isFinite(point.y))return null
  return [clamp(Math.round(point.x),0,W),clamp(Math.round(point.y),H/2,H)]
}

function copy(r:Rink):Rink{
  const {field:{pads,puck}}=r
  return {...r,score:[...r.score],field:{solo:false,pads:[{...pads[0]},{...pads[1]}],puck:{...puck}}}
}

// Samples stay in memory until both clients' inputs have been simulated.
// Acknowledgement only controls what we need to *resend*.
export class Prediction{
  private last:HockeySnapshot
  private inputs:Sample[]=[]
  private rink:Rink
  view:Match

  constructor(s:HockeySnapshot){
    this.last=s
    this.rink=copy(s.rink)
    this.view=perspective(s.rink,s.seat)
    this.receive(s)
  }
  get position(){return this.last.frame+this.inputs.length}
  get full(){return this.inputs.length>=windowSize}

  // Reconcile the local animation clock even without a change of run.
  // Short stalls are filled in bounded batches. Never replay a long blind
  // interval using only the newest target. A full queue waits for its peer.
  align(cursor:number,ping:number,reset=false){
    const target=this.last.elapsed+Math.min(5,ping*fps/2000)
    if(reset)return target
    if(this.full)return Math.min(cursor,this.position)
    if(this.last.elapsed-this.position>fps*1.5)return null
    return Math.max(cursor,target)
  }

  private apply(value:Sample,hit?:Hit){
    if(!this.last.seat)advance(this.rink,value,null,hit)
    else advance(this.rink,null,value,hit&&((x,y,v,k)=>hit(W-x,H-y,v,k)))
  }

  private project(){
    const {rink,seat}=this.last
    this.view=perspective(this.rink,seat)
    if(rink.score[0]!==this.rink.score[0]||rink.score[1]!==this.rink.score[1]){
      // Physics can anticipate a goal but the opponent may still save it.
      this.view.score=[rink.score[seat],rink.score[1-seat]]
      this.view.phase=rink.phase
      this.view.scorer=undefined
    }
  }

  receive(s:HockeySnapshot){
    const prev=this.last
    if(s.table!==prev.table||s.seat!==prev.seat||s.code!==prev.code||s.version<prev.version)return false
    if(s.status!=='playing'||s.run!==prev.run||s.round!==prev.round)this.inputs=[]
    else this.inputs.splice(0,s.frame-prev.frame)
    this.last=s
    this.rink=copy(s.rink)
    while(this.position<s.ack&&!this.full)this.inputs.push(null)
    for(const value of this.inputs)this.apply(value)
    this.project()
    return true
  }

  tick(value:Sample,hit?:Hit){
    if(this.full||this.last.status!=='playing')return
    this.inputs.push(value)
    this.apply(value,hit)
    this.project()
  }

  packet(){
    return {start:this.last.ack,samples:this.inputs.slice(this.last.ack-this.last.frame)}
  }
}
