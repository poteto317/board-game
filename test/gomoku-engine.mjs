import assert from 'node:assert/strict'
import test from 'node:test'
import {fiveTactic} from '../lib/cpu/gomoku.ts'
import {gomokuProfile} from '../lib/cpu/gomokuProfile.ts'
import {gomokuMove,mate,searchGomoku} from '../lib/cpu/gomokuSearch.ts'
import {gomokuStages} from '../lib/cpu/gomokuStages.ts'
import {initial,play} from '../lib/game.ts'
import {at,positions,seeded} from './gomoku-positions.mjs'

const top=gomokuStages.at(-1),calm={depth:6,nodes:20000,fours:6,noise:0,random:0}
function position(black,white,turn=black.length>white.length?1:0){
  const cells=Array(225).fill('')
  for(const i of black)cells[i]='b'
  for(const i of white)cells[i]='w'
  return {kind:'gomoku',turn,cells,ply:black.length+white.length}
}
const find=(pos,limits=calm,more={})=>searchGomoku(pos,limits,{random:seeded(7),...more})

test('stages are drawn exactly as the chess levels draw them',()=>{
  const old=(n,draw)=>Math.floor(n/1000)+(draw*1000<n%1000?1:0)
  for(const n of [0,1,333,999,1000,4500,8999,9000])for(const draw of [0,.001,.332,.333,.334,.4999,.5,.998,.999,1-2**-32])
    assert.equal(gomokuProfile.stageOf(n,draw),old(n,draw))
  assert.equal(gomokuProfile.index('g1-9000'),9000)
  for(const id of ['g1-9001','g1--1','g1-01','g1-1.5','g1-','c1-1000','g2-1000','easy'])assert.throws(()=>gomokuProfile.index(id),RangeError)
})

test('wins, blocks, open fours and chains of fours are found',()=>{
  const four=[at(3,7),at(4,7),at(5,7),at(6,7)]
  const win=find(position(four,[at(3,8),at(4,8),at(5,8),at(6,8)]))
  assert.equal(win.method,'win')
  assert.ok([at(2,7),at(7,7)].includes(win.move.to))
  // A win comes before a block.
  const block=find(position([...four,at(0,0)],[at(7,7),at(8,2),at(9,4),at(1,12)]))
  assert.deepEqual([block.move.to,block.method],[at(2,7),'block'])
  const open=find(position([at(4,7),at(5,7),at(6,7)],[at(2,2),at(9,9),at(12,3)]))
  assert.ok([at(3,7),at(7,7)].includes(open.move.to))
  assert.equal(open.method,'fork')
  // Two lines of three, each closed at one end, cross in a double four.
  const cross=position([at(5,7),at(6,7),at(7,7),at(8,4),at(8,5),at(8,6)],[at(4,7),at(8,3),at(0,0),at(14,14),at(0,14),at(14,0)])
  assert.deepEqual([find(cross).move.to,find(cross).method],[at(8,7),'fork'])
  // An open three needs an answer on its own line.
  const three=find(position([at(6,7),at(7,7),at(8,7)],[at(7,8),at(3,3)]))
  assert.ok([at(4,7),at(5,7),at(9,7),at(10,7)].includes(three.move.to))
  // Four, forced answer, and only then the double four.
  const chain=position([at(3,3),at(4,3),at(5,3),at(6,5),at(6,6),at(3,6),at(4,6)],[at(2,3),at(6,8),at(2,6),at(12,12),at(12,2),at(13,8),at(10,13)])
  const deep=find(chain,top)
  assert.ok(deep.value>mate-1000,'value '+deep.value)
})

test('a claimed win is really won against the strongest defence',()=>{
  const random=seeded(91)
  let claims=0
  for(const start of positions(60,23)){
    if(start.ply<9||start.ply%4||start.outcome)continue
    const d=find(start,calm)
    if(d.method==='win'||d.value<mate-1000)continue
    claims++
    let pos=play(start,d.move)
    while(!pos.outcome&&pos.ply<start.ply+40)
      pos=play(pos,searchGomoku(pos,pos.turn===start.turn?calm:{...top,nodes:20000},{random}).move)
    assert.equal(pos.outcome?.winner,start.turn,'from '+start.ply+': '+JSON.stringify(d))
  }
  assert.ok(claims>=15,'claims '+claims)
})

