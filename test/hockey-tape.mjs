import test from 'node:test'
import assert from 'node:assert/strict'
import {recording} from './hockey-film-fixture.mjs'
import {newTape,capture} from '../lib/hockey/tape.ts'
import {sampleAt,timeline} from '../lib/hockey/timeline.ts'
import {field,H,W,puckR} from '../lib/hockey/physics.ts'
import {newRink,advance} from '../lib/hockey/sync.ts'

test('seek both directions at every goal, countdown and reset with each seat kept at the bottom',()=>{
  const {data,tick,goals,resets}=recording()
  const blue=timeline(data,0),red=timeline(data,1)
  assert.equal(blue.duration,tick)
  assert.equal(blue.coarse,false)
  assert.deepEqual(blue.goals.map(i=>blue.frames[i].tick),goals)
  assert.deepEqual(sampleAt(blue,tick+90).score,[5,3])
  assert.deepEqual(sampleAt(red,tick).score,[3,5])
  assert.equal(sampleAt(red,-10).tick,0)
  assert.deepEqual(sampleAt(blue,71).field,field())
  for(const i of [...goals.keys()].reverse()){
    const t=goals[i],before=sampleAt(blue,t-1),after=sampleAt(blue,t)
    assert.equal(before.phase,'play')
    assert.equal(before.score[0]+before.score[1],i)
    assert.equal(after.score[after.scorer],before.score[after.scorer]+1)
    assert.equal(after.phase,i===7?'over':'goal')
    const turned=sampleAt(red,t)
    assert.deepEqual(turned.score,[after.score[1],after.score[0]])
    assert.equal(turned.scorer,1-after.scorer)
    for(const [a,b] of [[after.field.puck,turned.field.puck],[after.field.pads[0],turned.field.pads[1]],[after.field.pads[1],turned.field.pads[0]]]){
      assert.equal(a.x+b.x,W)
      assert.equal(a.y+b.y,H)
    }
    if(i<7){
      assert.deepEqual(sampleAt(blue,resets[i]-1).field,after.field)
      assert.deepEqual(sampleAt(blue,resets[i]).field,field())
      assert.equal(sampleAt(blue,resets[i]+1).phase,'ready')
    }
  }
  assert.deepEqual(sampleAt(blue,goals[0]-1).score,[0,0])
  assert.deepEqual(sampleAt(red,tick).score,[3,5])
})

test('interpolates missing play ticks without interpolating scores or a re-serve',()=>{
  const {data,goals,resets}=recording({extra:1,step:4})
  const film=timeline(data,0)
  assert.equal(film.coarse,true)
  assert.equal(sampleAt(film,goals[0]-1).field.puck.x,322)
  assert.equal(sampleAt(film,goals[0]-1).field.pads[0].x,167)
  assert.deepEqual(sampleAt(film,goals[0]-1).score,[0,0])
  assert.equal(sampleAt(film,goals[0]).score[0],1)
  assert.notEqual(sampleAt(film,resets[0]-1).field.puck.x,260)
  assert.deepEqual(sampleAt(film,resets[0]).field,field())
})

test('very long games retain the entire time span, goals and scoreless resets in bounded space',()=>{
  const {data,goals,resets,tick,tape}=recording({extra:88})
  assert.ok(tape.stride>=4)
  assert.ok(data.length<=180000)
  const film=timeline(data,0)
  assert.ok(tick>20*60*30)
  assert.equal(film.coarse,true)
  assert.equal(film.duration,tick)
  assert.deepEqual(film.goals.map(i=>film.frames[i].tick),goals)
  for(const t of resets){
    assert.equal(sampleAt(film,t).phase,'ready')
    assert.equal(sampleAt(film,t-1).phase,t<goals[0]?'play':'goal')
  }
  assert.deepEqual(sampleAt(film,tick).score,[5,3])
})

test('invalid alphabet, chronology, start, score, coordinates and truncated data are rejected',()=>{
  const {data}=recording(),first=data.slice(0,15)
  for(const broken of ['',null,42,{},data+'a',data.slice(15),data.slice(0,-15),data+first,
    first+data,'!'+data.slice(1),data.slice(0,5)+'__________'+data.slice(15),data.repeat(80),
    recording({points:[1,1,1,1]}).data,recording({position:(f,j)=>{if(j===32)f.puck.y=450}}).data,
    recording({position:(f,j)=>{if(j===21)f.pads[0].y=200}}).data]){
    assert.equal(timeline(broken,0),null)
  }
  assert.equal(timeline(data,2),null)
})

test('a record that cannot retain the phase boundaries fails closed',()=>{
  const tape=newTape(),f=field()
  for(let i=0;i<12100;i++)capture(tape,i,{field:f,phase:i%2?'play':'ready'})
  assert.equal(tape.data,'')
})

test('the live physics trace survives JSON checkpoints and repeats exactly at every recorded tick',()=>{
  const r=newRink(797)
  let tape=newTape(),n=0
  const expected=[]
  while(n<20000){
    capture(tape,n,r)
    if(n%37===0)tape=JSON.parse(JSON.stringify(tape))
    const {puck,pads}=r.field
    expected.push([puck.x,puck.y,pads[0].x,pads[1].y,...r.score])
    if(r.phase==='over')break
    advance(r,[60+n%150,680],[120,684])
    n++
  }
  assert.equal(r.phase,'over')
  const film=timeline(tape.data,0)
  assert.equal(film.duration,n)
  for(let t=n;t>=0;t--){
    const {field:{puck,pads},score}=sampleAt(film,t)
    const actual=[puck.x,puck.y,pads[0].x,pads[1].y,...score]
    for(let i=0;i<6;i++)assert.ok(Math.abs(actual[i]-expected[t][i])<=(i===1?7:0.501),[t,i,actual,expected[t]])
  }
})

test('all 42 ticks before each goal survive multiple compactions on both sides of a reset',()=>{
  let tape=newTape(),tick=0
  const push=(phase,f,scorer)=>capture(tape,tick++,{phase,field:f,scorer})
  const f=field()
  push('ready',field())
  for(let i=0;i<5;i++){
    for(let j=0;j<13500;j++){
      f.puck.x=210+j%100
      push('play',f)
      if(j===13492)tape=JSON.parse(JSON.stringify(tape))
    }
    const end=field()
    end.puck.y=-puckR
    push(i===4?'over':'goal',end,0)
    if(i<4)push('ready',field())
  }
  assert.ok(tape.data.length<=180000)
  const film=timeline(tape.data,0)
  assert.equal(film.duration,tick-1)
  for(const i of film.goals){
    const end=film.frames[i].tick
    for(let n=1;n<=42;n++){
      const before=film.frames[i-n]
      assert.equal(before.tick,end-n)
      assert.equal(before.field.puck.x,210+(13500-n)%100)
    }
  }
})
