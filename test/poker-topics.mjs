import assert from 'node:assert/strict'
import test from 'node:test'
import {classify,handTopics} from '../lib/poker/topics.ts'
import {replay} from '../lib/poker/replay.ts'
import {analyze} from '../lib/poker/review.ts'
import {examples} from './poker-history-scenes.mjs'

function hand(i){
  const tape=examples[i],game=replay(tape),worker=analyze(game)
  let r
  do{r=worker.next()}while(!r.done)
  return handTopics(tape.result,game,r.value)
}

test('classify uses the pre-decision call, including an exact half pot or a short stack',()=>{
  const v=replay(examples[1]).frames[1]
  function topic(stage,price,stack=1000){
    return classify({...v,stage,turn:0,seat:0,price,street:[0,price],paid:[100-price,price],stack:[stack,900]})
  }
  assert.equal(topic('draw',0),'exchange')
  assert.equal(topic('preflop',0),'opening')
  assert.equal(topic('preflop',49),'opening')
  assert.equal(topic('preflop',50),'pressure')
  assert.equal(topic('flop',0),'middle')
  assert.equal(topic('turn',0),'middle')
  for(const stage of ['flop','turn','river','final']){
    assert.equal(topic(stage,49),'response')
    assert.equal(topic(stage,50),'pressure')
    assert.equal(topic(stage,51),'pressure')
    assert.equal(topic(stage,10,10),'pressure')
    assert.equal(topic(stage,30,9),'pressure')
    assert.equal(topic(stage,10,11),'response')
  }
  assert.equal(topic('river',0),'closing')
  assert.equal(topic('final',0),'closing')
})

test('topics count all personal decisions once, retaining only the original mistakes in drill order',()=>{
  const h=hand(0)
  assert.equal(h.counts.middle,2)
  assert.equal(h.spots.length,4)
  assert.deepEqual(h.spots.map(({topic,item})=>[topic,item.finding.step]),
    [['pressure',24],['middle',12],['middle',18],['opening',4]])
  const d=hand(1)
  assert.deepEqual(d.spots.map(s=>s.topic),['exchange','opening','closing'])
  for(const i of [0,1,2,3,5,6,7]){
    const h=hand(i),t=examples[i],game=replay(t)
    assert.equal(Object.values(h.counts).reduce((a,b)=>a+b,0),game.moves.filter(Boolean).length)
    assert.ok(h.spots.every(s=>s.item.seat===t.seat&&s.item.finding.mistake))
    assert.ok(!('frames' in h))
  }
  assert.equal(hand(2).spots.length,0)
  assert.equal(hand(5).counts.pressure,1)
  assert.equal(hand(5).spots.length,0)
  const close=hand(6)
  assert.equal(close.counts.middle,2)
  assert.deepEqual(close.spots.map(s=>s.topic),['closing'])
})
