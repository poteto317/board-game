import test from 'node:test'
import assert from 'node:assert/strict'
import {rank} from '../lib/daifugo/cards.ts'
import {deal, start, flip, settle, view, winners} from '../lib/memory/game.ts'
import {observe, choose} from '../lib/memory/cpu.ts'
import {practiceDeck,lessonStep} from '../lib/memory/lesson.ts'

const reveal=(game,a,b)=>flip(flip(game,a),b)
const play=(game,a,b)=>settle(reveal(game,a,b))

test('the four-card lesson guides a miss then two matching pairs',()=>{
  let game=start(practiceDeck(),1)
  const messages=[]
  for(const [i,pos] of [0,1,0,2,1,3].entries()){
    const step=lessonStep(view(game))
    assert.equal(step.hint,pos)
    assert.equal(view(game).cards[step.hint],null)
    messages.push(step.text)
    game=flip(game,step.hint)
    if(i%2===1){
      assert.equal(lessonStep(view(game)).hint,undefined)
      assert.equal(view(game).match,i!==1)
      game=settle(game)
    }
  }
  assert.equal(new Set(messages).size,6)
  assert.equal(lessonStep(view(game)),undefined)
  assert.equal(view(game).over,true)
})

test('short decks have distinct pairs and a full deck allows any two of each rank',()=>{
  for(const size of [12,24,52]){
    const shuffled=new Set()
    for(let i=0;i<15;i++){
      const deck=deal(size)
      assert.equal(deck.length,size)
      assert.equal(new Set(deck).size,size)
      assert.ok(deck.every(n=>Number.isInteger(n)&&n>=0&&n<52))
      for(const group of Object.values(Object.groupBy(deck,rank)))assert.equal(group.length,size===52?4:2)
      shuffled.add(deck.join(','))
    }
    assert.ok(shuffled.size>1)
  }
  const game=play(start([0,1,2,3],1),1,3)
  assert.deepEqual(view(game).cards,[null,'taken',null,'taken'])
  assert.equal(view(play(game,0,2)).over,true)
})

test('flip hides everything except the selected positions and locks until settlement',()=>{
  const first=start([0,5,2,7],2)
  assert.deepEqual(view(first).cards,[null,null,null,null])
  assert.equal(settle(first),first)
  for(const value of [undefined,null,true,-1,0.5,'0',{},4])assert.equal(flip(first,value),first)
  const one=flip(first,0)
  assert.equal(flip(one,0),one)
  assert.equal(settle(one),one)
  assert.deepEqual(view(one).cards,[0,null,null,null])
  const two=flip(one,2)
  assert.equal(flip(two,3),two)
  assert.equal(view(two).match,true)
  assert.equal(two.attempts,1)
  assert.deepEqual(view(two).cards,[0,null,2,null])
  assert.deepEqual(two.scores,[0,0])
  const next=settle(two)
  assert.equal(settle(next),next)
  assert.equal(flip(next,0),next)
  assert.deepEqual(view(next).cards,['taken',null,'taken',null])
  assert.deepEqual(next.scores,[1,0])
  assert.equal(next.turn,0)
  assert.deepEqual(view(first).cards,[null,null,null,null])
})

test('misses pass to the next seat and a tied lead wins together',()=>{
  let game=start([0,5,2,7],4)
  for(const expected of [1,2,3,0]){
    const two=reveal(game,0,1)
    assert.equal(view(two).match,false)
    game=settle(two)
    assert.equal(game.turn,expected)
    assert.deepEqual(view(game).cards,[null,null,null,null])
  }
  const almost=play(play(game,0,1),0,2)
  assert.deepEqual(winners(almost.scores),[1])
  const tied=play(start([0,5,2,7],2),0,2)
  assert.deepEqual(winners(play({...tied,turn:1},1,3).scores),[0,1])
  const alone=play(play(play(start([0,5,2,7],1),0,1),0,2),3,1)
  assert.deepEqual(alone.scores,[2])
  assert.equal(view(alone).over,true)
  assert.equal(alone.attempts,3)
  assert.equal(view(alone).misses,1)
  assert.equal(flip(alone,1),alone)
})

test('CPU observes only public ranks, forgets older positions and removes taken cards',()=>{
  const g=start([0,4,1,7,8,9,12,13,17,18],2)
  let memory=[]
  for(const i of [0,1,2,3,0])memory=observe(memory,view(flip(g,i)),'easy')
  assert.deepEqual(memory,[[3,4],[0,3]])
  const all=g.deck.reduce((seen,_,i)=>observe(seen,view(flip(g,i)),'hard'),[])
  assert.equal(all.length,10)
  assert.equal(observe(all,view(g),'normal').length,8)
  assert.deepEqual(observe(memory,view(play(g,0,2)),'hard'),[[3,4]])
  assert.equal(choose(view(g),memory,()=>0),1)
  assert.equal(choose(view(flip(g,1)),memory,()=>0),3)
  assert.equal(choose(view(g),all,()=>0),0)
  assert.equal(choose(view(flip(g,0)),all,()=>0),2)
  assert.equal(choose(view(reveal(g,0,1)),all),null)
})

test('CPU finishes every size using only the exposed view, including a last unknown card',()=>{
  for(const size of [12,24,52]){
    let game=start(deal(size),2),memory=[]
    for(let count=0;count<3*size&&!view(game).over;count++){
      const board=view(game)
      const pos=choose(board,memory)
      assert.equal(board.cards[pos],null)
      game=flip(game,pos)
      memory=observe(memory,view(game),'hard')
      game=settle(game)
      memory=observe(memory,view(game),'hard')
    }
    assert.equal(view(game).over,true)
    assert.deepEqual(memory,[])
    assert.equal(choose(view(game),memory),null)
  }
})
