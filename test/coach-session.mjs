import test from 'node:test'
import assert from 'node:assert/strict'
import {games,initial,legal,Illegal} from '../lib/game.ts'
import * as local from '../lib/local.ts'
import {decide} from '../lib/cpu/engine.ts'
import {reversiAt} from '../lib/cpu/reversiLevels.ts'
import {stages} from '../lib/cpu/reversiStages.ts'
import {packGame,unpackGame,suspendedKey,validSave} from '../lib/player/suspended.ts'
import {validEntry} from '../lib/player/records.ts'
import {localResult,byLevel} from '../lib/results.ts'
import {replayPositions} from '../lib/replay.ts'

const config=human=>({level:'easy',human})
const fresh=(kind,human=0)=>local.startCoach(kind,undefined,config(human))
const key=kind=>'banbiyori-coach-v1-'+kind
const advance=t=>local.continueCoach(t)
function turn(t){
  const ai=local.cpuTurn(t)
  const d=decide(t.pos,t.cpu.level,{time:0,random:()=>.21})
  return local.localTurn(t,d.move,ai,ai?d.method:undefined)
}
function restored(t){
  const k=key(t.pos.kind),raw=packGame(t)
  assert.ok(suspendedKey(k))
  assert.ok(validEntry({key:k,value:raw,revision:1}))
  assert.ok(validEntry({key:k,value:null,revision:1}))
  assert(!raw.includes('"cells"'))
  assert(!raw.includes('"before"'))
  const result=unpackGame(k,raw)
  assert.deepEqual(result.pos,t.pos)
  assert.deepEqual(result.coach,t.coach)
  assert.deepEqual(result.history,t.history)
  return result
}

for(const kind of games)test(kind+' は双方の一手で対局が止まり、確認前後の状態を別枠に復元する',()=>{
  for(const human of [0,1]){
    let t=restored(fresh(kind,human))
    assert.equal(local.cpuTurn(t),!!human)
    assert(t.practice)
    for(let i=0;i<4;i++){
      const previous=t
      const ai=local.cpuTurn(t)
      t=turn(t)
      assert.equal(t.pos.ply,i+1)
      assert.equal(t.coach.note.before,previous.pos)
      assert.deepEqual(t.coach.note.move,t.pos.last)
      assert.equal(t.coach.note.actor,previous.pos.turn)
      assert.equal(!!t.coach.note.method,ai)
      assert.equal(local.cpuTurn(t),false)
      assert.throws(()=>local.localTurn(t,{to:1}),Illegal)
      assert.throws(()=>local.localTurn(t,{to:1},true,'random'),Illegal)
      t=advance(restored(t))
      assert.equal(t.coach.note,undefined)
      assert.deepEqual(t.pos,restored(t).pos)
      assert.equal(advance(t),t)
    }
    const undone=local.takeBack(t)
    assert(!undone.coach.note)
    assert(!local.cpuTurn(undone))
    assert.equal(undone.pos.turn,human)
    assert.equal(undone.pos.ply,human?3:2)
    assert.deepEqual(restored(undone).line,undone.line)
    const another=local.restart(t)
    assert(another.coach&&another.practice)
    assert.notEqual(another.id,t.id)
    assert.equal(another.pos.ply,0)
    const done=local.surrender(turn(t))
    assert(!done.coach.note)
    const result=localResult(done)
    assert.equal(result.mode,'practice')
    assert.equal(byLevel([result],'easy').played,0)
    assert.equal(replayPositions(result).length,done.pos.ply+1)
  }
})

test('残り2マスを最後まで読んだリバーシでは、終局を比べた理由と返しを復元する',()=>{
  let t=local.startCoach('reversi',undefined,{human:0,level:'normal'})
  for(let i=0;i<58;i++){
    const moves=legal(t.pos),ai=local.cpuTurn(t)
    t=advance(local.localTurn(t,{to:moves[4%moves.length]},ai,ai?'random':undefined))
  }
  assert.deepEqual(legal(t.pos),[3,4])
  const d=decide(t.pos,'normal',{random:()=>.1,time:5000})
  assert.equal(d.method,'endgame')
  const next=restored(local.localTurn(t,d.move,true,d.method,d.reply))
  assert.deepEqual(next.coach.note.reply,{to:3})
  assert.equal(next.coach.note.method,'endgame')
  assert.equal(decide(t.pos,'normal',{time:0}).method,'quick')
})

