import test from 'node:test'
import assert from 'node:assert/strict'
import {pack} from '../lib/poker/cards.ts'
import {deal,step} from '../lib/poker/round.ts'
import {view} from '../lib/poker/view.ts'
import {analyze,review,choices,verdict} from '../lib/poker/review.ts'
import {projection,sample,trialDecks} from '../lib/poker/odds.ts'
import {act,passive,cards,seeded} from './poker-helpers.mjs'

const start=(variant='holdem')=>deal(2,variant,{dealer:0,deck:pack})
function river(){
  let r=start()
  while(r.stage!=='river')r=passive(r)
  return r
}
const call={key:'call'},fold={key:'fold'},check={key:'check'}
const swap=cards=>({key:'draw',cards})
function run(p,m,initial=p.hand){
  const iter=review(p,m,initial)
  let item=iter.next()
  assert.equal(item.done,false)
  while(!item.done)item=iter.next()
  return item.value
}

test('リバーでロイヤルフラッシュ。誤って降りる代わりに全額コール',()=>{
  const r=act(river(),'raise',980)
  const v={...view(r,0),hand:cards('As Ks'),board:cards('Qs Js Ts 7d 2c')}
  const royal=run(v,fold)
  assert.equal(royal.mistake,true)
  assert.equal(royal.actual.net,0)
  assert.deepEqual(royal.best,{move:call,cost:980,net:1020})
  assert.match(royal.reason,/ロイヤルフラッシュ/)
  assert.match(royal.reason,/980/)
  assert.deepEqual(royal,run(v,fold))
  assert.equal(run(v,call).mistake,false)
  assert.doesNotMatch(run(v,call).reason,/降りると/)
  const weak={...v,hand:cards('2c 3d'),board:cards('5h 7s 9d Jh Kc')}
  assert.equal(run(weak,call).best.move.key,'fold')
})

test('場だけで同点なら増額に差がなく、ベットとレイズは実際の額・上限・追加分を守る',()=>{
  const v={...view(river(),1),hand:cards('3c 4d'),board:cards('As Ks Qs Js Ts')}
  const raise={key:'raise',to:810}
  const a=run(v,raise)
  assert.equal(a.actual.cost,810)
  assert.equal(a.actual.net,20)
  assert.equal(a.gap,0)
  assert.match(a.reason,/同じ|変わりません/)
  assert.doesNotMatch(a.reason,/取り戻しにくい/)
  assert.equal(a.mistake,false)
  assert.deepEqual(choices(v,raise),[check,{key:'raise',to:20},raise])
  const sb=view(start(),0)
  assert.equal(run(sb,{key:'raise',to:95}).actual.cost,85)
  assert.throws(()=>run(sb,check))
  assert.throws(()=>run({...sb,seat:1},call))
  assert.throws(()=>run(v,{key:'raise',to:1001}))
})

test('取り分から追加額だけを引き、自分の参加できないサイドポットは除く',()=>{
  // 100 vs 1450 vs 1450. Hero calls the blind before facing the raise.
  let r=deal(3,'holdem',{dealer:0,stack:[100,1450,1450],deck:pack})
  r=act(r,'call')
  r=act(r,'raise',1450)
  r=act(r,'call')
  const v=view(r,0),c=projection(v,call)
  assert.equal(c.cost,80)
  assert.equal(c.net([3,2,1]),220)
  assert.equal(c.net([1,3,2]),-80)
  assert.equal(c.net([2,2,1]),70)
  const long=view(deal(2,'holdem',{dealer:0,deck:pack,stack:[1900,100]}),0)
  const all=projection(long,{key:'raise',to:1900})
  assert.equal(all.net([2,1]),110)
  assert.equal(all.net([1,2]),-90)
  assert.equal(projection(long,fold).net([2,1]),0)
})

test('交換の全32通りを同じ未知札で比較し、選択順を無視する',()=>{
  const r=passive(passive(start('draw')))
  const v={...view(r,1),hand:cards('Ts Js Qs Ks As')}
  const all=choices(v,swap([]))
  assert.equal(new Set(all.map(m=>JSON.stringify(m.cards))).size,32)
  assert.deepEqual(all.map(m=>m.cards.length).sort(),[0,...Array(5).fill(1),...Array(10).fill(2),...Array(10).fill(3),...Array(5).fill(4),5])
  const keep=run(v,swap(v.hand))
  assert.equal(keep.mistake,true)
  assert.deepEqual(keep.best.move,swap([]))
  assert.match(keep.reason,/ロイヤルフラッシュ/)
  assert.deepEqual(keep,run(v,swap(v.hand.slice().reverse())))
  assert.equal(run(v,swap([])).mistake,false)
  const pair={...v,hand:cards('Ah Ad As Ac 2h')}
  assert.ok(run(pair,swap(pair.hand)).best.move.cards.every(c=>c===pair.hand[4]))
  assert.throws(()=>run(v,swap([v.hand[2],v.hand[2]])))
})

