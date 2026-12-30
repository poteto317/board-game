import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {isUnconfirmedUnoResolved,pollDelayFor} from '../app/roomPoll.ts'
import {nextTimerState,remainingAfterPause} from '../app/uno/usePausedTimer.ts'
import {resultFor,unoSummary} from '../lib/uno/result.ts'
import {deal,step} from '../lib/uno/game.ts'

test('isUnconfirmedUnoResolvedは最小型table/version/round/plyの前進条件で解除判定する',()=>{
  const u={version:5,table:'t1',round:2,ply:10}
  assert.equal(isUnconfirmedUnoResolved(null,{un:1,table:'t1',version:5,round:2,view:{ply:10}},false),false)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t1',version:5,round:2,view:{ply:10}},true),false)
  assert.equal(isUnconfirmedUnoResolved(u,{mm:1,table:'t1',version:6,round:2,view:{ply:10}},false),false)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t2',version:6,round:2,view:{ply:10}},false),false)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t1',version:4,round:2,view:{ply:10}},false),false)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t1',version:5,round:2,view:{ply:9}},false),false)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t1',version:5,round:2,view:{ply:10}},false),true)
  assert.equal(isUnconfirmedUnoResolved(u,{un:1,table:'t1',version:6,round:3,view:{ply:0}},false),true)
})

test('pollDelayForは失敗バックオフ・種別・手番に応じた間隔を返す',()=>{
  assert.equal(pollDelayFor(null,0),1450)
  assert.equal(pollDelayFor(null,2),3600)
  assert.equal(pollDelayFor(null,20),10000)
  assert.equal(pollDelayFor({un:1,table:'t1',seat:0,view:{turn:0}},0),2400)
  assert.equal(pollDelayFor({un:1,table:'t1',seat:0,view:{turn:1}},0),950)
  assert.equal(pollDelayFor({mm:1,table:'t1'},0,true),750)
  assert.equal(pollDelayFor({sp:1},0),950)
  assert.equal(pollDelayFor({table:'t1',tick:true},0),450)
})

test('remainingAfterPauseとnextTimerStateは稼働中resetで前ターン経過時間を差し引かない',()=>{
  assert.equal(remainingAfterPause(850,null,1000),850)
  assert.equal(remainingAfterPause(850,1000,1300),550)
  assert.equal(remainingAfterPause(850,1000,2000),80)
  assert.equal(remainingAfterPause(850,1000,2000,50),50)
  // 時刻巻き戻し（now < startedAt）でも待機時間を超えて延長されない
  assert.equal(remainingAfterPause(850,2000,1000),850)

  const initial={remaining:850,startedAt:null,key:'a:0',waitMs:850}
  const running=nextTimerState(initial,{type:'start',now:1000})
  assert.deepEqual(running,{remaining:850,startedAt:1000,key:'a:0',waitMs:850})
  const paused=nextTimerState(running,{type:'pause',now:1350})
  assert.deepEqual(paused,{remaining:500,startedAt:null,key:'a:0',waitMs:850})
  const resumed=nextTimerState(paused,{type:'start',now:2000})
  assert.deepEqual(resumed,{remaining:500,startedAt:2000,key:'a:0',waitMs:850})
  // 稼働中に key が切り替わった場合は経過時間を引かず waitMs 全体へリセットされる
  const reset=nextTimerState(resumed,{type:'reset',key:'a:1',waitMs:850})
  assert.deepEqual(reset,{remaining:850,startedAt:null,key:'a:1',waitMs:850})
  // その直後に cleanup pause が走っても startedAt=null のため 850 のまま維持される
  assert.deepEqual(nextTimerState(reset,{type:'pause',now:2400}),reset)
})

test('lib/uno/room.tsはクライアント用records/bookに依存せず純粋なresult.tsを使う',()=>{
  const roomSrc=readFileSync('lib/uno/room.ts','utf8')
  const resultSrc=readFileSync('lib/uno/result.ts','utf8')
  assert.equal(roomSrc.includes('./records.ts'),false)
  assert.equal(roomSrc.includes('./result.ts'),true)
  assert.equal(resultSrc.includes('resultBook'),false)
  assert.equal(resultSrc.includes('player/book'),false)
  const m={...deal(2,0),order:[0,1],winner:0,winScore:10}
  const r=resultFor(m,0,'cpu','normal',{id:'1'.repeat(32),at:1000})
  assert.equal(unoSummary([r]).wins,1)
  assert.equal(step({...deal(2,0)},0,{key:'draw'}).ply,1)
})
