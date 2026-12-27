import test from 'node:test'
import assert from 'node:assert/strict'
import {explain} from '../lib/mahjong/explain.ts'
import {advise} from '../lib/mahjong/advice.ts'
import {decide} from '../lib/mahjong/cpu.ts'
import {view} from '../lib/mahjong/view.ts'
import {tiles,wall} from '../lib/mahjong/tiles.ts'
import {firstStart} from '../lib/mahjong/model.ts'
import {newMatch,step} from '../lib/mahjong/match.ts'
import {branch,readAll} from '../lib/mahjong/record.ts'
import {begin,move,actor,cpuStep,continueSession,isHuman,undo,pack,restore,skipFrame,frameViews,finish} from '../lib/mahjong/session.ts'
import {validMahjongRecord} from '../lib/mahjong/validation.ts'
import {validEntry} from '../lib/player/records.ts'
import {storageKey,save,loadSession,clearSession,archive,recordReader,summarize,readStudy,writeStudy} from '../lib/mahjong/storage.ts'
import {analyze,sampleProblems,grade,planDay,practiceResult,focus,report,emptyStudy} from '../lib/mahjong/study.ts'
import {dayKey,progress} from '../lib/training/daily.ts'

const records=()=>readAll(recordReader())
const start=()=>{
  const p=wall(),input=tiles('m12345p45677s789z6')
  const picked=input.map(t=>p.splice(p.indexOf(t),1)[0])
  const extra=p.splice(p.indexOf('z3'),1)[0]
  const pile=picked.slice(0,13).concat(p.slice(0,39),picked[13],p.slice(39))
  pile.splice(130,0,extra)
  return firstStart(pile)
}
const game=(mode='cpu')=>begin({mode,seat:0,people:mode==='shared'?2:1,level:'normal'},newMatch('single',start()))

function fakeStorage(){
  const all=new Map()
  globalThis.localStorage={
    get length(){return all.size},key:i=>Array.from(all.keys())[i],
    getItem:k=>all.get(k)??null,setItem:(k,v)=>all.set(k,v),removeItem:k=>all.delete(k)
  }
  return all
}
const valid=(key,value,revision=0)=>validEntry({key,value:value===null?null:JSON.stringify(value),revision})

test('中断4枠、他のゲームと別に復元。解説をCPUの実際の選択と前後のまま保存する',()=>{
  fakeStorage()
  for(const m of ['cpu','coach','shared','practice']){
    const s=game(m)
    assert.ok(save(s))
    assert.equal(loadSession(m).id,s.id)
    assert.ok(valid(storageKey(m),pack(s)))
    assert.ok(valid(storageKey(m),null,1))
  }
  let s=move(game('coach'),0,'discard:z6_')
  assert.equal(frameViews(s).explanation.seat,0)
  assert.equal(frameViews(s).before.own.draw,'z6')
  s=skipFrame(s)
  for(let i=0;i<10&&!isHuman(s,actor(s))&&!s.frames.length;i++)s=cpuStep(s)
  if(isHuman(s,actor(s))&&!s.frames.length)s=move(s,actor(s),'pass')
  assert.ok(s.frames.length)
  const v=frameViews(s)
  const restored=restore(JSON.parse(JSON.stringify(pack(s))))
  assert.deepEqual(JSON.parse(JSON.stringify(frameViews(restored))),JSON.parse(JSON.stringify(v)))
  assert.ok(!frameViews(skipFrame(s)))
})

test('再開時の解説は直前に切った牌と強さに合う判断だけを受理し、再抽選しない',()=>{
  const base={...game('coach'),seat:1}
  const s=cpuStep(base),saved=pack(s)
  const v=view(base.match.round,0)
  const wrong=v.options.find(o=>o.type==='discard'&&o.key!==saved.frames[0].key)
  assert.ok(wrong)
  const altered=changes=>({...saved,frames:[{...saved.frames[0],...changes}]})
  assert.throws(()=>restore(altered({key:wrong.key})))
  for(const method of ['random','safe',undefined])assert.throws(()=>restore(altered({method})))
  assert.throws(()=>restore({...saved,frames:[...saved.frames,...saved.frames]}))
  const random=decide(v,'easy',()=>0)
  assert.equal(random.method,'random')
  const draw=move({...base,level:'easy'},0,random.option.key,random.method)
  const old=Math.random
  try{
    Math.random=()=>{throw new Error('再抽選しない')}
    assert.deepEqual(restore(pack(draw)).frames,draw.frames)
  }finally{Math.random=old}
})

