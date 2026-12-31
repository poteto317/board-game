import {Illegal,play,type Action,type Kind,type Position,type Side} from '../game.ts'
import {fiveTactic} from '../cpu/gomoku.ts'
import {isMethod,matchesDecision,type Method,type Variation} from '../cpu/decision.ts'
import {stages} from '../cpu/reversiStages.ts'

export type Note=Variation&{before:Position;move:Action;actor:Side;method?:Method}
export type Coach={note?:Note}
export type SavedCoach=Variation&{paused:boolean;method?:Method}
export const coachPrefix='banbiyori-coach-v1-'
export const coachKey=(kind:Kind)=>coachPrefix+kind

// The original strongest CPU solves the last 13 squares. Newer strategies
// start earlier, so accept the widest range that any of them can solve.
const solvable=Math.max(13,...stages.map(s=>s.end))

function fitsPosition(p:Position,after:Position,a:Action,method?:Method){
  if(!matchesDecision(p.kind,a,method,p.ply,!!p.go?.passes))return false
  if(method==='win')return after.outcome?.winner===p.turn
  if(method==='block'||method==='fork')return fiveTactic(p,a.to,method)
  if(method==='endgame')return p.cells.filter(c=>!c).length<=solvable
  if(method==='longGame')return p.ply>p.cells.length*2
  return true
}

// The rules normalize promotions and passes. Scoring actions, however,
// do not replace pos.last, and declaring in shogi leaves the board intact.
export function afterMove(before:Position,after:Position,a:Action,actor:Side,human:Side,method?:Method,reply?:Action):Coach{
  if(actor===human?method!==undefined||reply!==undefined:
    !fitsPosition(before,after,a,method))throw new Illegal()
  if(a.control==='mark')return {}
  const move:Action=a.control?{control:a.control,to:a.to}:after.last!
  const note:Note={before,move,actor,method}
  if(reply!==undefined&&!after.outcome&&!reply.control){
    if(after.turn!==human||!hasReply(method))throw new Illegal()
    // Use the rules to verify and normalize the suggested reply without
    // making it part of the game, its replay or the undo history.
    note.reply=play(after,reply,human).last
  }
  return {note}
}

export function checkpoint(coach?:Coach):SavedCoach|undefined{
  if(coach)return {paused:!!coach.note,method:coach.note?.method,reply:coach.note?.reply}
}

const hasReply=(method?:Method)=>method==='search'||method==='endgame'||method==='goReply'

export function validCheckpoint(kind:Kind,value:SavedCoach){
  return !!value&&typeof value.paused==='boolean'&&
    (value.method===undefined||value.paused&&isMethod(kind,value.method))&&
    (value.reply===undefined||hasReply(value.method)&&!!value.reply&&Number.isInteger(value.reply.to)&&value.reply.to>=0&&value.reply.control===undefined)
}
