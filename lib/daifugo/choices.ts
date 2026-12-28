import {face,numbers,rank,sorted} from './cards.ts'
import {available,lastPlayFoul,recover} from './effects.ts'
import {releaseFoul} from './handoff.ts'
import {exchange} from './exchange.ts'
import {note,remove,requireMove,type Move,type Question,type Request,type Round} from './model.ts'
import {active,lose,others,settle} from './ranks.ts'
import {ruleName} from './rules.ts'

export function question(r:Round,job:Request):Question|undefined{
  const {seat,kind}=job
  if(!active(r,seat))return
  const targets=others(r,seat),hand=r.hands[seat]
  const count=Math.min(hand.length,job.count)
  switch(kind){
    case 'give':
      return {kind,count,recipient:targets[0],foul:releaseFoul(r.rules,kind)}
    case 'trash':case 'sevenTrash':
      return {kind,count,foul:releaseFoul(r.rules,kind)}
    case 'bomb':return {kind,count:job.count,pool:r.rules.includes('bombJ')?[...numbers,16]:numbers,
      foul:r.rules.includes('fBomb')?'fBomb':undefined}
    case 'point':
      return {kind,count:0,targets:[seat,...targets.filter(i=>!r.passed.includes(i))]}
    case 'doom':return {kind,count:0,targets}
    case 'counter':{
      // Every active seat gets the same window, even if it cannot counter.
      const fours=r.rules.includes('fourStop')?job.count:0
      const diamond=r.rules.includes('sevenCounter')
      const out=hand.length===fours&&hand.every(c=>rank(c)===4)||diamond&&hand.length===1&&hand[0]===18
      return {kind,count:fours,diamond,optional:true,foul:out?lastPlayFoul(r,hand.map(rank)):undefined}
    }
    default:{
      const pool=sorted(available(r).filter(c=>!job.pool||job.pool.includes(c)))
      if(!pool.length||kind==='galaxy'&&(pool.length<2||hand.length<2))return
      return {kind,count:Math.min(job.count,pool.length),pool,optional:true,
        targets:kind==='zombie'||kind==='black7'?targets:undefined}
    }
  }
}

function respond(r:Round,q:Question,m:Move){
  const seat=r.turn
  requireMove(m.target===undefined&&r.flow)
  const selected=m.cards??[]
  if(m.key==='fourStop'){
    requireMove(q.count&&selected.length===q.count&&selected.every(c=>rank(c)===4))
    r.flow.lead=seat
    r.flow.cut='fourStop'
  }else{
    requireMove(m.key==='sevenCounter'&&q.diamond&&selected.length===1&&selected[0]===18)
    delete r.flow.cut
    delete r.flow.next
    r.flow.skip=0
  }
  r.hands[seat]=remove(r.hands[seat],selected)
  r.discard.push(...selected)
  r.queue=[]
  note(r,seat,m.key==='fourStop'?'4止め':'7カウンター',selected)
}

function transfer(r:Round,q:Question,picked:number[],target?:number){
  const seat=r.turn
  if(q.kind==='galaxy'){
    const offered=picked.slice(2)
    r.hands[seat]=remove(r.hands[seat],offered)
    r.hidden.push(...offered)
    picked=picked.slice(0,2)
  }
  requireMove(picked.every(c=>q.pool?.includes(c)))
  recover(r,target??seat,picked)
  note(r,seat,ruleName(q.kind as Exclude<Question['kind'],'exchange'|'counter'>)+'・'+picked.length+'枚')
}
export function answer(r:Round,m:Move){
  const q=r.ask!,seat=r.turn
  delete r.ask
  const picked=m.cards??[]
  requireMove(!('decline' in m)&&new Set(picked).size===picked.length)
  if(q.optional&&m.key==='skip'){
    requireMove(!picked.length&&m.target===undefined)
    note(r,seat,'見送り')
    return
  }
  if(q.kind==='counter'){
    respond(r,q,m)
    if(q.foul&&!r.hands[seat].length)lose(r,seat,'反則・'+ruleName(q.foul))
    settle(r,seat)
    return
  }
  requireMove(m.key===q.kind)
  if(q.targets)requireMove(m.target!==undefined&&q.targets.includes(m.target))
  else requireMove(m.target===undefined)
  if(q.kind==='raise'||q.kind==='pickup')requireMove(picked.length>=1&&picked.length<=q.count)
  else requireMove(picked.length===(q.kind==='galaxy'?4:q.count))
  switch(q.kind){
    case 'exchange':
      requireMove(picked.every(c=>r.hands[seat].includes(c)))
      exchange(r,picked)
      return
    case 'give':case 'trash':case 'sevenTrash':
      r.hands[seat]=remove(r.hands[seat],picked)
      if(q.kind==='give')r.hands[q.recipient!]=sorted([...r.hands[q.recipient!],...picked])
      else r.hidden.push(...picked)
      note(r,seat,ruleName(q.kind)+'・'+q.count+'枚')
      break
    case 'bomb':
      requireMove(picked.every(n=>q.pool!.includes(n)))
      for(let i=0;i<r.count;i++){
        if(!active(r,i))continue
        const blasted=r.hands[i].filter(c=>picked.includes(rank(c)))
        r.hands[i]=remove(r.hands[i],blasted)
        r.hidden.push(...blasted)
      }
      note(r,seat,'Qボンバーで'+picked.map(face).join('・')+'を処分')
      break
    case 'point':r.flow!.next=m.target;break
    case 'doom':lose(r,m.target!,'死の宣告');break
    default:transfer(r,q,picked,m.target)
  }
  if(q.foul&&!r.hands[seat].length)lose(r,seat,'反則・'+ruleName(q.foul))
  settle(r,seat)
}