test('自分の見送りのあと、先に応答したCPUのポンとロンの解説を途中から再開',()=>{
  for(const [draw,human,cpu,key] of [
    ['z5','m123p123s123z6665','m147p147s147z1255','pon'],
    ['m6','m45p147s147z12345','m45p123s123z55522','ron']
  ]){
    const pool=wall()
    const take=tile=>{
      const i=pool.indexOf(tile)
      assert.ok(i>=0,tile)
      return pool.splice(i,1)[0]
    }
    const fixed=['m147p147s147z1234',human,cpu,'m127p147s147z1347'].flatMap(tiles).map(take)
    const pile=[...fixed,take(draw),...pool]
    const m=step(newMatch('single',firstStart(pile)),0,'discard:'+draw+'_')
    let s=begin({mode:'coach',level:'normal',people:1,seat:1},m)
    s={...s,anchor:0}
    assert.equal(actor(s),2)
    s=cpuStep(s)
    assert.ok(s.match.round.pending.answers[2].startsWith(key))
    s=move(s,1,'pass')
    assert.equal(s.frames.length,2)
    for(let i=0;i<2;i++){
      const back=restore(pack(s))
      assert.deepEqual(frameViews(back).explanation,frameViews(s).explanation)
      if(i===0)assert.throws(()=>restore({...pack(s),frames:s.frames.slice(0,1)}))
      s=skipFrame(s)
    }
  }
})

test('CPUが数手進んでも自分の直前まで待った。対人・分岐開始点を越えない',()=>{
  const original=game()
  let s=move(original,0,'discard:z6_')
  for(let i=0;i<12&&!s.match.round.result&&!isHuman(s,actor(s));i++)s=cpuStep(s)
  assert.deepEqual(undo(s).match.round,original.match.round)
  const shared=move(game('shared'),0,'discard:z6_')
  assert.equal(undo(shared),shared)
  const pr=begin({mode:'practice',level:'hard',seat:0,people:1},branch(s.match.log,1))
  assert.equal(undo(pr),pr)
})

test('不正JSON、牌構成、入力範囲、別枠、終端の不正な復元を拒否する',()=>{
  const all=fakeStorage()
  const s=game(),d=pack(s),key=storageKey('cpu')
  assert.equal(valid(storageKey('coach'),d),false)
  assert.equal(valid(key,{...d,seat:4}),false)
  assert.equal(valid(key,{...d,logs:null}),false)
  assert.equal(valid(key,{...d,logs:Array(33).fill(d.logs[0])}),false)
  const invalid=structuredClone(d)
  invalid.logs[0].start.wall[0]='q8'
  assert.equal(valid(key,invalid),false)
  all.set(key,JSON.stringify(invalid))
  assert.equal(loadSession('cpu'),null)
  all.set(key,'{')
  assert.equal(loadSession('cpu'),null)
  const bad=structuredClone(d)
  bad.logs[0].steps=['1discard:m2']
  assert.throws(()=>restore(bad))
  all.delete(key)
  assert.ok(save(s))
  localStorage.setItem=()=>{throw new Error('quota')}
  assert.equal(save(move(s,0,'discard:z6_')),false)
  assert.equal(all.get(key),JSON.stringify(d))
})

test('完了結果は一意。練習・通常・相手強さ・共有の見方と本人別保存の許可',()=>{
  fakeStorage()
  const win=finish(move(game(),2,'resign'),4000)
  const loss=finish(move(game(),0,'resign'),5000)
  const coach=finish(move(game('coach'),0,'resign'),6000)
  const shared=finish(move(game('shared'),0,'resign'),7000)
  for(const r of [win,loss,coach,shared]){
    assert.ok(archive(r))
    assert.ok(archive(r))
    assert.ok(valid(storageKey('result-'+r.id),r))
    assert.ok(!valid(storageKey('result-'+r.id),r,1))
  }
  assert.equal(records().length,4)
  assert.equal(summarize(records(),'cpu','normal').losses,1)
  assert.equal(summarize(records(),'cpu','easy').played,0)
  assert.equal(summarize(records(),'practice').losses,1)
  assert.equal(summarize(records(),'shared',undefined,1).draws,1)
  assert.equal(summarize(records(),'shared',undefined,0).losses,1)
})

