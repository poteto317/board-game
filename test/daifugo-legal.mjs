import test from 'node:test'
import assert from 'node:assert/strict'
import {emptyPosition} from '../lib/daifugo/model.ts'
import {legal} from '../lib/daifugo/legal.ts'
import {nextLock} from '../lib/daifugo/locks.ts'
import {rank,sorted} from '../lib/daifugo/cards.ts'
const pos=(...rules)=>emptyPosition(4,rules)
const any=(p,h)=>legal(p,h).filter(x=>x.cards.length===h.length)
const can=(p,h)=>!!any(p,h).length
function lead(p,h){
  const play=any(p,h)[0]
  assert.ok(play,'lead '+h)
  return {...p,lock:nextLock(p,play).lock,pile:play}
}
test('札と階段、反転、2から3、重ねる手の形と長さ',()=>{
  assert.equal(rank(48),15)
  assert.equal(any(pos('stairs'),[0,4,8]).length,1)
  assert.equal(can(pos(),[0,4,8]),false)
  assert.equal(can(pos('stairs'),[0,4,9]),false)
  assert.equal(can(pos('stairs'),[40,44,48]),true)
  assert.equal(can(pos('stairs'),[44,48,0]),false)
  assert.equal(can(pos('stairs','wrap'),[44,48,0]),true)
  const p=lead(pos('stairs'),[8,12,16])
  assert.ok(can(p,[12,16,20])&&!can(p,[20,21,22])&&!can(p,[12,16,20,24]))
  assert.ok(can({...p,rev:true},[4,8,12])&&!can({...p,back:true},[12,16,20]))
  assert.ok(can({...p,rev:true,back:true},[12,16,20]))
  assert.ok(can(pos('emperor'),[0,5,10,15])&&!can(pos('emperor'),[0,5,10,14]))
  assert.ok(can(pos('skipRun'),[0,8,16,24])&&!can(pos('skipRun'),[0,8,20,24]))
  assert.ok(can(pos('cross'),[1,2,12,24])&&!can(pos(),[1,2,12,24]))
})
test('ジョーカーの割当を全て別キーで提示し、枚数とスートを守る',()=>{
  const p=pos('stairs','wildRun','joker','double','wild')
  assert.deepEqual(any(p,[4,8,52]).map(x=>x.ranks.join('.')).sort(),['3.4.5','4.5.6'])
  assert.ok(can(p,[4,16,52,53])&&!can(p,[4,17,52,53]))
  assert.ok(!can(pos('stairs','joker'),[8,16,52]))
  assert.ok(!can(pos('joker'),[0,52])&&can(p,[0,1,2,3,52,53]))
  const plays=legal(p,[0,1,2,3,4,8,12,17,20,52,53])
  assert.equal(plays.length,new Set(plays.map(x=>x.key)).size)
  for(const play of plays)assert.equal(new Set(play.cards).size,play.cards.length)
  assert.ok(can(lead(p,[48,49]),[52,53]))
  assert.ok(!can(lead(p,[52]),[48]))
  assert.ok(!can({...lead(p,[0]),rev:true,rules:['joker','weakJoker']},[52]))
  assert.ok(can({...lead(p,[52]),rev:true,rules:['joker','weakJoker']},[48]))
  assert.ok(legal({...p,must:2},[0,1,2,3,4,52]).every(x=>x.cards.includes(2)))
})
test('特殊返しが有効な場合と無効な場合',()=>{
  for(const [rule,field,hand,rev=false] of [
    ['spade',[52],[0]],['spade2',[52],[48],true],['storm',[52],[0,1,2]],
    ['fusion',[4,5],[6,7]],['assassin',[50],[1]],['assassin',[0],[49],true]
  ]){
    const p=lead({...pos('joker'),rev},field)
    assert.ok(!can(p,hand),rule)
    assert.ok(can({...p,rules:[...p.rules,rule]},hand),rule)
  }
  assert.ok(!can(lead(pos('fusion'),[0,1]),[2]))
})
test('縛りが出せる組だけを残し、代用と解除を区別する',()=>{
  for(const [rule,a,b,yes,no] of [
    ['suit',[0],[8],[12],[13]],['partial',[0,1],[8,10],[12,15],[13,15]],
    ['color',[0],[11],[15],[13]],['step',[0],[5],[10],[12]],
    ['strict',[0],[4],[8],[9]],['line',[0],[8],[16],[12]],
    ['fiveLock',[0],[9],[13],[12]],['milk',[0],[24],[29],[28]],
    ['banFace',[0],[12],[28],[32]],['wall',[0],[24],[28],[30]]
  ]){
    const p=lead(lead(pos(rule),a),b)
    assert.ok(can(p,yes)&&!can(p,no),rule)
    assert.ok(can({...p,lock:{}},no),rule)
  }
  const p=lead(lead(pos('suit','wild','joker'),[0,1]),[20,21])
  assert.ok(can(p,[25,52])&&!can(p,[26,52]))
  assert.ok(can({...p,rules:[...p.rules,'breakLock']},[26,52]))
  const q=lead(lead(pos('suit'),[0]),[24])
  assert.ok(!can(q,[13]))
  assert.deepEqual(lead({...q,rules:['suit','unlock']},[13]).lock,{})
  assert.ok(can(lead(lead(pos('strict'),[0]),[5]),[15]))
  assert.deepEqual(sorted([3,2,12,0]),[0,2,3,12])
})

