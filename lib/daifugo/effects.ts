import {rank,sorted,suit,type RandomIndex} from './cards.ts'
import {forcedTransfers,pickupFlags,releases} from './handoff.ts'
import {nextLock} from './locks.ts'
import {cardPower,effectCount,note,remove,reversed,sequence,type Job,type Play,type Position,type Round} from './model.ts'
import {lose,others,settle,win} from './ranks.ts'
import {effectNames,ruleName,type Rule,type Rules} from './rules.ts'

function revolution(p:Position,x:Play,has:(n:number)=>number):Rule|undefined{
  if(p.frozen)return
  const {shape,cards}=x
  const len=cards.length
  const on=(id:Rule)=>p.rules.includes(id)
  if(x.special==='fusion'||x.special==='cross')return x.special
  if(shape==='skipRun')return 'skipRun'
  if(shape==='stairs'&&len>=4&&on('runRev'))return 'runRev'
  if(shape==='emperor'&&on('empRev'))return 'empRev'
  if(shape!=='group')return
  if(len===2&&on('jokerRev')&&cards.every(c=>c>=52))return 'jokerRev'
  // One revolution per move. Preserve special order first, then the
  // effects that freeze future revolutions, then ordinary reversals.
  if(len>=5&&on('absolute'))return 'absolute'
  if(has(13)===3&&on('church'))return 'church'
  if(len===6&&on('nuclear'))return 'nuclear'
  if(len>=5&&on('super'))return 'super'
  if(has(6)===3&&on('omen'))return 'omen'
  if(has(7)===3&&on('sevenRev'))return 'sevenRev'
  if(has(9)===3&&on('coup'))return 'coup'
  if(len===4&&cards.every(c=>rank(c)===15)&&on('great'))return 'great'
  if(len>=4&&on('rev'))return 'rev'
}

// Interrupts are also played cards. They do not trigger number effects.
export function lastPlayFoul(p:Position,ranks:number[]):Rule|undefined{
  if(p.rules.includes('fTop')&&ranks.includes(sequence(p).filter(v=>v!==16).at(-1)!))return 'fTop'
  if(p.rules.includes('fMany')&&ranks.length>1)return 'fMany'
}

// Predictions use precisely the same pre-play information as the referee.
// They never depend on whether another player can answer a cut.
export function preview(p:Position&{hands?:number[][];counts?:number[]},x:Play,decline=false){
  const n=(v:number)=>effectCount(p,x,v)
  const on=(id:Rule)=>p.rules.includes(id)
  const group=x.shape==='group'
  const possible=revolution(p,x,n)
  const optional=!!possible&&on('chooseRev')
  const rev=optional&&decline?undefined:possible
  const effects:Rules=[]
  function add(id:Rule,when:unknown){
    if(!when||!on(id))return false
    effects.push(id)
    return true
  }
  if(x.special)effects.push(x.special)
  if(x.shape==='skipRun')effects.push('skipRun')
  if(rev&&!effects.includes(rev))effects.push(rev)
  const instant:Rule|undefined=add('lucky',group&&x.cards.length===3&&x.cards.every(c=>rank(c)===7)&&!p.lock.sealed)?'lucky':
    add('missile',group&&x.cards.length===6)?'missile':
    rev==='great'?'great':undefined
  let cut:Rule|undefined
  if(x.special&&x.special!=='unlock')cut=x.special
  else if(add('cut',n(8)&&!(reversed(p)&&on('noCut'))))cut='cut'
  else if(add('fourCut',n(4)))cut='fourCut'
  else if(add('sixCut',reversed(p)&&n(6)))cut='sixCut'
  else if(add('sevenCut',reversed(p)&&n(7)))cut='sevenCut'
  else if(add('neck',n(6)===2))cut='neck'
  else if(add('ambulance',n(9)===2))cut='ambulance'

  let reverse=false,skip=0
  for(const [id,v] of [['nine',9],['queen',12],['king',13]] as const){
    if(add(id,on('odd')?n(v)%2:n(v)))reverse=!reverse
  }
  for(const [id,v] of [['five',5],['tenSkip',10],['kingSkip',13]] as const){
    if(add(id,n(v)))skip+=n(v)
  }
  if(skip&&on('once'))skip=1
  add('jack',n(11))
  add('sixBack',p.back&&n(6))
  add('death',n(4)===3)
  add('mary',n(12)===3)
  add('thief',n(4)===3)
  add('doom',group&&x.cards.length===4&&x.cards.every(c=>rank(c)===4)&&!p.lock.sealed)
  const pool=pickupFlags(p)
  const tyrant=add('tyrant',n(15)&&pool?.tyrant)
  // A run can trigger tyrant first, leaving no cards for later draws.
  if(tyrant?pool?.afterTyrant:pool?.any){
    add('black7',n(7)&&x.cards.some(c=>rank(c)===7&&[0,3].includes(suit(c))))
    add('zombie',n(3)===3)
    add('satan',n(6)===3)
    add('raise',n(4))
    add('pickup',n(9))
    const size=p.counts?.[p.turn]??p.hands?.[p.turn].length??0
    add('galaxy',n(9)===3&&pool?.pair&&size-x.cards.length>=2)
    add('tax',pool?.tax&&n(14))
  }
  for(const [id,v] of [['give',7],['sevenTrash',7],['trash',10],['bomb',12],['point',10],
    ['quick',9],['ace',14],['salvage',3]] as const)add(id,n(v))
  const checks:[Rule,unknown][]=[
    ['fJoker',x.cards.some(c=>c>=52)],['f8',cut==='cut'],
    ['fSpade',x.cards.length===1&&x.cards[0]===0],['fCounter',x.special==='spade'],
    ['fJack',effects.includes('jack')],['fGive',effects.includes('give')],['fTrash',effects.includes('trash')],
    ['fRev',rev],['fRun',x.shape==='stairs'],['fBomb',effects.includes('bomb')]
  ]
  const foul=instant?undefined:lastPlayFoul(p,x.ranks)??checks.find(([id,when])=>on(id)&&when)?.[0]
  const next=nextLock(p,x)
  // A cut clears the lock. Retain it internally in case ♦7 cancels the cut.
  if(!cut)effects.push(...next.effects)
  return {effects,instant,rev,optional,cut,skip,reverse,foul,lock:next.lock,releases:releases(p,x,effects)}
}
type Impact=ReturnType<typeof preview>

