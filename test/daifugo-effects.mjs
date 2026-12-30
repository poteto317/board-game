import {cpuDelay} from '../app/daifugo/timing.ts'
import {view,latestClear} from '../lib/daifugo/view.ts'
import {preview} from '../lib/daifugo/effects.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {step} from '../lib/daifugo/round.ts'
import {sequence} from '../lib/daifugo/model.ts'
import {board,full,act,ask,pass,pick,play,packed,set} from './daifugo-fixture.mjs'

function start(rules,cards,extra=2,flags={}){
  const rest=full().filter(c=>!cards.includes(c))
  const r=board(rules,[[...cards,...rest.splice(0,extra)],rest.splice(0,4),rest.splice(0,4),rest.splice(0,4)])
  return {...r,...flags}
}
function fire(rule,cards,flags={},extra=2){
  const rules=Array.isArray(rule)?rule:[rule]
  return play(start(rules,cards,extra,flags),cards)
}
test('暴君の配布先と選択順を同じ乱数で再現できる',()=>{
  const r=start(['tyrant'],[48],2,{discard:[43,44,45,46]})
  const x=pick(r,[48])
  const sizes=[]
  const a=step(r,0,{key:x.key},n=>{sizes.push(n);return n-1})
  const b=step(r,0,{key:x.key},n=>n-1)
  assert.deepEqual(sizes,[4,3,2])
  assert.deepEqual(a,b)
  assert.deepEqual(a.discard,[43])
  assert.deepEqual(a.hands.slice(1).map(h=>h.at(-1)),[46,45,44])
  assert.deepEqual(r.discard,[43,44,45,46])
})
test('革命ごとの条件、重複、革命返し、辞退、一時反転のリセット',()=>{
  for(const [key,hand,base=[]] of [
    ['rev',set(4,4)],['runRev',[0,4,8,12],['stairs']],['empRev',[0,5,10,15],['emperor']],
    ['jokerRev',[52,53],['joker','double']],['omen',set(6,3)],['sevenRev',set(7,3)],['coup',set(9,3)],
    ['super',[...set(4,4),52],['wild','joker']],['nuclear',[...set(5,4),52,53],['wild','double','joker']]
  ]){
    const r=fire([...base,key],hand)
    assert.equal(r.rev,true,key)
    assert.equal(fire(base,hand).rev,false,key)
    assert.equal(r.frozen,['super','nuclear'].includes(key))
    assert.equal(fire([...base,key],hand,{rev:true}).rev,false,key)
  }
  assert.ok(fire('cross',[0,1,12,24]).rev)
  assert.ok(fire('skipRun',[0,8,16,24]).rev)
  const g=set(13,4)
  assert.ok(!play(start(['rev','chooseRev'],g),g,{decline:true}).rev)
  assert.ok(fire(['rev','noReturn'],g).frozen)
  assert.ok(!fire(['rev','noReturn'],g,{frozen:true}).rev)
  assert.equal(sequence(fire('church',set(13,3))).at(-2),13)
  assert.equal(sequence(fire(['wild','joker','absolute'],[...set(6,4),52])).at(-2),6)
  const j=fire(['jack','sixBack'],[32])
  assert.ok(j.back&&!j.rev)
  assert.equal(pass(pass(pass(j))).back,false)
  const j2=play(board(['jack','sixBack'],[[32,5],[12,6],[2,44]]),[32])
  assert.equal(play(j2,[12]).back,false)
  assert.ok(!fire([], [32]).back)
  assert.ok(fire(['rev','jack'],set(11,4)).back)
})
test('即上がりと特殊な返しの流し、革命が重なっても一度だけ',()=>{
  for(const [key,hand] of [['great',set(15,4)],['lucky',set(7,3)],['missile',[...set(5,4),52,53]]]){
    const opt=['wild','joker','double','rev']
    assert.deepEqual(fire([...opt,key],hand).winners,[0],key)
    assert.deepEqual(fire(opt,hand).winners,[],key)
  }
  for(const [key,pile,hand] of [['spade',[52],[0]],['storm',[24],[0,1,2]],['assassin',[49],[2]],['fusion',[4,5],[6,7]]]){
    const r=play(play(board([key,'joker'],[[...pile,40],[...hand,20],[1,22]]),pile),hand)
    assert.equal(r.turn,1,key)
    assert.ok(!r.pile,key)
    assert.equal(r.rev,key==='fusion')
  }
})
test('場流れ・方向・スキップのON/OFF、階段と代用札への適用範囲',()=>{
  for(const [key,hand,rev=false] of [['cut',[20]],['fourCut',[4]],['sixCut',[12],true],['sevenCut',[16],true],['neck',[12,13]],['ambulance',[24,25]]]){
    assert.equal(fire(key,hand,{rev}).pile,undefined,key)
    assert.ok(fire([],hand,{rev}).pile,key)
  }
  assert.ok(fire(['cut','noCut'],[20],{rev:true}).pile)
  assert.ok(fire(['cut','stairs'],[16,20,24]).pile)
  assert.ok(!fire(['cut','stairs','run8'],[16,20,24]).pile)
  assert.ok(fire(['cut','stairs','run8','joker','wildRun'],[16,52,24]).pile)
  assert.ok(!fire(['cut','stairs','run8','joker','wildRun','wildFx'],[16,52,24]).pile)
  for(const [k,n] of [['nine',9],['queen',12],['king',13]]){
    assert.equal(fire(k,set(n,2)).turn,3)
    assert.equal(fire([k,'odd'],set(n,2)).direction,1)
    assert.equal(fire([],set(n,1)).direction,1)
  }
  for(const [k,n] of [['five',5],['tenSkip',10],['kingSkip',13]]){
    assert.equal(fire(k,set(n,2)).turn,3)
    assert.equal(fire([k,'once'],set(n,2)).turn,2)
    assert.equal(fire([],set(n,2)).turn,1)
  }
  assert.equal(fire(['wild','joker','five'],[8,52]).turn,2)
  assert.equal(fire(['wild','joker','five','wildFx'],[8,52]).turn,3)
  assert.equal(fire(['nine','stairs','runFx'],[20,24,28]).direction,-1)
  assert.equal(fire(['nine','stairs'],[20,24,28]).direction,1)
  assert.equal(fire(['jack'],[32],{lock:{sealed:true}}).back,false)
})
test('場流しの札は公開されるが次の場の強さには影響しない',()=>{
  const r=fire('cut',[20,21])
  const cut={rule:'cut',owner:0,cards:[20,21]}
  assert.equal(r.pile,undefined)
  assert.deepEqual(latestClear(view(r,1)),cut)
  assert.equal(cpuDelay(r,true),720)
  const next=play(r,[0])
  const v=view(next,1)
  assert.equal(latestClear(v),undefined)
  assert.deepEqual(v.log.at(-2).cleared,cut)
  assert.equal(cpuDelay(next,true),120)
  assert.equal(cpuDelay(next,false),720)
  assert.equal(latestClear(fire('fourCut',[4])).rule,'fourCut')
  assert.equal(latestClear(fire(['cut','noCut'],[20],{rev:true})),undefined)
  assert.equal(latestClear(pass(pass(pass(fire([],[20]))))),undefined)
  assert.equal(latestClear({...r,log:[{seat:0,text:'旧ログ'}]}),undefined)
})
test('8切りへの応答は順番に。無効な止め方を拒否し、見送りもできる',()=>{
  const hands=[[20,44],[4,5,12],[18,21],[6,35]]
  const r=play(board(['cut','sevenCounter','fourStop'],hands),[20])
  assert.equal(ask(r),'counter')
  assert.equal(r.turn,1)
  assert.throws(()=>act(r,'fourStop',{cards:[4]}))
  assert.throws(()=>act(r,'fourStop',{cards:[4,6]}))
  const x=act(r,'fourStop',{cards:[4,5]})
  assert.equal(latestClear(r),undefined)
  assert.deepEqual(latestClear(x),{rule:'fourStop',owner:0,cards:[20]})
  assert.equal(x.turn,1)
  assert.ok(!x.pile&&!x.ask)
  const y=act(act(r,'skip'),'sevenCounter',{cards:[18]})
  assert.equal(y.turn,1)
  assert.equal(latestClear(y),undefined)
  assert.deepEqual(y.pile.cards,[20])
  assert.equal(act(act(act(r,'skip'),'skip'),'skip').turn,0)
})
test('7渡し・10捨て・7付けの枚数、追加操作の禁止上がり',()=>{
  for(const [k,f,n] of [['give','fGive',7],['trash','fTrash',10],['sevenTrash',null,7]]){
    const r=fire(k,set(n,2))
    assert.equal(ask(r),k)
    assert.equal(r.ask.count,2)
    assert.throws(()=>act(r,k,{cards:[0]}))
    assert.throws(()=>act(r,k,{cards:[0,0]}))
    assert.throws(()=>act(r,k,{cards:[25,0]}))
    const x=act(r,k,{cards:[0,1]})
    assert.deepEqual(x.winners,[0])
    assert.equal(x.hands[1].includes(0),k==='give')
    assert.ok(!fire([],set(n,2)).ask)
    if(f){
      const t=fire([k,f],set(n,2),{},1)
      assert.equal(t.ask.count,1)
      assert.deepEqual(act(t,k,{cards:[0]}).losers,[0])
    }
  }
})
test('Qボンバーは相手の手を知らずに指定し、同時上がりは出し手から',()=>{
  const r=play(board(['bomb','bombJ','joker'],[[36,37,0],[1],[52],[2,53]]),[36,37])
  assert.equal(ask(r),'bomb')
  assert.throws(()=>act(r,'bomb',{cards:[3,3]}))
  assert.throws(()=>act(r,'bomb',{cards:[3,17]}))
  assert.deepEqual(act(r,'bomb',{cards:[16,3]}).order,[0,1,2,3])
  const x=play(board(['bomb','fBomb'],[[36,4],[5],[8]]),[36])
  assert.throws(()=>act(x,'bomb',{cards:[16]}))
  assert.deepEqual(act(x,'bomb',{cards:[4]}).order,[1,2,0])
})
test('対象・手番の指定、強い札からの処分、9クイックと次期エース',()=>{
  for(const [k,n,count] of [['death',4,1],['mary',12,2],['thief',4,1]]){
    const r=fire(k,set(n,3))
    assert.equal(r.hands[1].length,4-count)
    assert.equal(r.hands[0].length,k==='thief'?3:2)
    assert.equal(fire([],set(n,3)).hands[1].length,4)
  }
  const doom=fire('doom',set(4,4))
  assert.throws(()=>act(doom,'doom',{target:0}))
  assert.deepEqual(act(doom,'doom',{target:2}).losers,[2])
  const point=fire('point',[28])
  assert.equal(act(point,'point',{target:3}).turn,3)
  const q=fire('quick',[24])
  assert.equal(q.turn,0)
  assert.equal(pass(q).turn,1)
  const a=play(play(board(['ace'],[[44,2],[48,5],[6,7]]),[44]),[48])
  assert.equal(pass(pass(a)).turn,0)
})
test('公開済みの捨て札だけを1度限り回収し、手札と交換できる',()=>{
  for(const [k,cards] of [['raise',[4]],['satan',[12,13,14]],['pickup',[24]],['black7',[16]],['zombie',[0,1,2]],['galaxy',[24,25,26]]]){
    const r=fire(k,cards,{discard:[45,46,47],used:[47]})
    assert.equal(ask(r),k)
    const give=['black7','zombie'].includes(k),target=give?1:undefined
    const params={cards:k==='galaxy'?[45,46,0,1]:[45],...give?{target}:{}}
    assert.throws(()=>act(r,k,{...params,cards:[47]}))
    const x=act(r,k,params)
    assert.ok(x.used.includes(45))
    assert.ok(x.hands[target??0].includes(45))
    assert.deepEqual(packed(x),packed(r))
    assert.ok(!fire([],cards,{discard:[45,46]}).ask)
  }
  const z=fire('tyrant',[48],{discard:[45,46,47]})
  assert.equal(z.used.length,3)
  const tax=play(play(board(['tax'],[[1,2],[44,5],[6,7]]),[1]),[44])
  assert.ok(act(tax,'tax',{cards:[1]}).hands[1].includes(1))
  const s=pass(pass(pass(fire('salvage',[0]))))
  assert.equal(ask(s),'salvage')
  assert.equal(act(s,'skip').turn,0)
  const t=act(s,'salvage',{cards:[0]})
  assert.ok(t.hands[0].includes(0))
  assert.equal(ask(pass(pass(pass(play(t,[0]))))),undefined)
})
test('反則は事前の強さと効果で判定し、OFFなら上がれる',()=>{
  for(const [k,cards,base=[],rev=false] of [
    ['fTop',[48]],['fTop',[0],[],true],['fJoker',[52],['joker']],['f8',[20],['cut']],['fSpade',[0]],
    ['fJack',[32],['jack']],['fGive',[16],['give']],['fTrash',[28],['trash']],['fRev',set(6,4),['rev']],
    ['fRun',[0,4,8],['stairs']],['fMany',[8,9]],['fBomb',[36],['bomb']]
  ]){
    const r=fire([...base,k],cards,{rev},0)
    assert.deepEqual(r.losers,[0],k)
    assert.deepEqual(fire(base,cards,{rev},0).winners,[0],k)
  }
  const r=play(board(['joker','spade','fCounter'],[[52,3],[0],[12,13],[8,9]]),[52])
  assert.deepEqual(play(r,[0]).losers,[1])
  assert.deepEqual(fire(['rev','fTop'],set(3,4),{},0).winners,[0])
})

