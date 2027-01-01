import assert from 'node:assert/strict'
import test from 'node:test'
import {goProfile} from '../lib/cpu/goProfile.ts'
import {goMove,searchGo} from '../lib/cpu/goSearch.ts'
import {goStages} from '../lib/cpu/goStages.ts'
import {countGo,goLegal} from '../lib/go.ts'
import {initial,play} from '../lib/game.ts'
import {diagram,games,seeded} from './go-positions.mjs'

const some={playouts:400,random:0}
const find=(pos,limits=some,options={})=>searchGo(pos,limits,{random:seeded(7),...options})
const finished=[
  '.X.XO.O..','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O']

test('IDs select stages and reject anything else',()=>{
  assert.equal(goStages.length,10)
  assert.deepEqual(goStages.map(s=>s.level),['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard'])
  assert.equal(goProfile.index('i1-9000'),9000)
  for(const id of ['i1-9001','i1--1','i1-01','i1-','g1-1000','hard'])assert.throws(()=>goProfile.index(id),RangeError)
})

test('it captures, saves stones and does not fill its own eyes',()=>{
  // Two stones have a single liberty. Taking them, or adding a third, decides
  // the centre.
  const contact=diagram(['.........','.........','..OXX....','.OXOO....','..XOOX...','..OXX....','.........','..O...X..','.........'])
  for(let seed=1;seed<7;seed++)for(const turn of [0,1])
    assert.equal(searchGo({...contact,turn},some,{random:seeded(99*seed)}).move.to,32)
  const eyes=diagram(['.X.XO....','XXXXO....','OOOOO....','.........','.........','.........','.........','.........','.........'])
  for(let seed=1;seed<9;seed++)assert.ok(![0,2].includes(searchGo(eyes,some,{random:seeded(seed)}).move.to))
})

test('it never plays a forbidden point, and replies are legal, in whole random games',()=>{
  const random=seeded(5),used=new Set()
  let replies=0
  for(const [size,count,every] of [[9,6,3],[13,1,11],[19,1,60]])for(const {pos,legal} of games(size,count,2)){
    if(pos.ply%every)continue
    for(const n of [0,3000,5000]){
      const d=goMove(pos,n,{random})
      used.add(d.method)
      if(d.move.control){assert.ok(['noGain','longGame','answerPass'].includes(d.method));continue}
      assert.ok(legal.includes(d.move.to))
      assert.ok(['goPool','goReply'].includes(d.method))
      if(d.reply){
        assert.equal(d.method,'goReply')
        replies++
        assert.ok(play(play(pos,d.move),d.reply))
      }
    }
  }
  assert.ok(replies>100)
  for(const method of ['goPool','goReply','noGain','longGame'])assert.ok(used.has(method),method)
})

test('it never takes a ko back at once, although it would like to',()=>{
  let wanted=0
  for(const {pos,legal} of games(9,60,13)){
    if(!pos.go.previous)continue
    const free={...pos,go:{...pos.go,previous:undefined}}
    const [banned]=goLegal(free).filter(i=>!legal.includes(i))
    if(banned===undefined)continue
    const pick=p=>searchGo(p,{playouts:60,random:0},{random:seeded(99)}).move.to
    assert.notEqual(pick(pos),banned)
    if(pick(free)===banned)wanted++
  }
  assert.ok(wanted>2,wanted+' kos')
})

test('it passes on a finished board, after a pass and in an endless game only',()=>{
  const pass={to:-1,control:'pass'},over=diagram(finished)
  assert.deepEqual([find(over).move,find(over).method],[pass,'noGain'])
  assert.deepEqual([find({...over,turn:1}).move,find({...over,turn:1}).method],[pass,'noGain'])
  const open=play(play(initial('go'),{to:40}),{to:20})
  assert.equal(find(open).method,'goReply')
  assert.equal(find(play(open,{control:'pass',to:-1})).method,'answerPass')
  assert.equal(find({...open,ply:163}).method,'longGame')
  // One point is left. Whoever takes it wins by half a point, so do not pass.
  const rows=['.XXXO.O.O','XXXXOOOOO','.XXXO.O.O','XX..OOOOO','.XXXO.O.O','XXXXOOOOO','.XXXO.O.O','XXXXOOOOO','.XXXO.O.O']
  {
    const last=diagram(rows,1)
    last.go.captures=[11,0]
    const [black,white]=countGo(play(last,{to:30})).totals
    assert.equal(white-black,.5)
    for(let seed=1;seed<6;seed++)assert.equal(searchGo(last,some,{random:seeded(99*seed)}).method,'goReply')
  }
  // A boundary worth several points is still open.
  const border=diagram(['.X.XO.O..','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXX...OOO','.X.....O.','XXXX.OOOO','.X.X.O.O.'])
  assert.equal(find(border).method,'goReply')
})

test('the same random numbers give the same move, and the number of playouts follows the board',()=>{
  const pos=play(play(initial('go'),{to:40}),{to:20})
  assert.deepEqual(find(pos),find(pos))
  assert.deepEqual([9,13,19].map(n=>find(initial('go',n),{playouts:100,random:0}).playouts),[100,60,30])
  assert.equal(find(initial('go',19),{playouts:1,random:0}).playouts,1)
})

test('the clock can stop it at any moment, and an unfinished estimate never passes',()=>{
  const over=diagram(finished),legal=goLegal(over)
  const clock=steps=>{let i=0;return ()=>steps[Math.min(i++,steps.length-1)]}
  const at=(time,now)=>find(over,some,{time,now})
  const none=at(0,()=>5)
  assert.deepEqual([none.method,none.playouts,none.reply],['goReply',0,undefined])
  assert.ok(legal.includes(none.move.to))
  // The estimate stops at half of the time and leaves the rest to the search.
  let reads=0
  const half=at(100,()=>reads++)
  assert.equal(half.method,'goReply')
  assert.ok(half.playouts>=45&&half.playouts<=50,half.playouts+' playouts')
  // All estimates finish, but not a single playout of the search.
  const late=at(100,clock([...Array(201).fill(0),200]))
  assert.deepEqual([late.method,late.playouts],['goReply',0])
  const plenty=at(1e6,()=>0)
  assert.equal(plenty.method,'noGain')
  // Without a limit the clock is not touched.
  find(over,some,{now:()=>assert.fail('read the clock')})
})

test('more playouts win more games',()=>{
  const random=seeded(77)
  let won=0
  for(let g=0;g<8;g++){
    let pos=initial('go'),passes=0
    while(passes<2&&pos.ply<243){
      const view={...pos,go:{...pos.go,passes:0}}
      const d=searchGo(view,pos.turn===g%2?some:{playouts:20,random:0},{random})
      passes=d.move.control?passes+1:0
      pos=play(pos,d.move)
    }
    const stones=c=>pos.cells.filter(x=>x===c).length
    if(stones(g%2?'w':'b')>stones(g%2?'b':'w'))won++
  }
  assert.ok(won>=6,won+' of 8')
})
