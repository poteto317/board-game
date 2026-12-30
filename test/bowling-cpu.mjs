import test from 'node:test'
import assert from 'node:assert/strict'
import {search} from '../lib/bowling/cpu.ts'
import {bowl,scatter,start,validShot} from '../lib/bowling/game.ts'
import {practice} from '../lib/bowling/lesson.ts'
import {total} from '../lib/bowling/score.ts'

function choose(game,level,random){
  const work=search(game,level,random)
  let step=work.next()
  while(!step.done)step=work.next()
  return step.value
}
const seeded=seed=>()=>(seed=seed*48271%2147483647)/2147483647

test('the practice throw strikes',()=>{
  const {game,shot}=practice()
  assert.equal(bowl(game,shot).mark,'strike')
})
test('a strong player can strike a full rack and pick up one pin',()=>{
  const g=start(1)
  assert.equal(bowl(g,choose(g,'hard',()=>.5)).knocked,10)
  for(const pin of [6,9]){
    const one={...g,pins:g.pins.map((_,i)=>i===pin),fresh:false,rolls:[[9]]}
    assert.equal(bowl(one,choose(one,'hard',()=>.5)).knocked,1)
  }
})
test('every level finishes a game with legal throws and stronger ones score more',()=>{
  const average={}
  for(const level of ['easy','normal','hard']){
    let sum=0
    for(const seed of [5,17,29]){
      const random=seeded(seed)
      let g=start(1)
      for(let i=0;i<22&&!g.over;i++){
        const shot=choose(g,level,random)
        assert.ok(validShot(g,shot))
        g=bowl(g,scatter(shot,random)).game
      }
      assert.ok(g.over)
      sum+=total(g.rolls[0])
    }
    average[level]=sum/3
  }
  assert.ok(average.easy<average.hard,JSON.stringify(average))
})