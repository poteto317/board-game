import test from 'node:test'
import assert from 'node:assert/strict'
import {endRound} from '../lib/tableRound.ts'

const playing={game:{outcome:null},votes:[],round:1}
const next=round=>({game:{outcome:null},votes:[],round})

test('a table resigns, votes twice for a rematch and leaves moves to the game',()=>{
  assert.equal(endRound(playing,'move',0,5,next),'move')
  assert.equal(endRound(playing,'rematch',0,5,next),'invalid')
  const over=endRound(playing,'resign',0,5,next)
  assert.deepEqual([over.game.outcome,over.finished.at],[{winner:1,reason:'投了'},5])
  assert.equal(endRound(over,'move',1,6,next),'invalid')
  const voted=endRound(over,'rematch',1,6,next)
  assert.deepEqual(voted.votes,[1])
  assert.equal(endRound(voted,'rematch',1,7,next),voted)
  assert.equal(endRound(voted,'rematch',0,7,next).round,2)
})
