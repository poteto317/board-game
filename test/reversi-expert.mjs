import assert from 'node:assert/strict'
import test from 'node:test'
import {initial,legal,play} from '../lib/game.ts'
import {diskScores} from '../lib/cpu/reversi.ts'
import {Board} from '../lib/cpu/reversiBits.ts'
import {trialRandom} from '../scripts/reversi/match.mjs'

function* positions(games){
  for(let g=0;g<games;g++){
    let pos=initial('reversi')
    const tape=trialRandom('expert rules',g,0)
    while(!pos.outcome){
      yield pos
      const moves=legal(pos)
      pos=play(pos,{to:moves[Math.floor(tape.at(pos.ply)()*moves.length)]})
    }
  }
}

function squares(low,high){
  return Array.from({length:64},(_,i)=>i).filter(i=>((i<32?low:high)>>>i)&1)
}

test('moves and captures across ranks, files, half-boards and corners match the game for both colours',()=>{
  const next=new Board()
  let pass=0,over=0
  for(const pos of positions(16)){
    const board=new Board().load(pos)
    const options=legal(pos)
    assert.deepEqual(squares(board.low,board.high),options)
    for(const to of options){
      board.play(to,next)
      const t=play(pos,{to})
      const them=pos.turn?'b':'w'
      const ours=pos.turn?'w':'b'
      assert.deepEqual(squares(next.p,next.q),t.cells.flatMap((c,i)=>c===them?[i]:[]))
      assert.deepEqual(squares(next.o,next.r),t.cells.flatMap((c,i)=>c===ours?[i]:[]))
      if(t.outcome)over++
      if(t.passed!==undefined)pass++
      if(t.outcome||t.passed!==undefined)assert.equal(next.low|next.high,0)
    }
  }
  assert.ok(over>0&&pass>0)
})

test('expert finishes by disc margin including forced passes, and returns only legal replies',async()=>{
  const {expertMove}=await import('../lib/cpu/reversiExpert.ts')
  let checked=0,only=0
  for(const pos of positions(15)){
    if(pos.ply<52)continue
    const before=structuredClone(pos)
    const choice=expertMove(pos,2,()=>.372)
    assert.deepEqual(before,pos)
    const {scores,exact}=diskScores(pos)
    assert.ok(exact)
    assert.equal(scores.find(s=>s.to===choice.move.to).value,scores[0].value)
    if(scores.length===1){only++;assert.equal(choice.method,'only')}
    else{
      assert.equal(choice.method,'endgame')
      const after=play(pos,choice.move)
      if(choice.reply){
        assert.notEqual(after.turn,pos.turn)
        assert.ok(legal(after).includes(choice.reply.to))
      }
      checked++
    }
  }
  assert.ok(checked>40&&only>0)
})

test('a completed iteration survives a tiny search budget, without touching an unrelated position',async()=>{
  const {expertMove,searchMove}=await import('../lib/cpu/reversiExpert.ts')
  const pos=[...positions(1)][18]
  const run=(depth,nodes)=>searchMove(pos,{depth,nodes,end:12,noise:0},()=>.21)
  const legalMoves=legal(pos)
  assert.ok(legalMoves.length>3)
  const shallow=run(1,100)
  assert.equal(shallow.method,'onePly')
  assert.deepEqual(run(7,legalMoves.length+2),shallow)
  assert.ok(legalMoves.includes(run(7,0).move.to))
  const first=run(5,14000)
  expertMove(initial('reversi'),2,()=>.62)
  assert.deepEqual(run(5,14000),first)
  assert.throws(()=>expertMove({...pos,cells:Array(64).fill('w')},1,()=>.6),/legal/i)
  assert.throws(()=>expertMove(pos,-1,()=>.8),/stage/i)
})

test('the evaluation changes sign with the player and respects all board edges',async()=>{
  const {heuristic}=await import('../lib/cpu/reversiEval.ts')
  const board=new Board(),other=new Board()
  for(const pos of positions(2)){
    const score=heuristic(board.load(pos),60-pos.ply)
    const reverse=heuristic(other.load({...pos,turn:1-pos.turn}),60-pos.ply)
    assert.ok(Number.isInteger(score))
    assert.equal(score+reverse,0)
    for(const f of [i=>63-i,i=>(i%8)*8+(i>>3),i=>i^7]){
      const mirror={...pos,cells:pos.cells.map((_,i)=>pos.cells[f(i)])}
      assert.equal(heuristic(other.load(mirror),60-pos.ply),score)
    }
  }
})

test('a game ending early scores the remaining discs instead of inventing a reply',async()=>{
  const {expertMove}=await import('../lib/cpu/reversiExpert.ts')
  const cells=Array(64).fill('')
  cells[0]=cells[7]='b';cells[1]=cells[6]=cells[5]='w'
  const pos={kind:'reversi',turn:0,cells,ply:1}
  assert.deepEqual(legal(pos),[2,4])
  const chosen=expertMove(pos,2,()=>.12)
  const next=play(pos,chosen.move)
  assert.equal(next.passed,1)
  assert.equal(chosen.reply,undefined)
  const last=expertMove(next,2,()=>.7)
  assert.equal(last.method,'only')
  assert.equal(play(next,last.move).outcome.winner,0)
})