test('革命の重複では特殊順と封印を維持し、反転は最大1回',()=>{
  for(const [n,small,big,top] of [[9,'coup','absolute',9],[6,'omen','super',3],[7,'sevenRev','absolute',7],[9,'coup','nuclear',3]]){
    const many=big==='nuclear'?4:3
    const r=fire(['wild','joker','double','rev',small,big],[...set(n,many),52,53])
    assert.equal(r.frozen,true)
    assert.equal(sequence(r).at(-2),top)
    assert.equal(r.rev,big!=='absolute')
  }
  assert.equal(sequence(fire(['wild','joker','double','absolute','nuclear'],[...set(8,4),52,53])).at(-2),8)
})
test('7カウンターでは8を出した次の人へ。重なった手番指定やスキップを解除',()=>{
  for(const rule of ['quick','point','tenSkip']){
    const r=board(['stairs','run8','runFx','cut','sevenCounter',rule],[[20,24,28,3],[18,4,12],[8,10]])
    const a=play(r,[20,24,28])
    const b=rule==='point'?act(a,'point',{target:2}):a
    const c=act(b,'sevenCounter',{cards:[18]})
    assert.equal(c.turn,1)
    assert.deepEqual(c.pile.cards,[20,24,28])
    assert.equal(act(act(b,'skip'),'skip').turn,0)
  }
})