test('最強のリバーシが残り14〜16マスを読み切った手も、解説付き練習で適用して復元する',()=>{
  // Random but repeatable openings, stopped on the CPU's turn.
  function late(empty,seed){
    let value=seed
    const random=()=>(value=(value*48271)%2147483647)/2147483647
    let t=local.startCoach('reversi',undefined,{...reversiAt(100),human:empty%2?0:1})
    while(!t.pos.outcome&&t.pos.cells.filter(c=>!c).length>empty){
      const moves=legal(t.pos),ai=local.cpuTurn(t)
      t=advance(local.localTurn(t,{to:moves[Math.floor(random()*moves.length)]},ai,ai?'random':undefined))
    }
    return !t.pos.outcome&&local.cpuTurn(t)?t:undefined
  }
  const solve=t=>decide(t.pos,t.cpu.level,{reversiId:t.cpu.reversiId,random:()=>.5})
  for(const empty of [14,15,16]){
    let solved=0
    for(let seed=1;seed<=40&&!solved;seed++){
      const t=late(empty,seed)
      const d=t&&solve(t)
      if(d?.method!=='endgame')continue
      solved++
      assert.equal(restored(local.localTurn(t,d.move,true,d.method,d.reply)).coach.note.method,'endgame')
    }
    assert.equal(solved,1,'no solved position with '+empty+' empty squares')
  }
  // No CPU reads this far, so the reason must still be refused.
  const beyond=Math.max(...stages.map(s=>s.end))+1
  let early
  for(let seed=1;!early;seed++)early=late(beyond,seed)
  assert.throws(()=>local.localTurn(early,{to:legal(early.pos)[0]},true,'endgame'),Illegal)
})

test('自動パスでCPUが連続着手しても確認するまで次の手に移らない',()=>{
  const p=initial('reversi')
  p.cells.fill('b')
  p.cells[0]=p.cells[63]=''
  p.cells[1]=p.cells[62]='w'
  const t=local.localTurn({...fresh('reversi',1),pos:p},{to:0},true,'random')
  assert.equal(t.pos.passed,1)
  assert(!local.cpuTurn(t))
  assert(local.cpuTurn(advance(t)))
  const end=turn(advance(t))
  assert.equal(end.pos.outcome.winner,0)
  assert.equal(end.coach.note.method,'only')
  assert.equal(end,advance(end))
  assert(!local.cpuTurn(end))
})

test('囲碁は連続パスを一手ずつ確認。指定は続けて操作、再開後は待機、合意はまとめて終局',()=>{
  const control=(t,control,to=-1)=>local.localTurn(t,{control,to})
  const put=advance(local.localTurn(fresh('go'),{to:0}))
  const answered=advance(turn(put))
  const first=control(answered,'pass')
  assert(!local.cpuTurn(first))
  const second=turn(advance(first))
  assert(second.pos.go.review)
  assert.equal(second.coach.note.method,'answerPass')
  assert.throws(()=>control(second,'resume'),Illegal)
  const editing=advance(restored(second))
  const marked=control(editing,'mark',0)
  assert.deepEqual(marked.pos.go.review.dead,[0])
  assert(!marked.coach.note)
  const unmarked=control(restored(marked),'mark',0)
  const resumed=restored(control(unmarked,'resume'))
  assert.equal(resumed.coach.note.move.control,'resume')
  assert.equal(resumed.coach.note.actor,0)
  assert(!local.cpuTurn(resumed))
  assert(local.cpuTurn(advance(resumed)))
  const finished=control(unmarked,'accept')
  assert(finished.pos.outcome)
  assert.equal(finished.pos.ply,first.pos.ply+1)
  assert.equal(finished.coach.note.move.control,'accept')
  assert.equal(replayPositions(localResult(finished)).at(-1).outcome.reason,finished.pos.outcome.reason)
})

test('通常戦や棋譜練習と保存キーを混ぜない。壊れた解説や着手者の不一致は復元しない',()=>{
  const t=fresh('chess',1),k=key('chess')
  const after=turn(t),raw=packGame(after),data=JSON.parse(raw)
  for(const wrong of ['banbiyori-cpu-v1-chess','banbiyori-practice-v1-chess',key('go')]){
    assert(!validSave(wrong,data))
    assert.equal(unpackGame(wrong,raw),null)
  }
  for(const coach of [false,{},null,{paused:true,method:'javascript'},{paused:false,method:'random'}]){
    assert(!validSave(k,{...data,coach}))
  }
  assert(!validSave(k,{...data,coach:{paused:true,method:'answerPass'}}))
  assert.equal(unpackGame(k,JSON.stringify({...data,cpu:config(0)})),null)
  assert.equal(unpackGame(k,JSON.stringify({...data,coach:{paused:true}})),null)
  assert.equal(unpackGame(k,JSON.stringify({...data,line:{version:1,steps:[]}})),null)
  assert.throws(()=>local.localTurn(t,{from:52,to:36},true),Illegal)
  for(const normal of [local.start('chess',undefined,t.cpu),local.practice(initial('chess'),t.cpu)]){
    const next=turn(normal)
    assert.equal(next.coach,undefined)
    assert.equal(unpackGame(k,packGame(next)),null)
  }
})

