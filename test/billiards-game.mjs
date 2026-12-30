import test from 'node:test'
import assert from 'node:assert/strict'
import {rack,shoot,validMove,ownPotted,placed} from '../lib/billiards/game.ts'

// Straight shots along the x axis into layouts that make the result obvious.
const only=map=>Array.from({length:16},(_,i)=>map[i]??null)
const game=(balls,more={})=>({balls:only(balls),players:2,turn:0,groups:[null,null],hand:false,
  shots:1,fouls:0,over:false,winner:null,...more})
const cue={x:500,y:300}
// The object ball sits between the cue and the top middle pocket.
const up={dx:0,dy:-1,power:35}
const lined=n=>({0:cue,[n]:{x:500,y:120}})
const groups=['solid','stripe']
const rest={4:{x:100,y:400},12:{x:900,y:400},8:{x:800,y:100}}

test('the rack holds 16 balls with 8 in the middle',()=>{
  const g=rack(2,1,()=>.3)
  assert.equal(g.balls.filter(Boolean).length,16)
  assert.equal(g.turn,1)
  assert.equal(g.balls[8].y,250)
  assert.equal(g.shots,0)
})
test('invalid moves leave the game alone',()=>{
  const g=game({...lined(1),...rest})
  for(const move of [null,{},{...up,power:0},{...up,power:101},{...up,power:2.5},{dx:NaN,dy:0,power:5},
    {dx:1,dy:1,power:5},{...up,x:100,y:100},{...up,x:100}])assert.equal(shoot(g,move),null)
  const hand={...g,hand:true}
  assert.equal(validMove(hand,{...up,x:500,y:125}),false)
  assert.equal(validMove(hand,{...up,x:-3,y:100}),false)
  assert.equal(validMove(hand,{...up,x:200,y:200}),true)
  assert.equal(shoot({...g,over:true},up),null)
})
test('the first legal pot picks the group and keeps the turn',()=>{
  const {game:next,foul}=shoot(game({...lined(3),...rest}),up)
  assert.equal(foul,false)
  assert.deepEqual(next.groups,['solid','stripe'])
  assert.equal(next.turn,0)
  assert.equal(next.hand,false)
  assert.equal(next.shots,2)
})
test('the break does not pick a group',()=>{
  const {game:next}=shoot(game({...lined(3),...rest},{shots:0}),up)
  assert.deepEqual(next.groups,[null,null])
  assert.equal(next.turn,0)
})
test('a miss passes the turn without a foul when a legal ball is hit',()=>{
  const {game:next,foul}=shoot(game({0:cue,3:{x:500,y:240},...rest}),{dx:0,dy:-1,power:14})
  assert.equal(foul,false)
  assert.equal(next.turn,1)
})
test('fouls: scratch, no contact and the wrong first ball give ball in hand',()=>{
  const cases=[
    shoot(game({0:cue,...rest}),{dx:0,dy:-1,power:40}),
    shoot(game({0:cue,...rest}),{dx:-1,dy:0,power:5}),
    shoot(game({...lined(8),4:rest[4],12:rest[12]},{shots:0}),{dx:0,dy:-1,power:5}),
    shoot(game({...lined(11),...rest,8:rest[8]},{groups}),up)
  ]
  cases[2]=shoot(game({0:cue,8:{x:500,y:240},4:rest[4]}),{dx:0,dy:-1,power:10})
  for(const {game:next,foul} of cases){
    assert.equal(foul,true)
    assert.equal(next.turn,1)
    assert.equal(next.hand,true)
    assert.equal(next.fouls,1)
    assert.ok(next.balls[0])
  }
  assert.equal(cases[3].game.balls[11],null,'a potted ball stays down after a foul')
})
test('the 8 wins only after the whole group and without a foul',()=>{
  const win=shoot(game({...lined(8),12:rest[12]},{groups}),up)
  assert.deepEqual([win.game.over,win.game.winner],[true,0])
  // The group is judged before the shot: any own ball left then means a loss.
  const early=shoot(game({...lined(8),4:rest[4]},{groups}),up)
  assert.equal(early.game.winner,1)
  const open=shoot(game({...lined(8),4:rest[4]}),up)
  assert.equal(open.game.winner,1)
})
test('a foul or a ball left before the shot decides the 8',()=>{
  // The own group is cleared but the cue reaches the other ball first.
  const fouled=shoot(game({0:{x:500,y:300},12:{x:500,y:200},8:{x:500,y:60}},{groups}),{dx:0,dy:-1,power:40})
  assert.deepEqual([fouled.foul,fouled.game.balls[8],fouled.game.winner],[true,null,1])
  // The last own ball and the 8 drop on the same shot.
  const move={dx:0.9728062146853668,dy:-0.23162052730603971,power:90}
  const last={0:{x:260,y:130},4:{x:860,y:30},8:{x:500,y:20}}
  const both=shoot(game({...last,12:{x:900,y:400}},{groups}),move)
  assert.deepEqual([both.foul,both.trace.potted,both.game.winner],[false,[8,4],1])
  const solo=shoot(game(last,{players:1}),move)
  assert.deepEqual([solo.foul,solo.game.over],[false,true])
})
test('the 8 on the break is spotted again',()=>{
  const {game:next}=shoot(game({...lined(8),3:{x:500,y:240},4:rest[4]},{shots:0}),{dx:0,dy:-1,power:45})
  assert.equal(next.over,false)
  assert.ok(next.balls[8])
})
test('solo counts shots, spots an early 8 once and ends when the table is clear',()=>{
  const solo=b=>game(b,{players:1})
  const early=shoot(solo({...lined(8),4:rest[4]}),up)
  assert.equal(early.foul,true)
  assert.equal(early.game.fouls,1)
  assert.ok(early.game.balls[8])
  assert.equal(early.game.turn,0)
  const done=shoot(solo(lined(8)),up)
  assert.deepEqual([done.game.over,done.foul,done.game.shots],[true,false,2])
})
test('own potted balls follow the group',()=>{
  const g=game({0:cue,...rest},{groups})
  assert.equal(ownPotted(g,0),6)
  assert.equal(ownPotted(g,1),6)
  assert.equal(ownPotted(game({0:cue}),0),0)
})
test('placing the cue ball copies the table',()=>{
  const balls=only({0:cue,1:{x:100,y:100}})
  assert.deepEqual(placed(balls,{...up,x:200,y:200})[0],{x:200,y:200})
  assert.deepEqual(placed(balls,up),balls)
  assert.deepEqual(balls[0],cue)
})