test('出し切りでは本人の指定を省き、発動したという記録を残さない',()=>{
  for(const [id,cards,title] of [['bomb',[36],'Qボンバー'],['doom',set(4,4),'死の宣告'],['point',[28],'究極点']]){
    const r=fire(id,cards,{},0)
    assert.deepEqual(r.winners,[0])
    assert.equal(ask(r),undefined)
    assert.match(r.log.find(x=>x.cards).text,new RegExp(title+'（出し切りで省略）'))
  }
  const foul=fire(['bomb','fBomb'],[36],{},0)
  assert.deepEqual(foul.losers,[0])
  assert.equal(ask(foul),undefined)
  assert.match(foul.log.find(x=>x.cards).text,/出し切りで省略/)
  assert.equal(ask(fire('bomb',[36],{},1)),'bomb')
})

test('縛りを生む手は効果を選択前に明示し、実際の制約と一致する',()=>{
  for(const [id,card,title,lock] of [
    ['fiveLock',8,'5縛り',{suits:[0]}],['wall',24,'9の鉄壁',{sealed:true,suits:[0]}],
    ['banFace',12,'2桁封じ',{face:true}]
  ])for(const enabled of [true,false]){
    const r=start(enabled?[id]:[],[card])
    const fx=preview(r,pick(r,[card]))
    const a=play(r,[card])
    assert.equal(fx.effects.includes(id),enabled)
    assert.equal(a.log[0].text.includes(title),enabled)
    assert.deepEqual(a.lock,enabled?lock:{})
    assert.deepEqual(fx.lock,a.lock)
  }
  const cut=fire(['ambulance','wall'],[24,25])
  assert.equal(cut.pile,undefined)
  assert.doesNotMatch(cut.log[0].text,/9の鉄壁/)
  const seq=play(board(['suit','strict','step','color'],[[0,1],[4,6],[8,9]]),[0])
  assert.match(play(seq,[4]).log.at(-1).text,/激縛り/)
})
test('ラッキーセブンは残り札があっても7渡しを省略する',()=>{
  const hands=[[16,17,18,1],[4,6],[11,14]]
  const a=play(board(['give','lucky'],hands),[16,17,18])
  assert.equal(ask(a),undefined)
  assert.match(a.log[0].text,/7渡し（即上がりで省略）/)
  const b=play(board(['give'],hands),[16,17,18])
  assert.equal(ask(b),'give')
  assert.doesNotMatch(b.log[0].text,/省略/)
})