test('途中流局の連荘を再開でき、開始点や本場が前局と合わない記録は受け付けない',()=>{
  const pile=wall()
  const hand=tiles('m19p19s19z1234567').map(t=>pile.splice(pile.indexOf(t),1)[0])
  const m=newMatch('east',firstStart([...hand,...pile]))
  const first=begin({mode:'cpu',level:'normal',people:1,seat:0},m)
  const s=continueSession(move(first,0,'abort'))
  const d=pack(s)
  assert.equal(restore(d).match.round.honba,1)
  const final=finish(move(s,0,'resign'))
  assert.ok(validMahjongRecord(final))
  for(const prop of [{honba:0},{points:[24000,26000,25000,25000]},{dealer:1,number:1}]){
    const damaged=structuredClone(d)
    Object.assign(damaged.logs[1].start,prop)
    assert.throws(()=>restore(damaged))
    const wrong=structuredClone(final)
    Object.assign(wrong.logs[1].start,prop)
    assert.ok(!validMahjongRecord(wrong))
  }
})

test('完了牌譜の不正な手順、点数、投了、供託や過去局の差し替えを拒否する',()=>{
  const all=fakeStorage()
  const record=finish(move(game(),0,'resign'),5000)
  const key=storageKey('result-'+record.id)
  assert.ok(validMahjongRecord(record))
  const log=record.logs[0]
  for(const bad of [
    {...record,points:[100000,0,0,0]},
    {...record,quit:2},
    {...record,logs:[{...log,award:1}]},
    {...record,logs:[{...log,steps:[]}]},
    {...record,logs:[{...log,steps:['1discard:m2','0resign']}]}
  ]){
    assert.ok(!validMahjongRecord(bad))
    assert.ok(!valid(key,bad))
    all.set(key,JSON.stringify(bad))
    assert.equal(records().length,0)
  }
  const d=pack(game())
  assert.throws(()=>restore({...d,format:'east',logs:[{...log,steps:['1discard:m2']},...d.logs]}))
  assert.throws(()=>restore({...d,format:'east',logs:[log,...d.logs]}))
  const partial={...log,steps:['0discard:z6_']}
  assert.throws(()=>restore({...d,format:'east',logs:[partial,...d.logs]}))
})

test('終了時の削除が失敗したら再試行で永続領域の中断も消す',()=>{
  const all=fakeStorage(),session=game('shared')
  const key=storageKey('shared')
  assert.ok(save(session))
  const get=localStorage.getItem
  localStorage.getItem=()=>{throw new Error('denied')}
  assert.equal(clearSession(session),false)
  localStorage.getItem=get
  const remove=localStorage.removeItem
  localStorage.removeItem=()=>{throw new Error('denied')}
  assert.equal(clearSession(session),false)
  assert.equal(clearSession(session),false)
  assert.ok(all.has(key))
  localStorage.removeItem=remove
  assert.equal(clearSession(session),true)
  assert.equal(all.has(key),false)
  assert.equal(loadSession('shared'),null)
})

test('結果を保存した後の中断削除に失敗しても同じIDで再開しない',()=>{
  fakeStorage()
  const s=game('shared')
  assert.ok(save(s))
  const result=finish(move(s,0,'resign'),1000)
  assert.ok(archive(result))
  const remove=localStorage.removeItem
  localStorage.removeItem=()=>{throw new Error('denied')}
  assert.equal(clearSession(s),false)
  assert.equal(loadSession('shared'),null)
  localStorage.removeItem=remove
  assert.ok(clearSession(s))
  assert.equal(records()[0].quit,0)
  const pending=game('shared')
  assert.ok(save(pending))
  const write=localStorage.setItem
  localStorage.setItem=()=>{throw new Error('full')}
  const other=finish(move(pending,1,'resign'),1001)
  assert.equal(archive(other),false)
  assert.equal(loadSession('shared'),null)
  localStorage.setItem=write
  assert.ok(archive(other))
  assert.ok(clearSession(pending))
})

test('一時保存を終えたタブは、別タブで始めた同じモードの対局を消さない',()=>{
  const all=fakeStorage(),first=game('coach'),second=game('coach')
  const key=storageKey('coach')
  localStorage.setItem=()=>{throw new Error('quota')}
  assert.equal(save(first),false)
  assert.equal(loadSession('coach').id,first.id)
  all.set(key,JSON.stringify(pack(second)))
  assert.equal(loadSession('coach').id,second.id)
  assert.ok(clearSession(first))
  assert.ok(all.has(key))
  assert.equal(loadSession('coach').id,second.id)
})