test('named reasons pass the same check as the lesson, and replies are playable',()=>{
  const used=new Set(),random=seeded(5)
  let replies=0
  for(const pos of positions(20,77)){
    if(pos.ply%2)continue
    for(const n of [0,2500,4000,6500]){
      const d=gomokuMove(pos,n,{random})
      used.add(d.method)
      assert.equal(pos.cells[d.move.to],'')
      if(d.method==='block'||d.method==='fork')assert.ok(fiveTactic(pos,d.move.to,d.method))
      assert.ok(!d.reply||d.method==='search'&&d.depth>1)
      if(d.reply){
        replies++
        assert.ok(play(play(pos,d.move),d.reply))
      }
    }
  }
  assert.ok(replies>20)
  for(const method of ['opening','center','win','nearby','block','fork','search'])assert.ok(used.has(method),method)
})

test('a position that looks lost is still defended as long as possible',()=>{
  // Both boards have an open three that wins next turn unless it is stopped.
  for(const [moves,stops] of [
    [[112,110,113,111,127,97,83,85,98,128,115,125,84,139,153],[70,126]],
    [[112,110,113,111,97,127,143,145,128,98,115,126,144],[96,160]]
  ]){
    const pos=moves.reduce((p,to)=>play(p,{to}),initial('gomoku'))
    for(let seed=1;seed<=6;seed++){
      const d=searchGomoku(pos,top,{random:seeded(seed)})
      assert.ok(d.value<1000-mate,'a lost position')
      assert.ok(stops.includes(d.move.to),'seed '+seed+' played '+d.move.to)
    }
  }
})

test('the same random numbers give the same move, whatever was searched before',()=>{
  const pos=position([at(7,7),at(8,8),at(6,8)],[at(7,8),at(8,7)])
  const first=find(pos,top)
  find(position([at(3,3)],[at(4,4)]),top)
  assert.deepEqual(find(pos,top),first)
  assert.ok(first.nodes<=top.nodes+1)
})

test('limits stop the search with a legal move from the last finished depth',()=>{
  const pos=position([at(7,7),at(8,8),at(6,8)],[at(7,8),at(8,7)])
  const one=find(pos,{...top,nodes:1})
  assert.deepEqual([one.method,one.depth,one.reply],['search',1,undefined])
  assert.equal(one.move.to,find(pos,{...top,depth:1}).move.to)
  for(const p of positions(6,31)){
    if(p.ply<4)continue
    const d=find(p,top,{time:0,now:()=>5})
    assert.equal(p.cells[d.move.to],'')
    assert.equal(d.reply,undefined)
  }
})

test('the clock also stops the first depth, so a hard position cannot hang',()=>{
  // Crowded boards with many closed threes read the longest chains.
  const heavy={...top,fours:30}
  let stopped=0,most=0
  for(const pos of positions(40,41)){
    if(pos.ply<20||pos.ply%5)continue
    most=Math.max(most,find(pos,{...heavy,nodes:1}).nodes)
    let reads=0
    const d=find(pos,heavy,{time:10,now:()=>reads++?20:0})
    assert.equal(pos.cells[d.move.to],'')
    if(d.method==='quick'){
      stopped++
      assert.ok(d.nodes<=256)
      assert.equal(d.reply,undefined)
    }
  }
  assert.ok(stopped>0,'the largest first depth read '+most+' positions')
})

test('nearly full boards, the last point and an empty board are handled',()=>{
  const cells=Array.from({length:225},(_,i)=>(i%15+2*Math.floor(i/15))%4<2?'b':'w')
  const board=free=>({kind:'gomoku',turn:0,ply:225-free.length,cells:cells.map((c,i)=>free.includes(i)?'':c)})
  const only=find(board([at(9,4)]))
  assert.deepEqual([only.move.to,only.method],[at(9,4),play(board([at(9,4)]),{to:at(9,4)}).outcome.winner===0?'win':'only'])
  for(const free of [[0,224],[0,1,2],[30,97,110,200]])for(const n of [0,4500,9000])
    assert.ok(free.includes(gomokuMove(board(free),n,{random:seeded(3)}).move.to))
  assert.deepEqual(find(initial('gomoku'),top).move,{to:112})
  assert.equal(find(initial('gomoku'),top).method,'center')
  assert.equal(gomokuMove(initial('gomoku'),0,{random:seeded(3)}).method,'opening')
})
