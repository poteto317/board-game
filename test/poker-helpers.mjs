import assert from 'node:assert/strict'
import {pack} from '../lib/poker/cards.ts'
import {step} from '../lib/poker/round.ts'
import {legal} from '../lib/poker/bet.ts'
export {cards,seeded} from './poker-fixture.mjs'

export const act=(r,key,to)=>step(r,r.turn,key==='raise'?{key,to}:key==='draw'?{key,cards:to}:{key})
export const passive=r=>act(r,legal(r).call?'call':'check')
export const total=values=>values.reduce((x,y)=>x+y,0)
export function invariant(r){
  const all=r.hands.flat().concat(r.board,r.discard,r.deck).sort((a,b)=>a-b)
  assert.deepEqual(all,pack)
  assert.equal(r.stack.length,r.count)
  assert.ok(r.stack.every(c=>Number.isInteger(c)&&c>=0))
  assert.equal(total(r.stack)+(r.result?0:total(r.paid)),total(r.start))
  if(r.result){
    assert.equal(r.turn,-1)
    assert.equal(total(r.result.delta),0)
    assert.equal(total(r.result.won),total(r.paid))
  }else{
    assert.equal(r.folded[r.turn],false)
    if(r.stage!=='draw')assert.ok(r.stack[r.turn]>0)
  }
}