test('検討された返しだけを中断から戻し、盤・手数・棋譜には加えない',()=>{
  const p=local.startCoach('chess',undefined,{level:'normal',human:1})
  const d=decide(p.pos,'normal',{random:()=>.3,time:5000})
  const t=local.localTurn(p,d.move,true,d.method,d.reply)
  assert.ok(t.coach.note.reply)
  assert.equal(restored(t).line.steps.length,1)
  assert.equal(advance(t).pos.ply,1)
  const bad=JSON.parse(packGame(t))
  bad.coach.reply={from:0,to:63}
  assert.equal(unpackGame(key('chess'),JSON.stringify(bad)),null)
  bad.coach={paused:false,reply:d.reply}
  assert.equal(unpackGame(key('chess'),JSON.stringify(bad)),null)
  bad.coach={paused:true,method:'random',reply:d.reply}
  assert.equal(unpackGame(key('chess'),JSON.stringify(bad)),null)
})

test('実際に打った場所とパスの理由が合わないときは適用も復元も拒否する',()=>{
  const p=fresh('go',1),key='banbiyori-coach-v1-go'
  const move={to:20},pass={to:-1,control:'pass'}
  const played=local.localTurn(p,move,true,'goPool')
  const save=JSON.parse(packGame(played))
  for(const method of ['answerPass','longGame','noGain']){
    assert.throws(()=>local.localTurn(p,move,true,method),Illegal)
    save.coach.method=method
    assert.equal(validSave(key,save),false)
    assert.equal(unpackGame(key,JSON.stringify(save)),null)
  }
  assert.throws(()=>local.localTurn(p,pass,true,'answerPass'),Illegal)
  assert.throws(()=>local.localTurn(p,pass,true,'goPool'),Illegal)
  const first=advance(local.localTurn(fresh('go'),pass))
  assert.throws(()=>local.localTurn(first,move,true,'goTop'),Illegal)
  assert.throws(()=>local.localTurn(first,pass,true,'noGain'),Illegal)
  assert(restored(local.localTurn(first,pass,true,'answerPass')).pos.go.review)
})

test('勝てない手と途中の手に、勝利や初手の選択理由を付けられない',()=>{
  const chess=fresh('chess',1)
  const pawn={from:52,to:36}
  assert.throws(()=>local.localTurn(chess,pawn,true,'win'),Illegal)
  const save=JSON.parse(packGame(local.localTurn(chess,pawn,true,'random')))
  save.coach.method='win'
  assert.equal(unpackGame(key('chess'),JSON.stringify(save)),null)
  const gomoku=fresh('gomoku',1)
  assert.throws(()=>local.localTurn(gomoku,{to:111},true,'center'),Illegal)
  assert.throws(()=>local.localTurn(gomoku,{to:92},true,'opening'),Illegal)
  const next=advance(local.localTurn(fresh('gomoku'),{to:111}))
  for(const m of ['opening','center','win','block','fork'])assert.throws(()=>local.localTurn(next,{to:112},true,m),Illegal)
  const valid=JSON.parse(packGame(local.localTurn(next,{to:112},true,'nearby')))
  assert(unpackGame(key('gomoku'),JSON.stringify(valid)))
  valid.coach.method='center'
  assert.equal(unpackGame(key('gomoku'),JSON.stringify(valid)),null)
})

test('五目の初手、飛び四の防御、両側に勝ちがある攻めは正しい理由で復元できる',()=>{
  for(const [moves,reason] of [[[],'center'],[[0,109,12,110,24,112,36,113],'block'],[[110,0,111,12,112,24],'fork']]){
    const saved=JSON.parse(packGame(fresh('gomoku',1)))
    saved.line.steps=moves.map(to=>({to}))
    saved.cpu.level='normal'
    const t=unpackGame(key('gomoku'),JSON.stringify(saved))
    const d=decide(t.pos,'normal',{random:()=>.1})
    assert.equal(d.method,reason)
    const next=local.localTurn(t,d.move,true,d.method,d.reply)
    assert.equal(restored(next).coach.note.method,reason)
  }
})