test('マークと色が同時に縛られたら同じ代用の割り当てで両方を満たす',()=>{
  const p=lead(lead(pos('joker','wild','partial','color'),[0,1]),[5,7])
  assert.deepEqual(p.lock,{required:[1],red:1})
  assert.ok(!can(p,[10,52])) // ♦+♥では赤が2枚
  assert.ok(can(p,[8,52]))
  assert.ok(can({...p,rules:[...p.rules,'breakLock']},[10,52]))
  const run=lead(pos('joker','wildRun','stairs'),[0,4,8])
  assert.ok(!can({...run,lock:{required:[1]}},[12,16,52])) // すべて♠の階段
  assert.ok(can({...run,lock:{required:[0]}},[12,16,52]))
})
test('代用で数字が確定していれば数字縛り・山手線が働く',()=>{
  for(const [rule,gap] of [['step',1],['line',2]])for(const now of [true,false]){
    const p=lead(pos('joker','wild',rule),[0,now?1:52])
    const pair=[4*gap+1,now?52:4*gap+2]
    const q=lead(p,pair)
    assert.equal(q.lock.gap,gap)
    assert.ok(can(q,[8*gap,8*gap+1]))
    assert.ok(!can(q,[24,25]))
    if(now){
      const unlocked=lead({...p,rules:[...p.rules,'breakLock'],lock:{gap}},pair)
      assert.deepEqual(unlocked.lock,{})
      assert.ok(can(unlocked,[24,25]))
    }
  }
})

test('代用階段のマークは前後どちらの手でも確定し、縛り解除だけは優先',()=>{
  for(const current of [true,false]){
    const a=current?[0,4,8]:[0,52,8]
    const b=current?[24,52,32]:[24,28,32]
    for(const extra of [[],['breakLock']]){
      const p=lead(lead(pos('joker','wildRun','stairs','suit','color',...extra),a),b)
      assert.ok(can(p,[36,40,44]))
      const broken=current&&!!extra.length
      assert.equal(can(p,[37,41,45]),broken)
      assert.equal(p.lock.red,broken?undefined:0)
      assert.deepEqual(p.lock.suits,broken?undefined:[0,0,0])
    }
  }
  const hearts=lead(lead(pos('joker','stairs','wildRun','color'),[1,52,9]),[25,29,33])
  assert.equal(hearts.lock.red,3)
  assert.ok(can(hearts,[38,42,46]))
  assert.ok(!can(hearts,[36,40,44]))
})

test('組の代用で未確定の柄だけを自由とし、共通する実札の片縛りは残す',()=>{
  for(const first of [true,false]){
    const p=lead(lead(pos('joker','wild','partial'),first?[0,52]:[0,1]),first?[4,6]:[4,52])
    assert.deepEqual(p.lock.required,[0])
    assert.equal(p.lock.suits,undefined)
    assert.ok(can(p,[8,10])&&can(p,[8,11]))
    assert.ok(!can(p,[10,11]))
  }
  for(const [id,base] of [['fiveLock',8],['wall',24]])for(const release of [true,false]){
    const p=lead(pos('joker','wild',id,...release?['breakLock']:[]),[base,52])
    assert.equal(can(p,[base+6,base+7]),release)
    assert.ok(can(p,[base+4,base+6]))
    assert.ok(can(p,[base+4,base+7]))
    if(id==='wall')assert.ok(p.lock.sealed)
  }
  const double=lead(lead(pos('joker','double','wild','partial'),[0,1,52]),[4,5,53])
  assert.deepEqual(double.lock.required,[0,1])
  assert.ok(can(double,[8,9,10])&&!can(double,[8,10,11]))
})

test('ロックピックは縛りだけを解き、絵札禁止と数字効果の封印は場流れまで残す',()=>{
  const face=lead(lead(lead(pos('suit','banFace','unlock'),[0]),[12]),[13])
  assert.deepEqual(face.lock,{face:true})
  assert.ok(!can(face,[32]))
  assert.ok(can(face,[19]))
  const wall=lead(lead(pos('wall','unlock','jack'),[24]),[13])
  assert.deepEqual(wall.lock,{sealed:true})
  assert.ok(can(wall,[32]))
  assert.equal(lead(wall,[32]).lock.sealed,true)
})