test('交換前の賭けでは本人の交換を含め、交換後は本人の既知の札だけで評価',()=>{
  let r=start('draw')
  const v={...view(r,0),hand:cards('Ah Ad 8c 6s 3d')}
  const simulated=sample(v,v.hand,seeded(7))
  assert.equal(simulated.hands[0].filter(c=>v.hand.includes(c)).length,2)
  assert.equal(simulated.hands[1].length,5)
  while(r.stage!=='draw')r=passive(r)
  const first=view(r,1)
  const move=swap(first.hand.slice(0,3))
  const a=run(first,move)
  const hidden={...r,deck:r.deck.slice().reverse(),hands:[r.hands[0].slice().reverse(),r.hands[1]]}
  assert.deepEqual(a,run(view(hidden,1),move))
  const left=act(r,'draw',move.cards),right=act(hidden,'draw',move.cards)
  assert.notDeepEqual(left.hands[1],right.hands[1])
  r=act(left,'draw',[])
  for(let seed=1;seed<=30;seed++){
    const current=view(r,r.turn)
    const after=sample(current,first.hand,seeded(seed))
    assert.deepEqual(after.hands[r.turn],current.hand)
    assert.ok(!after.hands.flat().some(c=>move.cards.includes(c)))
  }
})

test('交換後、再利用可能な捨て札が出るのは補充後の席に限る',()=>{
  let r=deal(6,'draw',{dealer:5,deck:pack})
  while(r.stage!=='draw')r=passive(r)
  const dead=r.hands[0]
  while(r.stage==='draw')r=act(r,'draw',r.hands[r.turn])
  const v=view(r,0)
  let reused=false
  for(let i=0;i<30;i++){
    const {hands}=sample(v,dead,seeded(i+1))
    assert.equal(new Set(hands.flat()).size,30)
    assert.ok(!hands.slice(0,4).flat().some(c=>dead.includes(c)))
    reused||=hands.slice(4).flat().some(c=>dead.includes(c))
  }
  assert.ok(reused)
})

test('平均との差が2点・ポットの5%・標準誤差の3倍を超えたときだけ悪手候補',()=>{
  for(const [pot,error,threshold] of [[20,0,2],[200,2,10],[100,3,9]]){
    assert.deepEqual(verdict(pot,threshold,error),{threshold,mistake:false})
    assert.deepEqual(verdict(pot,threshold+0.01,error),{threshold,mistake:true})
  }
})

test('履歴の分析は自分の選択だけ。悪手候補を優先し交換後だけ既知の捨て札を使う',async()=>{
  const {replay}=await import('../lib/poker/replay.ts')
  const {examples}=await import('./poker-history-scenes.mjs')
  function all(game){
    const iter=analyze(game)
    let step=iter.next()
    while(!step.done)step=iter.next()
    return step.value
  }
  const game=replay(examples[1]),list=all(game)
  assert.deepEqual(list.map(f=>f.step).sort(),[2,3,5])
  assert.equal(list[0].step,3)
  assert.equal(list[0].mistake,true)
  for(const item of list){
    const i=item.step-1
    const advice=run(game.frames[i],game.moves[i],examples[1].hand)
    assert.deepEqual(item,{...advice,step:item.step})
  }
  assert.deepEqual(all(replay(examples[2])),[])
  assert.equal(all(replay(examples[0]))[0].step,24)
})

test('本人が補充時または補充後に5枚交換しても4番目の人に捨て札は回らない',()=>{
  const fixed=n=>n-1
  let r=deal(6,'draw',{dealer:5,deck:pack})
  while(r.stage!=='draw')r=passive(r)
  const original=r.hands
  while(r.stage==='draw')r=step(r,r.turn,{key:'draw',cards:r.hands[r.turn]},fixed)
  for(const seat of [4,5]){
    const v=view(r,seat),{hands}=sample(v,original[seat],fixed)
    assert.deepEqual(hands[seat],v.hand)
    assert.deepEqual(hands[3],r.hands[3])
    assert.equal(new Set(hands.flat()).size,30)
    assert.ok(hands.flat().every(c=>!original[seat].includes(c)))
  }
})

