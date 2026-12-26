import test from 'node:test'
import assert from 'node:assert/strict'
import {games,play} from '../lib/game.ts'
import {levels} from '../lib/cpu/level.ts'
import {start,localTurn,takeBack,surrender} from '../lib/local.ts'
import {newResultId,localResult,onlineResult,mergeResults,summarize,byLevel,rateText,resultType,validResult} from '../lib/results.ts'
import {parsePending} from '../lib/resultStore.ts'

test('5 games × 3 CPU levels × 2 seats record the human result, once',()=>{
  const rows=[]
  for(const kind of games)for(const level of levels)for(const human of [0,1]){
    const t=start(kind,kind==='go'?13:undefined,{level,human})
    assert.equal(localResult(t),null)
    assert.match(t.id,/^[a-f0-9]{32}$/)
    const lost=localResult(surrender(t),100+rows.length)
    assert(validResult(lost))
    assert.equal(lost.side,human)
    assert.equal(lost.level,level)
    assert.equal(lost.kind,kind)
    assert.equal(lost.mode,'cpu')
    assert.equal(lost.size,kind==='go'?13:undefined)
    assert.equal(resultType(lost),'loss')
    assert.equal(resultType({...lost,winner:human}),'win')
    rows.push(lost)
  }
  assert.equal(new Set(rows.map(r=>r.id)).size,30)
  const stored=mergeResults([],rows)
  assert.equal(stored[0].at,129)
  assert.deepEqual(mergeResults(stored,[...rows,{...rows[0],at:600}]),stored)
  for(const level of levels)assert.equal(byLevel(stored,level).losses,10)
})

test('undo, unfinished games and replay get the correct identity',()=>{
  let t=start('gomoku',undefined,{human:0,level:'normal'})
  const id=t.id
  const back=takeBack(localTurn(t,{to:112}))
  assert.equal(back.id,id)
  assert.equal(localResult(back),null)
  for(const to of [112,127,111,126,113,128,114,129,110]){
    assert.equal(localResult(t),null)
    t=localTurn(t,{to},t.pos.turn===1)
  }
  const r=localResult(t,1234)
  assert.equal(r.id,id)
  assert.equal(r.at,1234)
  assert.equal(r.ply,9)
  assert.equal(resultType(r),'win')
  assert.notEqual(start('gomoku',undefined,t.cpu).id,r.id)
  assert.equal(localResult({...t,id:undefined}),null)
})

test('Go review and changes are not results until accepted',()=>{
  let t=start('go',19,{human:0,level:'hard'})
  t=localTurn(t,{to:0})
  t=localTurn(t,{to:190},true)
  t=localTurn(t,{to:-1,control:'pass'})
  t=localTurn(t,{to:-1,control:'pass'},true)
  assert.equal(localResult(t),null)
  t=localTurn(t,{to:190,control:'mark'})
  assert.equal(localResult(t),null)
  const final=localResult(localTurn(t,{to:-1,control:'accept'}))
  assert.equal(final.size,19)
  assert.equal(resultType(final),'win')
})

test('draws count toward total, never the denominator, zero wins differs from no decisions',()=>{
  const base=localResult(surrender(start('chess',undefined,{human:1,level:'hard'})))
  const draw={...base,winner:null},win={...base,winner:1}
  assert.equal(rateText(summarize([])),'—')
  assert.equal(rateText(summarize([draw])),'—')
  assert.equal(rateText(summarize([base])),'0%')
  assert.equal(rateText(summarize([draw,win])),'100%')
  const s=summarize([base,win,draw,base,draw])
  assert.deepEqual(s,{played:5,wins:1,losses:2,draws:2,rate:1/3})
  assert.equal(rateText(s),'33.3%')
  assert.equal(rateText(byLevel([base,win,draw,{...base,level:'easy'},{...base,mode:'online',level:undefined}],'hard')),'50%')
})

test('shared results count by seat, online by own side, no room credentials or game data',()=>{
  const t=surrender(start('chess'))
  const r=localResult(t)
  assert.equal(r.mode,'shared')
  assert.equal(rateText(summarize([r],0)),'0%')
  assert.equal(rateText(summarize([r],1)),'100%')
  const room={code:'012345',token:'private',side:1,paired:true,game:t.pos}
  assert.equal(onlineResult(room),null)
  const finished={id:newResultId(),at:4500}
  assert.equal(onlineResult({...room,paired:false,finished}),null)
  assert.equal(onlineResult({...room,game:play(start('chess').pos,{from:52,to:36}),finished}),null)
  const online=onlineResult({...room,finished})
  assert.deepEqual(online,{...finished,kind:'chess',mode:'online',ply:0,reason:'投了',side:1,winner:1})
  assert.equal(resultType(online),'win')
  assert.equal(resultType(onlineResult({...room,side:0,finished})),'loss')
  assert.equal(mergeResults([online],[onlineResult({...room,finished})]).length,1)
  assert.equal(mergeResults([online],[onlineResult({...room,finished:{...finished,id:newResultId()}})]).length,2)
})

test('bad or obsolete entries are skipped, intact entries survive',()=>{
  const r=localResult(surrender(start('go',9,{human:0,level:'easy'})))
  assert.deepEqual(parsePending(JSON.stringify(r)),r)
  assert.equal(parsePending('{'),null)
  const bad=[null,[],true,'wrong',...Object.entries({id:'bad',kind:'test',at:1e18,mode:'local',winner:2,
    side:4,reason:{},ply:-1,level:'other',size:11}).map(([k,v])=>({...r,[k]:v}))]
  for(const v of bad)assert.equal(parsePending(JSON.stringify(v)),null)
  assert.deepEqual(mergeResults([],bad.concat([r])),[r])
})