function flip(r:Round,x:Play,id:Rule){
  if(id==='church'||id==='absolute'){
    const top=id==='church'?13:x.ranks[0]
    r.custom=Array.from({length:13},(_,i)=>3+(top-3+1+i)%13)
    r.rev=false
  }else r.rev=!r.rev
  if(['super','absolute','nuclear','church'].includes(id)||r.rules.includes('noReturn'))r.frozen=true
}

export function available(r:Round){
  return r.discard.filter(c=>!r.used.includes(c))
}
export function recover(r:Round,seat:number,cards:number[]){
  r.discard=remove(r.discard,cards)
  r.used.push(...cards)
  r.hands[seat]=sorted([...r.hands[seat],...cards])
}

function forced(r:Round,actor:number,effects:Rules,pick:RandomIndex){
  if(effects.some(k=>k==='death'||k==='mary'||k==='thief')){
    for(const {seat,count,take} of forcedTransfers(r,r.hands.map(h=>h.length),effects)){
      const cards=r.hands[seat].slice().sort((a,b)=>cardPower(r,b)-cardPower(r,a)).slice(0,count)
      r.hands[seat]=remove(r.hands[seat],cards)
      if(take)r.hands[actor]=sorted([...r.hands[actor],...cards])
      else r.hidden.push(...cards)
    }
  }
  if(effects.includes('tyrant')){
    const targets=others(r,actor)
    const pool=available(r)
    if(pool.length<targets.length)return
    for(const i of targets)recover(r,i,pool.splice(pick(pool.length),1))
  }
}

function enqueue(r:Round,actor:number,fx:Impact,counts:number[],previous?:Play){
  const enqueueOne=(kind:Job&Rule,count=1,pool?:number[])=>{
    if(fx.effects.includes(kind))r.queue.push({kind,count,seat:actor,pool})
  }
  enqueueOne('doom')
  for(const {kind,count} of fx.releases)enqueueOne(kind,count)
  enqueueOne('bomb',counts[12])
  enqueueOne('zombie')
  enqueueOne('black7')
  enqueueOne('satan')
  enqueueOne('raise',counts[4])
  enqueueOne('pickup',counts[9])
  enqueueOne('galaxy',2)
  enqueueOne('tax',1,previous?.cards)
  enqueueOne('point')
  if(fx.cut==='cut'&&(r.rules.includes('fourStop')||r.rules.includes('sevenCounter'))){
    for(const seat of others(r,actor))r.queue.push({kind:'counter',seat,count:counts[8]*2})
  }
}

export function put(r:Round,x:Play,pick:RandomIndex,decline=false){
  const actor=r.turn,previous=r.pile
  const fx=preview(r,x,decline)
  const counts=Array.from({length:16},(_,n)=>effectCount(r,x,n))
  const {effects,cut,skip}=fx
  r.lock=fx.lock
  if(previous)r.discard.push(...previous.cards)
  delete r.must
  r.hands[actor]=remove(r.hands[actor],x.cards)
  r.pile=x
  r.owner=actor
  if(r.rules.includes('rejoin'))r.passed=[]
  if(fx.rev)flip(r,x,fx.rev)
  if(effects.includes('jack'))r.back=!r.back
  if(effects.includes('sixBack'))r.back=false
  if(fx.reverse)r.direction*=-1
  if(effects.includes('ace'))r.ace=actor
  if(effects.includes('salvage')&&!r.salvagers.includes(actor))r.salvagers.push(actor)
  r.flow={actor,cut,skip,...effects.includes('quick')?{next:actor}:{}}
  forced(r,actor,effects,pick)
  note(r,actor,effectNames(fx,!r.hands[actor].length)||'出しました',x.cards)
  if(fx.instant)win(r,actor,ruleName(fx.instant))
  else if(!r.hands[actor].length&&fx.foul)lose(r,actor,'反則・'+ruleName(fx.foul))
  settle(r,actor)
  if(!r.order)enqueue(r,actor,fx,counts,previous)
}