test('容量不足の結果も失わず、壊れた同じIDを保存し直しても他の対局は残す',()=>{
  const all=fakeStorage()
  const first=finish(move(game(),2,'resign'),4100)
  const second=finish(move(game(),0,'resign'),4200)
  assert.ok(archive(first))
  const key=storageKey('result-'+second.id)
  all.set(key,'{')
  const write=localStorage.setItem
  localStorage.setItem=()=>{throw new Error('quota')}
  assert.equal(archive(second),false)
  assert.deepEqual(records().map(r=>r.id),[second.id,first.id])
  localStorage.setItem=write
  assert.ok(archive(second))
  assert.ok(archive({...second,at:9999}))
  assert.equal(JSON.parse(all.get(key)).at,4200)
  assert.deepEqual(records().map(r=>r.id),[second.id,first.id])
})

test('リーチを受けて守る例題はヒント・CPU・自分の解説・採点で現物を優先する',()=>{
  const p=sampleProblems().find(p=>p.id==='example-1'),v=p.position
  assert.equal(advise(v).option.tile,'p4')
  assert.equal(decide(v,'hard').method,'safe')
  assert.equal(grade(p,'m4'),false)
  const describe=tile=>explain(v,v,0,{option:v.options.find(o=>o.type==='discard'&&o.tile===tile)})
  const bad=describe('m4')
  assert.equal(bad.compare,'p4')
  assert.match(bad.reason,/現物/)
  assert.match(bad.reason,/四筒/)
  assert.equal(describe('p4').compare,undefined)
  assert.match(describe('p4').reason,/現物/)
})

test('履歴の検証を分割し、集計前の中止と再開、壊れた行の除外ができる',()=>{
  const data=fakeStorage()
  const r=finish(move(game(),0,'resign'),1000)
  for(let i=1;i<=134;i++){
    const id=i.toString(16).padStart(32,'0')
    data.set(storageKey('result-'+id),JSON.stringify({...r,id,at:i}))
  }
  data.set(storageKey('result-'+r.id),'{')
  const load=localStorage.getItem
  let reads=0
  localStorage.getItem=k=>{reads++;return load(k)}
  const job=recordReader()
  assert.equal(reads,0)
  assert.equal(job.next().done,false)
  assert.ok(reads<134)
  job.return()
  assert.ok(job.next().done)
  assert.ok(reads<134)
  const latest=records()
  assert.equal(latest.length,134)
  assert.equal(latest[0].at,134)
  assert.equal(latest.at(-1).at,1)
})

test('対局から自分の悪手だけを拾い、改善手と同等の候補も正解として扱う',()=>{
  const m=step(game().match,0,'discard:p4')
  const found=analyze(m.log,0)
  assert.equal(found.length,1)
  assert.equal(found[0].topic,'speed')
  assert.equal(found[0].best.option.tile,'z6')
  assert.equal(grade(found[0],'z6'),true)
  assert.equal(grade(found[0],'p4'),false)
  assert.deepEqual(analyze(m.log,1),[])
  const chosen=step(game().match,0,'riichi:z6_')
  assert.deepEqual(analyze(chosen.log,0),[])
  const twin=sampleProblems().find(p=>p.answers.length>1)
  assert.ok(twin)
  for(const t of twin.answers)assert.ok(grade(twin,t))
})

test('練習の弱点・日ごとの推移・翌日の優先順位。目標変更とやり直しを二重集計しない',()=>{
  fakeStorage()
  const problems=sampleProblems()
  assert.ok(problems.length>=5)
  assert.deepEqual(new Set(problems.map(p=>p.topic)),new Set(['speed','width','guard']))
  const now=new Date(2026,11,15,11).valueOf()
  let data=emptyStudy()
  const date=dayKey(new Date(now))
  const day=planDay(data,problems,date,3)
  const item=problems.find(p=>p.id===day.slots[0].id)
  data=practiceResult(data,item,'miss',now,day)
  data=practiceResult(data,item,'solo',now+50,data.days[0],true)
  assert.equal(progress(data.days[0]).done,1)
  const smaller=planDay(data,problems,date,1)
  assert.equal(progress(smaller).achieved,true)
  assert.equal(report([],data).attempts,1)
  assert.equal(report([],data).trends[0].accuracy,0)
  assert.equal(focus([],data)[0].topic,item.topic)
  assert.ok(planDay(data,problems,'2026-12-16',3).slots.some(s=>s.id===item.id))
  assert.ok(writeStudy(data))
  assert.deepEqual(readStudy(),data)
  assert.ok(valid(storageKey('study'),data))
  assert.ok(!valid(storageKey('study'),{...data,attempts:[null]}))
})