test('大革命の即上がりは有効な革命に限る。辞退・封印では順位を付けない',()=>{
  const cards=set(15,4)
  for(const [decline,frozen] of [[false,false],[true,false],[false,true]]){
    const r=start(['great','chooseRev'],cards,1,{frozen})
    const x=pick(r,cards)
    const effect=preview(r,x,decline)
    const a=play(r,cards,decline?{decline:true}:{})
    const yes=!decline&&!frozen
    assert.equal(effect.instant,yes?'great':undefined)
    assert.deepEqual(a.winners,yes?[0]:[])
    assert.equal(a.rev,yes)
    assert.equal(a.hands[0].length,1)
    assert.equal(a.log.some(x=>x.text.includes('大革命')),yes)
  }
})

test('飛び連番・サザンクロス・融合は選択ONなら革命せずに出せる',()=>{
  for(const [id,cards] of [['skipRun',[0,8,16,24]],['cross',[0,1,12,24]],['fusion',[2,3]]]){
    for(const choose of [true,false]){
      const rules=[id,'fRev',...choose?['chooseRev']:[]]
      const r=id==='fusion'?play(board(rules,[[0,1,12],cards,[4,6],[7,11]]),[0,1]):start(rules,cards,0)
      const actor=r.turn,x=pick(r,cards)
      assert.equal(preview(r,x).optional,choose,id)
      const yes=play(r,cards)
      assert.equal(yes.rev,true)
      assert.deepEqual(yes.losers,[actor])
      if(!choose){
        assert.throws(()=>play(r,cards,{decline:true}))
        continue
      }
      const fx=preview(r,x,true),no=play(r,cards,{decline:true})
      assert.equal(fx.rev,undefined)
      assert.equal(fx.foul,undefined)
      assert.equal(no.rev,false)
      assert.deepEqual(no.winners,[actor])
      assert.equal(!!no.pile,id==='skipRun')
      assert.equal(!!fx.cut,id!=='skipRun')
      assert.match(no.log.find(x=>x.seat===actor&&x.cards).text,/革命なし/)
    }
  }
})

