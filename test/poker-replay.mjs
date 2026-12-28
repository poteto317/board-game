import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,step} from '../lib/poker/round.ts'
import {capture,replay} from '../lib/poker/replay.ts'
import {view} from '../lib/poker/view.ts'
import {pack,shuffled} from '../lib/poker/cards.ts'
import {act,passive,seeded} from './poker-helpers.mjs'

function result(r,seat=0){
  return {id:'e'.repeat(32),at:1234,mode:'online',variant:r.variant,count:r.count,
    level:'normal',bots:0,delta:r.result.delta[seat]}
}
const tapeFor=(r,i=0)=>capture(r,i,result(r,i))
const start=(variant='holdem')=>deal(2,variant,{deck:pack,dealer:0})
function compare(states){
  const final=states.at(-1)
  for(let seat=0;seat<final.count;seat++){
    const tape=JSON.parse(JSON.stringify(tapeFor(final,seat)))
    assert.deepEqual(tape.hand,states[0].hands[seat])
    assert.deepEqual(tape.shown,view(final,seat).shown.map((cards,i)=>i===seat?null:cards))
    assert.deepEqual(Object.keys(tape).sort(),['version','result','seat','dealer','start','hand',
      ...(tape.after?['after']:[]),'board','shown','moves'].sort())
    const {frames,moves}=replay(tape,result(final,seat))
    assert.equal(frames.length,states.length)
    assert.equal(moves.length,states.length-1)
    for(const [i,r] of states.entries()){
      const f=frames[i]
      // The owner can still see their own hand on a folded seat.
      assert.deepEqual(f,{...view(r,seat),hand:r.hands[seat]})
      if(!r.result)assert.ok(f.shown.every(h=>h===null))
      if(i&&states[i-1].turn===seat){
        const next=step(states[i-1],seat,moves[i-1],seeded(7))
        assert.deepEqual(next.log,r.log)
        if(moves[i-1].key==='draw'){
          assert.deepEqual(moves[i-1].cards,states[i-1].hands[seat].filter(c=>!r.hands[seat].includes(c)))
        }
      }
    }
  }
}

test('2～6席の本人別の公開情報とチップを本編の全手と照合',()=>{
  for(const variant of ['holdem','draw'])for(let n=2;n<=6;n++){
    for(let j=0;j<3;j++){
      const rand=seeded(n*13+j)
      let r=deal(n,variant,{dealer:rand(n),deck:shuffled(pack,rand)})
      const states=[r]
      while(!r.result){
        if(r.stage==='draw'){
          const cards=r.hands[r.turn].slice(0,j===1?5:j===2?rand(6):0).reverse()
          r=step(r,r.turn,{key:'draw',cards},rand)
        }else if(j===2&&r.log.length===2)r=act(r,'fold')
        else if(j===0&&r.log.length===2)r=act(r,'raise',1000)
        else if(j===1&&r.stage==='flop'&&!r.price)r=act(r,'raise',50)
        else r=passive(r)
        states.push(r)
      }
      compare(states)
    }
  }
})

test('途中でフォールドした本人は交換札を振り返れるが、相手に未公開札を送らない',()=>{
  const states=[start('draw')]
  const add=r=>states.push(r)
  add(passive(states.at(-1)))
  add(passive(states.at(-1)))
  const first=states.at(-1)
  add(act(first,'draw',first.hands[1].slice(0,2)))
  add(act(states.at(-1),'draw',[]))
  add(act(states.at(-1),'check'))
  add(act(states.at(-1),'raise',100))
  add(act(states.at(-1),'fold'))
  const r=states.at(-1)
  compare(states)
  assert.equal(tapeFor(r,0).after,undefined)
  assert.deepEqual(tapeFor(r,1).after,r.hands[1])
  assert.deepEqual(tapeFor(r,0).shown,[null,null])
  assert.ok(!('beforeDraw' in view(r,0)))
  assert.ok(!('beforeDraw' in first))
  const legacy={...r,beforeDraw:undefined}
  assert.equal(tapeFor(legacy,1),undefined)
  assert.ok(replay(tapeFor(legacy,0)))
  assert.equal(capture(first,0,result(r)),undefined)
})

test('6人で再利用された本人の捨て札は後続の席の公開時のみ再登場できる',()=>{
  const rand=seeded(27)
  let r=deal(6,'draw',{dealer:5,deck:pack})
  const init=r
  while(!r.result)r=r.stage==='draw'?step(r,r.turn,{key:'draw',cards:r.hands[r.turn]},rand):passive(r)
  const used=init.hands.findIndex(h=>h.some(c=>r.hands[4].includes(c)||r.hands[5].includes(c)))
  assert.ok(used>=0&&used<4)
  const tape=tapeFor(r,used)
  assert.deepEqual(replay(tape).frames.at(-1).result,r.result)
  const invalid=structuredClone(tape)
  const before=[0,1,2,3].find(i=>i!==used)
  invalid.hand[0]=r.hands[before][0]
  assert.equal(replay(invalid),null)
})

test('ブラインドだけで終了したとき、開始と精算を分ける',()=>{
  const r=deal(2,'holdem',{stack:[1,1999],dealer:0,deck:pack})
  const {frames,moves}=replay(tapeFor(r))
  assert.deepEqual(moves,[])
  assert.equal(frames.length,2)
  assert.equal(frames[0].stage,'preflop')
  assert.deepEqual(frames[0].stack,[0,1979])
  assert.deepEqual(frames[0].board,[])
  assert.deepEqual(frames[0].shown,[null,null])
  assert.deepEqual(frames.at(-1),view(r,0))
})

test('異なる履歴、重複・非公開の札、崩れた順序や精算を拒否する',()=>{
  const r=act(start(),'fold'),t=tapeFor(r)
  const wrong=[{deck:pack},{version:2},{seat:2},{dealer:0.5},{start:[2,1]},{start:[-3,2003]},
    {result:{...t.result,delta:30}},{hand:[2,2]},{hand:[52,1]},{hand:[null,4]},{board:[4]},
    {shown:[[5,7],null]},{shown:[null,[4,5]]},{after:[2,7]},{shown:null},{moves:[]},
    {moves:[...t.moves,'fold']},{moves:['check']},{moves:[{to:21}]},{moves:[{draw:0}]},
    {moves:[{to:40,name:'秘密'},'fold']},{moves:[null]},{moves:Array(1025).fill('call')}]
  for(const data of [null,{},true,[],...wrong.map(w=>({...t,...w}))])assert.equal(replay(data),null)
  for(const change of [{id:'1'.repeat(32)},{at:3000},{level:'easy'},{bots:1},{delta:111}]){
    assert.equal(replay(t,{...t.result,...change}),null)
  }
  let draw=start('draw')
  while(!draw.result)draw=draw.stage==='draw'?act(draw,'draw',draw.hands[draw.turn].slice(2)):passive(draw)
  const a=tapeFor(draw),swap=a.after.slice()
  ;[swap[0],swap[1]]=[swap[1],swap[0]]
  for(const patch of [{after:null},{after:a.hand},{after:swap},{after:[...a.after.slice(0,4),a.shown[1][3]]},
    {shown:[null,null]},{shown:[null,{}]},{hand:[1,1,2,3,4]},{moves:a.moves.map(x=>x.draw?{draw:6}:x)}]){
    assert.equal(replay({...a,...patch}),null)
  }
})