test('6人ドローで交換枚数と親を変えても自分の手と場に残った札の一意性を保つ',()=>{
  for(let dealer=0;dealer<6;dealer++){
    for(let amount=0;amount<=5;amount++){
      let r=deal(6,'draw',{dealer,deck:pack})
      while(r.stage!=='draw')r=passive(r)
      const original=r.hands
      const random=seeded(1+dealer*6+amount)
      while(r.stage==='draw'){
        const cards=r.hands[r.turn].slice(0,r.turn===dealer?amount:5)
        r=step(r,r.turn,{key:'draw',cards},random)
      }
      for(let seat=0;seat<6;seat++){
        const v=view(r,seat),{hands}=sample(v,original[seat],random)
        assert.deepEqual(hands[seat],v.hand)
        assert.equal(new Set(hands.flat()).size,30)
        assert.ok(hands.flat().every(c=>pack.includes(c)))
      }
    }
  }
})

test('1試行の全候補で同じ乱数を使い、隣の試行ではシャッフル列を使い回さない',()=>{
  const next=trialDecks()
  const words=rng=>Array.from({length:2*pack.length},()=>rng(2**32))
  const seen=new Set()
  for(let i=0;i<512;i++){
    const make=next()
    const row=words(make())
    assert.deepEqual(row,words(make()))
    for(const n of row){
      assert.equal(seen.has(n),false,'試行 '+i+' で乱数列が重複')
      seen.add(n)
    }
  }
})

test('オールインで相手が同じ額を出せないときは上限と返金を説明する',()=>{
  const r=deal(2,'holdem',{dealer:0,stack:[1970,30],deck:pack})
  const v={...view(r,0),hand:cards('Ah Ad')}
  const a=run(v,fold)
  assert.deepEqual(a.best.move,{key:'raise',to:40})
  assert.match(a.reason,/払える範囲/)
  assert.match(a.reason,/10点.*戻/)
  assert.doesNotMatch(a.reason,/同じ額まで/)
})

test('オールインで交換後すぐ精算する場合にベットを案内しない',()=>{
  const r=deal(2,'draw',{dealer:0,stack:[10,1990],deck:pack})
  const v={...view(r,1),hand:cards('Ts Js Qs Ks As')}
  const a=run(v,swap(v.hand))
  assert.deepEqual(a.best.move,swap([]))
  assert.doesNotMatch(a.reason,/ベット/)
  assert.match(a.reason,/この5枚/)
})

test('受け取った5枚を先に山に固定し、相手の交換判断に混ぜない',()=>{
  const original=cards('3h 4d 8d 6s 7d'),received=cards('9s 9c Qs Js Ad')
  const rest=pack.filter(c=>!original.includes(c)&&!received.includes(c))
  const deck=original.flatMap(c=>[c,rest.shift()]).concat(received,rest)
  let r=deal(2,'draw',{dealer:1,deck})
  while(r.stage!=='draw')r=passive(r)
  r=act(r,'draw',r.hands[0])
  r=act(r,'draw',r.hands[1].slice(0,3))
  const v=view(r,0)
  assert.deepEqual(v.hand,received)
  const answer=run(v,check,original)
  assert.equal(answer.mistake,false,'平均差 '+answer.gap+'点 / 目安 '+answer.threshold+'点')
  assert.equal(answer.gap,1.796875)
})

test('6人の交換後、補充に使える札だけから本人の受取札を割り当てる',()=>{
  const fixed=n=>n-1
  // Five draws of four leave only two cards in the stock. The final
  // player needs three or more recycled cards, despite no prior full swaps.
  let r=deal(6,'draw',{dealer:5,deck:pack})
  while(r.stage!=='draw')r=passive(r)
  const original=r.hands
  for(let i=0;i<6;i++)r=step(r,i,swap(r.hands[i].slice(0,i===5?5:4)),fixed)
  assert.equal(r.hands[5].filter(c=>original.flat().includes(c)).length,3)
  for(const seat of [1,4,5]){
    const v=view(r,seat)
    for(let seed=1;seed<=50;seed++){
      let calls=0
      const rng=seeded(seed)
      const {hands}=sample(v,original[seat],size=>{calls++;return rng(size)})
      assert.deepEqual(hands[seat],v.hand)
      assert.equal(new Set(hands.flat()).size,30)
      const dead=original[seat].filter(c=>!v.hand.includes(c))
      assert.ok(hands.slice(0,5).flat().every(c=>!dead.includes(c)))
      assert.ok(calls<=2*pack.length)
    }
  }
})