test('暴君は直前の場札を含む回収可能な枚数が他席数に足りるときだけ予告し配る',async()=>{
  const {view}=await import('../lib/daifugo/view.ts')
  for(const discard of [[],[15],[15,20]])for(const previous of ['none','new','used']){
    const hands=[[48,41],[2,5],[8,13]]
    const r=board(['tyrant'],hands)
    r.discard=discard
    if(previous!=='none'){
      r.pile=pick(board([],[[11],[22],[33]]),[11])
      r.owner=2
      if(previous==='used')r.used=[11]
    }
    const allowed=discard.length+Number(previous==='new')>=2
    const x=pick(r,[48])
    for(const state of [r,view(r,0)])assert.equal(preview(state,x).effects.includes('tyrant'),allowed)
    const a=play(r,[48])
    assert.equal(a.log[0].text.includes('暴君'),allowed)
    assert.deepEqual(a.hands.map(h=>h.length),allowed?[1,3,3]:[1,2,2])
    assert.equal('discard' in view(r,0),false)
    assert.equal('used' in view(r,0),false)
  }
})

test('階段の8切りと数字効果はエンペラー・飛び連番には発動しない',()=>{
  for(const [shape,cards] of [['emperor',[12,17,22,27]],['skipRun',[4,12,20,28]]]){
    const rules=['stairs',shape,'cut','run8','runFx','f8','give','trash','nine']
    const r=start(rules,cards,0)
    const x=pick(r,cards)
    assert.equal(x.shape,shape)
    const fx=preview(r,x)
    assert.equal(fx.cut,undefined)
    assert.equal(fx.foul,undefined)
    assert.ok(!fx.reverse&&!fx.releases.length)
    const a=play(r,cards)
    assert.deepEqual(a.winners,[0])
    assert.ok(a.pile)
    assert.equal(a.direction,1)
  }
})

