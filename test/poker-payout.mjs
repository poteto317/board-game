import test from 'node:test'
import assert from 'node:assert/strict'
import {award} from '../lib/poker/payout.ts'

test('オールインの主ポット・サイド・1人分の返金',()=>{
  const result=award([15,40,50],[false,false,false],[3,2,1],0)
  assert.deepEqual(result.won,[45,50,10])
  assert.deepEqual(result.pots.map(p=>[p.amount,p.eligible,p.winners,p.refund]),[
    [45,[0,1,2],[0],false],[50,[1,2],[1],false],[10,[2],[2],true]])
})
test('同点の余りは親の左から、降りた人に配らない',()=>{
  for(const [dealer,won] of [[0,[7,0,8]],[1,[7,0,8]],[2,[8,0,7]]]){
    const r=award([5,5,5],[false,true,false],[5,8,5],dealer)
    assert.deepEqual(r.won,won)
    assert.deepEqual(r.pots[0].shares,won)
  }
})
test('複数の段で対象が変わる。同じ対象のポットは降りた人の拠出で分割しない',()=>{
  const r=award([10,33,27,33,41,3],[false,true,true,false,false,true],[8,9,9,4,4,9],4)
  assert.deepEqual(r.pots.map(p=>p.amount),[53,86,8])
  assert.deepEqual(r.won,[53,0,0,43,51,0])
  assert.deepEqual(award([0,20,10],[true,false,true],[0,0,0],1).won,[0,30,0])
})
test('同点3人の余り2点が席順で回る',()=>{
  assert.deepEqual(award([5,5,5,5],[false,false,false,true],[5,5,5,8],1).won,[7,6,7,0])
})