test('master profiles use canonical IDs and switch on the actual draw of each move',async()=>{
  const {masterIndex,profileStrength}=await import('../lib/cpu/reversiProfile.ts')
  const {masterMove,expertMove,stages}=await import('../lib/cpu/reversiExpert.ts')
  assert.deepEqual(profileStrength('v2-4096'),{level:'hard',reversiId:'v2-4096'})
  assert.equal(masterIndex('v2-0'),0)
  const ceiling=4096*(stages.length-1)
  assert.equal(masterIndex('v2-'+ceiling),ceiling)
  for(const bad of ['v1-123','v2-','v2--1','v2-00','v2-01','v2-1.5','v2-1e2','v2-'+(ceiling+4096),'v2-0 ']){
    assert.throws(()=>masterIndex(bad))
  }
  const pos=[...positions(1)][13]
  for(const [draw,stage] of [[.5,0],[.5-1/4096,1],[0,1],[.999,0]]){
    const tail=trialRandom('selector',0,0)
    const other=tail.at(13)
    let first=true
    const result=masterMove(pos,2048,()=>{if(first){first=false;return draw}return other()})
    assert.deepEqual(result,expertMove(pos,stage,tail.at(13)))
    assert.equal(result.method,stage?'search':'onePly')
  }
})

test('the candidate schedule changes only its own decisions and preserves ordinary endpoints',async()=>{
  const {duel}=await import('../scripts/reversi/match.mjs')
  const {masterMove}=await import('../lib/cpu/reversiExpert.ts')
  const seed='v2-matches'
  const ids=['v2-2048','v2-5090']
  for(const deep of [0,1]){
    const seats=[new Uint8Array(60).fill(deep),new Uint8Array(60).fill(deep)]
    const expected=[0,1].map(seat=>{
      let pos=initial('reversi')
      const tape=trialRandom(seed,0,seat)
      while(!pos.outcome){
        const opponent=pos.turn!==seat
        const choice=masterMove(pos,opponent?5090:4096*deep,tape.at(pos.ply,+opponent))
        pos=play(pos,choice.move)
      }
      return pos.outcome.winner===null?1:pos.outcome.winner===seat?2:0
    })
    assert.deepEqual(duel(...ids,seed,0,null,null,seats),expected)
    assert.deepEqual(duel('v2-'+4096*deep,ids[1],seed,0,null),expected)
  }
})

test('noiseless four-ply search and its reply agree with a plain rules-based minimax',async()=>{
  const {heuristic}=await import('../lib/cpu/reversiEval.ts')
  const {searchMove}=await import('../lib/cpu/reversiExpert.ts')
  // Use the game's ordinary rules and no pruning, transpositions, or move ordering.
  const board=new Board()
  function evaluate(pos,side,depth){
    if(pos.outcome){
      const own=side===0?'b':'w'
      const diff=pos.cells.reduce((s,c)=>s+(!c?0:c===own?1:-1),0)
      return Math.sign(diff)*30000+diff
    }
    if(!depth)return (side===pos.turn?1:-1)*heuristic(board.load(pos),60-pos.ply)
    const scores=legal(pos).map(to=>evaluate(play(pos,{to}),side,depth-1))
    return side===pos.turn?Math.max(...scores):Math.min(...scores)
  }
  for(const pos of positions(1)){
    if(![5,11,24,37,46].includes(pos.ply))continue
    const decision=searchMove(pos,{depth:4,noise:0,end:0,nodes:200000},()=>0)
    const value=evaluate(pos,pos.turn,4)
    const child=play(pos,decision.move)
    assert.equal(evaluate(child,pos.turn,3),value)
    if(!child.outcome&&child.turn!==pos.turn&&legal(pos).length>1)
      assert.equal(evaluate(play(child,decision.reply),pos.turn,2),value)
  }
})

test('the wide upper band varies between 5-ply and 9-ply choices without aliasing either endpoint',async()=>{
  const {masterIndex}=await import('../lib/cpu/reversiProfile.ts')
  const {masterStage,masterMove,expertMove}=await import('../lib/cpu/reversiExpert.ts')
  const n=masterIndex('v2-22528')
  assert.equal(masterStage(n,.5),5)
  assert.equal(masterStage(n,.49),3)
  assert.equal(masterStage(n,.99,1),3)
  assert.equal(masterStage(20480,0,1),5)
  assert.equal(masterStage(24575,0),3)
  assert.throws(()=>masterIndex('v2-24576'))
  const pos=[...positions(1)][53]
  for(const [draw,stage] of [[.49,3],[.5,5]]){
    let first=true
    const pick=()=>{if(first){first=false;return draw}return .2}
    assert.deepEqual(masterMove(pos,n,pick),expertMove(pos,stage,()=>.2))
  }
})
