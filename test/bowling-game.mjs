import test from 'node:test'
import assert from 'node:assert/strict'
import {bowl,scatter,start,validShot,winners} from '../lib/bowling/game.ts'

const strike={x:0,aim:2.5,curve:0,power:60}
const miss={x:18,aim:21,curve:100,power:20}

test('only complete throws within range are accepted',()=>{
  const g=start(2)
  for(const bad of [null,{},{...strike,x:19},{...strike,x:NaN},{...strike,aim:-22},{...strike,curve:101},
    {...strike,curve:.5},{...strike,power:0},{...strike,power:101},{...strike,power:2.5},{...strike,x:'0'}]){
    assert.equal(validShot(g,bad),false)
    assert.equal(bowl(g,bad),null)
  }
  assert.equal(validShot({...g,over:true},strike),false)
  assert.ok(validShot(g,{x:-18,aim:21,curve:-100,power:1}))
})
test('a harder throw strays further and stays on the lane',()=>{
  assert.equal(scatter(strike,()=>.5).aim,2.5)
  assert.ok(Math.abs(scatter(strike,()=>1).aim-2.5-1.36)<1e-9)
  assert.ok(Math.abs(scatter({...strike,power:1},()=>0).aim-2.5+.416)<1e-9)
  assert.equal(scatter({...strike,aim:21},()=>1).aim,21)
})
test('turns change after each frame and pins stand again',()=>{
  const first=bowl(start(3,1),strike)
  assert.deepEqual([first.knocked,first.mark,first.game.turn,first.game.n],[10,'strike',2,1])
  assert.ok(first.game.pins.every(Boolean))
  const one=bowl(first.game,miss)
  assert.deepEqual([one.mark,one.game.turn,one.game.fresh],['gutter',2,false])
  const two=bowl(one.game,strike)
  // Ten pins with the second ball of a frame make a spare, not a strike.
  assert.deepEqual([two.mark,two.game.turn],['spare',0])
})
test('the tenth frame resets the rack and the game ends after everyone',()=>{
  let g={...start(1),rolls:[Array(18).fill(0)]}
  g=bowl(g,strike).game
  assert.deepEqual([g.over,g.fresh,g.turn],[false,true,0])
  const second=bowl(g,strike)
  assert.equal(second.mark,'strike')
  const third=bowl(second.game,miss)
  assert.equal(third.game.over,true)
  assert.equal(third.game.rolls[0].length,21)
  assert.deepEqual(winners({...start(3),rolls:[[5],[7],[7]]}),[1,2])
})