test('練習データの1件の破損で、ほかの回答や日課・目標を失わない',()=>{
  const all=fakeStorage(),key=storageKey('study'),items=sampleProblems()
  const day=planDay(emptyStudy(),items,'2026-12-22',5)
  const first=items.find(p=>p.id===day.slots[0].id)
  const good=practiceResult(emptyStudy(),first,'solo',250,day)
  const broken={...good,attempts:[null,...good.attempts,{id:'not-a-question'}],
    days:[{...day,date:'2026-13-31'},...good.days,null]}
  all.set(key,JSON.stringify(broken))
  assert.equal(valid(key,broken),false)
  assert.deepEqual(readStudy(),good)
  assert.ok(writeStudy(readStudy()))
  assert.deepEqual(JSON.parse(all.get(key)),good)
})

test('容量復旧後に2つのタブの初回回答を統合し、今日の目標3問を達成する',()=>{
  const all=fakeStorage(),key=storageKey('study'),items=sampleProblems()
  const date='2026-12-26',day=planDay(emptyStudy(),items,date,3)
  const pick=i=>items.find(p=>p.id===day.slots[i].id)
  const save=localStorage.setItem
  localStorage.setItem=()=>{throw new Error('quota')}
  const first=practiceResult(emptyStudy(),pick(0),'solo',100,day)
  assert.equal(writeStudy(first),false)
  const second=practiceResult(emptyStudy(),pick(1),'hint',200,day)
  all.set(key,JSON.stringify(second))
  const current=readStudy()
  localStorage.setItem=save
  const next=practiceResult(current,pick(2),'solo',300,current.days[0])
  assert.ok(writeStudy(next))
  const latest=readStudy()
  assert.equal(progress(latest.days[0]).done,3)
  assert.equal(progress(latest.days[0]).achieved,true)
  assert.deepEqual(latest.attempts.map(a=>a.id),day.slots.slice(0,3).map(s=>s.id))
  assert.deepEqual(latest.days[0].slots.slice(0,3).map(s=>s.first),['solo','hint','solo'])
})

test('容量不足のタブに戻っても別タブの回答、解き直し、日課、目標を保存できる',()=>{
  const all=fakeStorage(),key=storageKey('study'),items=sampleProblems()
  const day=planDay(emptyStudy(),items,'2026-12-25',3)
  const pick=i=>items.find(p=>p.id===day.slots[i].id)
  const base=practiceResult(emptyStudy(),pick(0),'miss',100,day)
  assert.ok(writeStudy(base))
  const save=localStorage.setItem
  localStorage.setItem=()=>{throw new Error('quota')}
  const first=practiceResult(base,pick(1),'solo',200,base.days[0])
  assert.equal(writeStudy(first),false)
  const fixed=practiceResult(base,pick(0),'hint',210,base.days[0],true)
  const other=practiceResult(fixed,pick(2),'hint',300,{...fixed.days[0],goal:5})
  all.set(key,JSON.stringify(other))
  const merged=readStudy()
  assert.deepEqual(merged.attempts.map(a=>a.at),[100,200,300])
  assert.equal(merged.attempts[0].fixed,true)
  assert.equal(merged.goal,5)
  assert.equal(merged.days[0].goal,5)
  assert.equal(progress(merged.days[0]).done,3)
  assert.equal(merged.days[0].slots[0].first,'miss')
  localStorage.setItem=save
  const next=practiceResult(merged,pick(3),'solo',400,merged.days[0])
  assert.ok(writeStudy(next))
  const stored=JSON.parse(all.get(key))
  assert.equal(progress(stored.days[0]).done,4)
  assert.deepEqual(stored.attempts.map(a=>a.at),[100,200,300,400])
  assert.deepEqual(readStudy(),stored)
  assert.ok(valid(key,stored))
})
