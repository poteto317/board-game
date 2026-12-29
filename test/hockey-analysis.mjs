import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze} from '../lib/hockey/analysis.ts'
import {timeline} from '../lib/hockey/timeline.ts'
import {recording,leaveGuard} from './hockey-film-fixture.mjs'
import {W,H,padR,puckR,playerSpeed} from '../lib/hockey/physics.ts'
import {createMatch,step} from '../lib/hockey/match.ts'
import {newTape,capture} from '../lib/hockey/tape.ts'
import {fps} from '../lib/hockey/sync.ts'

const losses=[1,1,1,1,1]
const look=(options,seat=0)=>analyze(timeline(recording({points:losses,...options}).data,seat))[0]

test('coaching uses actual pre-goal frames in one rally and a position reachable before contact',()=>{
  const {data,goals,resets}=recording({extra:1})
  for(const seat of [0,1]){
    const film=timeline(data,seat),scenes=analyze(film)
    assert.deepEqual(scenes.map(s=>s.end),goals)
    assert.equal(scenes.filter(s=>s.scorer===1).length,seat===0?3:5)
    for(const [i,s] of scenes.entries()){
      assert.equal(s.poses[0].tick,s.start)
      assert.equal(s.poses.at(-1).tick,s.end)
      assert.ok(s.start>resets[i]&&s.start<s.end)
      assert.ok(s.poses.every(p=>film.frames.includes(p)))
      assert.ok(s.title&&s.actual&&s.advice)
      if(s.scorer===0){
        assert.equal(s.target,undefined)
        continue
      }
      assert.ok(s.start<s.deadline&&s.deadline<s.end)
      const pad=s.poses[0].field.pads[0],p=s.poses.find(p=>p.tick===s.deadline).field.puck
      assert.equal(p.x,s.target.x)
      assert.equal(p.y+padR+puckR,s.target.y)
      assert.ok(s.target.y>=H/2+padR&&s.target.y<=H-padR)
      assert.ok(s.target.x>=padR&&s.target.x<=W-padR)
      assert.ok(Math.hypot(s.target.x-pad.x,s.target.y-pad.y)<playerSpeed*(s.deadline-s.start)/fps)
      assert.match(s.actual,seat===0?/左/:/右/)
      assert.match(s.advice,seat===0?/右/:/左/)
      assert.doesNotMatch(s.actual+s.advice,/絶対|必ず|確実に|あなたのせい/)
    }
  }
})

test('a forward pad, stationary defense and abandoning a sound position lead to different suggestions',()=>{
  const forward=look({position:({pads:[p]})=>{p.y=515}})
  assert.match(forward.actual,/前/)
  assert.match(forward.advice,/戻|下/)
  const idle=look({position:({pads:[p]})=>{p.x=166;p.y=788}})
  assert.match(idle.actual,/左/)
  assert.match(idle.advice,/右/)
  const held=look({position:({pads:[p]},j)=>{
    p.x=j<15?idle.target.x:idle.target.x-(j-14)*14
    p.y=idle.target.y
  }})
  assert.match(held.advice,/待|保|キープ/)
  assert.equal(held.target.x,held.poses[0].field.pads[0].x)
})

test('shutout praises a real return to defense, never assumes a winning shot or blames an own goal',()=>{
  const win={points:[0,0,0,0,0]}
  const well=look({...win,position:({pads:[p]},j)=>{p.x=260;p.y=Math.min(780,525+j*10)}})
  assert.equal(well.scorer,0)
  assert.match(well.actual,/戻/)
  assert.match(well.actual,/右/)
  const gift=look({...win,position:({pads:[p]})=>{p.x=100;p.y=820}})
  assert.doesNotMatch(gift.actual,/戻|打った|シュート|自滅|ミス|決めた/)
  assert.ok(gift.advice.length>6)
})

test('no invented straight shot or impossible interception across gaps, deflections or a short rally',()=>{
  const sparse=look({step:4})
  assert.equal(sparse.target,undefined)
  assert.ok(sparse.advice)
  const deflected=look({position:({puck},j)=>{
    if(j>=26&&j<32)puck.x=356-(j-26)*5
  }})
  assert.equal(deflected.target,undefined)
  const film=timeline(recording({points:losses}).data,0)
  const i=film.goals[0],last=film.frames[i]
  const abbreviated=film.frames.slice(i-5,i+1)
  for(const p of abbreviated){
    p.field.pads[0].x=40
    p.field.pads[0].y=500
  }
  // Even with a sample in the goal mouth the mallet simply cannot get there.
  abbreviated[1].field.puck.y=802
  const [scene]=analyze({frames:abbreviated,goals:[5],duration:last.tick,coarse:false})
  assert.equal(scene.target,undefined)
  assert.ok(scene.start<scene.end)
  assert.ok(scene.actual&&scene.advice)
})

test('a side-wall bank uses the observed final approach rather than extrapolating through a rail',()=>{
  const bank=look({position:({puck,pads},j)=>{
    pads[0].x=375
    puck.x=j<9?260-j*26:19+Math.round((j-9)*305/23)
  }})
  assert.ok(bank.target)
  // It crosses the left half of the crease before scoring on the right.
  assert.ok(bank.target.x<260)
  assert.match(bank.advice,/左/)
  const late=look({position:({puck},j)=>{if(j===31)puck.y=860}})
  assert.equal(late.target,undefined)
})

test('real CPU shots include reachable alternatives for late side banks and shots brushing a post',()=>{
  for(const level of ['easy','normal','hard']){
    const game=createMatch(level,()=>0),tape=newTape()
    capture(tape,0,game)
    for(let n=1;n<=240*100&&game.phase!=='over';n++){
      step(game,[null,null])
      if(n%8===0||game.phase==='over')capture(tape,Math.ceil(n/8),game)
    }
    const scenes=analyze(timeline(tape.data,0))
    for(const s of scenes.slice(0,2)){
      assert.equal(s.scorer,1)
      assert.ok(s.target,level+' '+s.end)
      const beam=s.poses.find(p=>p.tick===s.deadline).field.puck
      const d=Math.hypot(beam.x-s.target.x,beam.y-s.target.y)
      assert.ok(Math.abs(d-(padR+puckR))<.01)
      assert.ok(s.target.y<=H-padR&&s.target.y>=H/2+padR)
      assert.ok(s.target.x>=padR&&s.target.x<=W-padR)
    }
  }
})

test('the same shot gives the same defensive advice after repeated thinning and a reload',()=>{
  const summary=({data},seat)=>analyze(timeline(data,seat)).map(s=>({
    scorer:s.scorer,lead:s.end-s.start,contact:s.deadline&&s.end-s.deadline,
    target:s.target,actual:s.actual,advice:s.advice
  }))
  const short=recording()
  for(const extra of [25,50,88]){
    const long=recording({extra,resume:true})
    assert.ok(long.tape.stride>=2)
    assert.ok(long.data.length<=180000)
    for(const seat of [0,1])assert.deepEqual(summary(long,seat),summary(short,seat))
  }
})

test('the suggested ring matches the instruction to keep position or make a short move',()=>{
  for(const gap of [0,21,24,30,36]){
    const s=look({position:(f,j)=>leaveGuard(f,j,gap)})
    const {x,y}=s.poses[0].field.pads[0]
    if(gap<=21){
      assert.equal(s.action,'hold')
      assert.match(s.advice,/保って/)
      assert.deepEqual(s.target,{x,y})
    }else{
      assert.equal(s.action,'move')
      assert.match(s.advice,/右の輪へ/)
      assert.deepEqual(s.target,{x:x+gap,y})
    }
  }
})
