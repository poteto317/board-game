import test from 'node:test'
import assert from 'node:assert/strict'
import {search} from '../lib/billiards/cpu.ts'
import {rack,shoot,validMove} from '../lib/billiards/game.ts'
import {practice} from '../lib/billiards/lesson.ts'

function choose(game,level,random=()=>.5){
  const work=search(game,level,random)
  let step=work.next()
  while(!step.done)step=work.next()
  return step.value
}
function seeded(seed){return ()=>(seed=seed*48271%2147483647)/2147483647}

test('the practice shot pots ball 1',()=>{
  const {game,shot}=practice()
  const {game:next,foul}=shoot(game,shot)
  assert.equal(next.balls[1],null)
  assert.equal(foul,false)
})
test('every level pots an easy ball and keeps the 8',()=>{
  for(const level of ['easy','normal','hard']){
    const {game}=practice()
    const next=shoot(game,choose(game,level)).game
    assert.equal(next.balls[1],null,level)
    assert.ok(next.balls[8],level)
  }
})
test('ball in hand returns a legal placement',()=>{
  const game={...practice().game,hand:true}
  assert.ok(validMove(game,choose(game,'hard')))
})
test('whole games finish with legal moves',()=>{
  for(const level of ['easy','normal','hard']){
    const random=seeded(11)
    let game=rack(2,0,random)
    for(let n=0;n<250&&!game.over;n++){
      const move=choose(game,level,random)
      assert.ok(validMove(game,move),JSON.stringify(move))
      game=shoot(game,move).game
    }
    assert.ok(game.over,level+' did not finish')
  }
})