test('ロックピックの後も鉄壁の間はJを出しても11バックしない',()=>{
  const a=play(play(board(['wall','unlock','jack'],[[24,0],[13,5],[32,40]]),[24]),[13])
  assert.ok(!preview(a,pick(a,[32])).effects.includes('jack'))
  assert.equal(play(a,[32]).back,false)
})

test('公開捨て札を使えないときは回収の予告と記録をせず、再利用や銀河鉄道の不足も区別',async()=>{
  const {view}=await import('../lib/daifugo/view.ts')
  const {ruleName}=await import('../lib/daifugo/rules.ts')
  const check=(r,cards,id,allowed)=>{
    const x=pick(r,cards),v=view(r,0)
    assert.equal('discard' in v||'used' in v,false)
    assert.equal('pickups' in view(r,1),false)
    for(const state of [r,v])assert.equal(preview(state,x).effects.includes(id),allowed,id)
    const a=play(r,cards)
    assert.equal(a.log[0].text.includes(ruleName(id)),allowed,id)
    assert.equal(ask(a),allowed?id:undefined,id)
  }
  for(const [id,cards] of [['raise',[4]],['satan',[12,13,14]],['pickup',[24]],['black7',[16]],['zombie',[0,1,2]],['galaxy',[24,25,26]]]){
    for(const discard of [[],[45],[45,46]])for(const used of [[],[45]]){
      const valid=discard.filter(c=>!used.includes(c)).length>=(id==='galaxy'?2:1)
      check(start([id],cards,2,{discard,used}),cards,id,valid)
    }
  }
  check(start(['galaxy'],[24,25,26],1,{discard:[45,46]}),[24,25,26],'galaxy',false)
  for(const [id,c] of [['raise',4],['tax',44]])for(const used of [[],[3]]){
    const pile=pick(board([],[[3],[8],[9]]),[3])
    const flags={pile,owner:3,discard:id==='tax'?[45]:[],used}
    check({...board([id],[[c,1,2],[5],[8],[19]]),...flags},[c],id,!used.length)
  }
  const h=[24,28,32,36,40,44,48]
  const rules=['stairs','runFx','tyrant','pickup']
  check(start(rules,h,2,{discard:[25,29,33]}),h,'pickup',false)
  check(start(rules,h,2,{discard:[25,29,33,37]}),h,'pickup',true)
})
