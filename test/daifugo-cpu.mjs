import test from 'node:test'
import assert from 'node:assert/strict'
import {deal,step} from '../lib/daifugo/round.ts'
import {decide} from '../lib/daifugo/cpu.ts'
import {view} from '../lib/daifugo/view.ts'
import {presets,toggle,ids,validRules} from '../lib/daifugo/rules.ts'
import {active} from '../lib/daifugo/ranks.ts'
import {deckSize,sorted} from '../lib/daifugo/cards.ts'
import {legal} from '../lib/daifugo/legal.ts'
import {board,play,act,full,packed} from './daifugo-fixture.mjs'

test('本人だけ。公開フィールドを列挙し、他席・捨て札・選択内容は渡さない',()=>{
  const r=deal(3,['joker']),v=view(r,r.turn)
  assert.deepEqual(v.hand,r.hands[r.turn])
  assert.equal('hands' in v,false)
  assert.doesNotThrow(()=>step(r,r.turn,decide(v,'normal').move))
  assert.throws(()=>view(r,-1))
  assert.throws(()=>decide(view(r,(r.turn+1)%3),'hard'))
  const x=play(board(['give'],[[16,52,53],[4,5],[12,8]]),[16])
  x.secret='not visible'
  x.hidden=[28,29]
  x.discard=[45,46]
  assert.equal(view(x,0).ask.kind,'give')
  const waiting=view(x,2)
  for(const name of ['hands','secret','discard','hidden','used','trades','queue','flow'])
    assert.ok(!(name in waiting))
  assert.ok(!waiting.ask)
  const a=view(act(x,'give',{cards:[52]}),2)
  const b=view(act(x,'give',{cards:[53]}),2)
  assert.deepEqual(a,b)
  const y=deal(4,['tribute','inner'],full(4),full(),0)
  assert.deepEqual(view(act(y,'exchange',{cards:[0,4]}),1),view(act(y,'exchange',{cards:[8,12]}),1))
})
test('強さ3段階、説明と札を対応させ、危険な上がりを避ける',()=>{
  const p=view(board(['cut','f8'],[[0,20,21,52],[4,5],[8,10]]),0)
  const cardChoice=level=>legal(p,p.hand).find(x=>x.key===decide(p,level).move.key).cards
  assert.deepEqual(cardChoice('easy'),[0])
  assert.deepEqual(cardChoice('normal'),[20,21])
  assert.match(decide(p,'hard').reason,/8切り|流/)
  const v=view(board(['fTop'],[[4,48],[0],[8,10]]),0)
  assert.ok(decide(v,'hard').move.key.includes(':48:'))
  const q=play(board(['cut','fourStop'],[[20,0],[4,5,36],[9,11]]),[20])
  assert.equal(decide(view(q,1),'hard').move.key,'fourStop')
})
test('7渡しや7付けの枚数と反則見込みは実際の追加操作と一致する',()=>{
  for(const mixed of [false,true]){
    const rules=['joker','wild','give','fGive',...mixed?['wildFx']:[]]
    const r=play(board(rules,[[12,13,6],[0,4,16,52],[8,9]]),[12,13])
    const v=view(r,1),best=decide(v,'hard')
    const next=play(r,[16,52])
    assert.equal(next.ask.count,mixed?2:1)
    const after=act(next,'give',{cards:mixed?[0,4]:[0]})
    assert.equal(after.losers.includes(1),mixed)
    assert.equal(best.move.key==='pass',mixed)
  }
  const r=play(board(['sevenTrash','trash','fTrash'],[[12,4],[16,0],[8,9]]),[12])
  assert.notEqual(decide(view(r,1),'hard').move.key,'pass')
  assert.deepEqual(act(play(r,[16]),'sevenTrash',{cards:[0]}).winners,[1])
})
test('解説は実際の選択を比較する。同じ操作の札、対象、革命を別に扱う',async()=>{
  const {teach,sameMove}=await import('../lib/daifugo/explain.ts')
  const r=play(board(['give'],[[0,16,48],[2,3],[6,7]]),[16])
  const different=teach(view(r,0),{key:'give',cards:[48]})
  assert.match(different.reason,/おすすめ/)
  assert.deepEqual(different.cards,[0])
  assert.doesNotMatch(teach(view(r,0),{key:'give',cards:[0]}).reason,/おすすめ/)
  assert.equal(sameMove({key:'give',cards:[1,5]},{key:'give',cards:[5,1]}),true)
  assert.equal(sameMove({key:'point',target:0},{key:'point',target:1}),false)
  assert.equal(sameMove({key:'group:0',decline:true},{key:'group:0'}),false)
  assert.equal(sameMove({key:'group:0',decline:false},{key:'group:0'}),true)
  const q=play(board(['bomb'],[[36,12,13],[1,5],[7,8]]),[36])
  const tip=teach(view(q,0),{key:'bomb',cards:[12]})
  assert.match(tip.reason,/おすすめ.*6/)
  assert.equal(tip.cards,undefined,'数字を札IDとして扱わない')
})
test('シーフで札を受け取る手は上がりにも反則にもならない',()=>{
  for(const many of [false,true]){
    for(const death of [false,true]){
      const rules=['thief',...many?['fMany']:[],...death?['death']:[]]
      const r=play(board(rules,[[0,1,2,32],[4,5,6],[8],[12,16]]),[0,1,2])
      const next=play(r,[4,5,6])
      const best=decide(view(r,1),'hard')
      assert.deepEqual(next.hands[1],death?[]:[8])
      assert.equal(best.move.key==='pass',many&&death)
      assert.equal(next.losers.includes(1),many&&death)
      assert.equal(best.reason.includes('上がれます'),!many&&death)
    }
  }
})
function rng(start){
  let s=start
  return ()=>{s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
}
function shuffled(n,random){
  const v=full(n)
  for(let i=n-1;i>0;i--){const j=Math.floor(random()*(i+1));[v[i],v[j]]=[v[j],v[i]]}
  return v
}
function mixed(random,chance){
  let r=[]
  for(const n of shuffled(ids.length,random))if(random()<chance)r=toggle(r,ids[n],true)
  return r
}
test('3〜6人、3段階、連戦、全設定を含む組み合わせで札と順位が保存され最後まで進む',()=>{
  const seen=new Set(),random=rng(26),perCount=Number(process.env.DF_SIMS??12)
  let games=0,turns=0
  for(let count=3;count<=6;count++){
    for(let i=0;i<perCount;i++){
      const rules=Object.values(presets)[i]??mixed(random,i===3?1:0.15+random()*0.8)
      assert.ok(validRules(rules))
      for(const k of rules)seen.add(k)
      const all=full(deckSize(rules))
      let previous=[]
      for(let n=0;n<2;n++){
        let r=deal(count,rules,previous,shuffled(all.length,random),n)
        try{
          while(!r.order){
            assert.ok(active(r,r.turn)&&r.hands[r.turn].length)
            assert.ok(r.ply<850,'終局上限')
            const v=view(r,r.turn)
            const d=decide(v,['easy','normal','hard'][(i+r.turn)%3])
            assert.ok(d.reason.length>=6)
            r=step(r,r.turn,i===5&&r.ply===6?{key:'resign'}:d.move,size=>Math.floor(random()*size))
            assert.deepEqual(packed(r),all)
            turns++
          }
          assert.deepEqual(sorted(r.order),full(count))
          previous=r.order
          games++
        }catch(e){
          throw new Error(JSON.stringify({count,i,n,rules,turn:r.turn,ask:r.ask,history:r.log.slice(-5)})+' '+e.message,{cause:e})
        }
      }
    }
  }
  assert.deepEqual(ids.filter(k=>!seen.has(k)),[])
  console.log('完走',games,'ゲーム',turns,'手',seen.size,'ルール')
})

test('4止め・7カウンターも最後の札の反則を予告し、CPUは見送る',()=>{
  for(const [key,cards,foul] of [['fourStop',[4,5],'fMany'],['fourStop',[4,5],'fTop'],['sevenCounter',[18],'fTop']]){
    for(const last of [true,false])for(const enabled of [true,false]){
      const r=board(['cut',key,...enabled?[foul]:[]],[[20,3],last?cards:[...cards,6],[10,12]])
      if(foul==='fTop'){
        const top=key==='fourStop'?4:7
        r.custom=[...full(13).map(n=>n+3).filter(n=>n!==top),top]
      }
      const q=play(r,[20])
      const advice=decide(view(q,1),'hard')
      const a=act(q,key,{cards})
      assert.deepEqual(a.losers,enabled&&last?[1]:[])
      assert.deepEqual(a.winners,!enabled&&last?[1]:[])
      assert.equal(advice.move.key,enabled&&last?'skip':key)
      assert.equal(q.ask.foul,enabled&&last?foul:undefined)
    }
  }
})

test('Qボンバーで複数の数字を同時に指定しても自爆失格を避ける',()=>{
  for(const enabled of [true,false]){
    const r=play(board(enabled?['bomb','fBomb']:['bomb'],[[36,37,0,4],[2,5],[8,12]]),[36,37])
    const {move}=decide(view(r,0),'hard')
    const a=step(r,0,move)
    assert.deepEqual(a.losers,[])
    assert.equal(a.hands[0].length,enabled?1:0)
    assert.equal(move.cards.length,2)
  }
})

test('強いCPUは手札が強くても大革命の即上がりを辞退しない',()=>{
  const r=board(['great','chooseRev'],[[48,49,50,51,40],[4,6],[11,12]])
  const {move,reason}=decide(view(r,0),'hard')
  assert.ok(!move.decline)
  assert.match(reason,/上がれます/)
  assert.deepEqual(step(r,0,move).winners,[0])
})

test('革命で反則上がりになるとき全難度が選択可能な辞退を使う',()=>{
  for(const choose of [true,false]){
    const rules=['rev','fRev',...choose?['chooseRev']:[]]
    const r=board(rules,[[0,1,2,3,8],[4,5,6,7],[9,10,11]])
    r.rev=!choose
    const turn=play(r,[0,1,2,3],choose?{decline:true}:{})
    for(const level of ['easy','normal','hard']){
      const {move,reason}=decide(view(turn,1),level)
      if(!choose){
        assert.equal(move.key,'pass')
        continue
      }
      assert.equal(move.decline,true,level)
      assert.match(reason,/革命/)
      assert.deepEqual(step(turn,1,move).winners,[1])
    }
  }
})
