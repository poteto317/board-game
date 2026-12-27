import assert from 'node:assert/strict'
import test from 'node:test'
import {actors,waits} from '../lib/mahjong/actions.ts'
import {decide} from '../lib/mahjong/cpu.ts'
import {handGuide} from '../lib/mahjong/handGuide.ts'
import {deal,firstStart,firstTurn} from '../lib/mahjong/model.ts'
import {apply} from '../lib/mahjong/round.ts'
import {score} from '../lib/mahjong/score.ts'
import {kinds,normal,tiles} from '../lib/mahjong/tiles.ts'
import {view} from '../lib/mahjong/view.ts'
import {findYaku} from '../lib/mahjong/yaku.ts'

function table(text='m123p456s789z3355',draw='z7',melds=[]){
  const r=deal(firstStart())
  r.hands[0]={...r.hands[0],tiles:tiles(text),draw,melds,river:[{tile:'s1'}]}
  r.wall[130]='z4'
  return r
}
const guide=r=>handGuide(view(r,0))
function route(r,name){
  const g=guide(r)
  const a=g.routes.find(p=>p.article.name===name)
  assert.ok(a,name+' missing in '+g.routes.map(a=>a.label))
  return a
}

test('初巡は自席の河と全員の副露から判定し、手牌ガイドと対局で一致する',()=>{
  const r=table()
  const check=expected=>{
    assert.equal(firstTurn(r,1),expected)
    assert.equal(firstTurn(view(r,1),1),expected)
  }
  check(true)
  r.hands[1].river=[{tile:'s3'}]
  check(false)
  r.hands[1].river=[]
  r.hands[0].melds=['s5550']
  check(false)
})

test('白2枚を残し、右の中を捨て、白を足して役牌。西はこの役の待ちに含めない',()=>{
  const r=table(),a=route(r,'役牌')
  assert.equal(a.cut.index,13)
  assert.equal(a.cut.option.key,'discard:z7_')
  assert.deepEqual(a.missing,['z5'])
  assert.equal(a.final,'z5')
  assert.deepEqual(a.other,[])
  assert.match(a.reason,/白/)
  assert.match(a.why,/中.+(1枚|1つ)/)
  assert.ok(a.ron&&a.tsumo&&!a.declare)
  assert.equal(guide(r).routes[0].article.name,'役牌')
  assert.equal(route(r,'立直').declare.key,'riichi:z7_')
  r.points[0]=900
  assert.ok(guide(r).routes.every(a=>!a.declare))
})

test('白と發を別の候補に保ち、各3枚組を完成させる牌を取り違えない',()=>{
  const pair=guide(table('m123p456s789z5566')).routes.filter(a=>a.article.name==='役牌')
  assert.deepEqual(pair.map(a=>a.honor).sort(),['z5','z6'])
  for(const a of pair){
    assert.equal(a.final,a.honor)
    assert.deepEqual(a.other,[])
  }
})

test('赤五だけ残っている場合、通常五の絵にしない。枯れた待ちでリーチを勧めない',()=>{
  const r=table('m46p123456s789z33')
  r.hands[1].river=tiles('m555').map(tile=>({tile}))
  const a=route(r,'立直')
  assert.equal(a.final,'m0')
  assert.deepEqual(a.missing,['m0'])
  r.wall[130]='m0'
  for(const a of guide(r).routes){
    assert.ok(!a.missing.some(t=>normal(t)==='m5'))
    assert.ok(!a.declare)
  }
})

test('同じ数字でも赤五を残して通常の五を切る理由と位置が合う',()=>{
  const r=table('m405p234s567z3355','m6')
  const a=route(r,'役牌')
  assert.equal(a.cut.option.tile,'m5')
  assert.match(a.why,/赤五萬/)
  assert.equal(a.cut.index,2)
})

test('平和の別の待ちと、片方を捨てたフリテンを役ごとに区別する',()=>{
  const r=table('m12345p45677s789','z6')
  const a=route(r,'平和')
  assert.deepEqual([a.final,...a.other].sort(),['m3','m6'])
  assert.ok(a.ron&&a.tsumo)
  r.hands[0].river=[{tile:'m6'}]
  const b=route(r,'平和')
  assert.ok(!b.ron&&b.blocked&&b.tsumo)
  r.hands[1].river=tiles('m666').map(tile=>({tile}))
  const c=route(r,'平和')
  assert.equal(c.final,'m3')
  assert.deepEqual(c.other,[])
  assert.ok(c.blocked&&!c.ron)
})

test('自風は席、場風は局で決まる。鳴いた場風でリーチや門前役を勧めない',()=>{
  const r=table('m123p456s89z33','z7',['z222-'])
  r.number=4
  const a=route(r,'場風')
  assert.deepEqual(a.missing,['s7'])
  assert.match(a.reason,/南/)
  assert.ok(guide(r).routes.every(a=>a.article.open&&!a.declare))
  r.number=0
  r.dealer=3
  assert.equal(route(r,'自風').final,'s7')
  r.dealer=0
  assert.ok(guide(r).routes.every(a=>a.missing.length>1))
})

test('リーチ中はツモ切りだけ。ほかの人の手番には切る牌を出さない',()=>{
  const r=table('m12345p45677s789','m1')
  r.hands[0].riichi=1
  assert.ok(guide(r).routes.length)
  for(const a of guide(r).routes){
    assert.equal(a.cut.index,13)
    assert.equal(a.cut.option.key,'discard:m1_')
    assert.equal(a.missing.length,1)
    assert.ok(!a.declare)
  }
  r.turn=2
  delete r.hands[0].draw
  assert.equal(route(r,'平和').cut,undefined)
  assert.ok(guide(r).routes.every(a=>!a.cut&&!a.declare))
})

test('リーチ宣言後の鳴き返答待ちに、待ちが枯れていても組み替えを案内しない',()=>{
  const r=table('m46p123456s789z33')
  r.hands[1].tiles=tiles('m123p45677s789z77')
  r.hands[1].river=tiles('m555').map(tile=>({tile}))
  r.wall[130]='m0'
  const next=apply(r,0,'riichi:z7_')
  assert.ok(next.pending)
  const g=guide(next)
  assert.deepEqual(g.routes,[])
  assert.ok(!g.fallback.cut)
  assert.match(g.fallback.reason,/リーチ.*返答/)
})

test('終盤の形の補足でも通常五を使い切ったら赤五だけ。ツモが回らないことを明記',()=>{
  const r=table('m46p123456s789z33')
  r.hands[1].river=tiles('m555').map(tile=>({tile}))
  r.cursor=121
  const g=guide(r)
  assert.deepEqual(g.fallback.improve,['m0'])
  assert.match(g.fallback.reason,/次のツモ/)
})

test('ロンを見送った直後からほかの人のポン確定まで、どの待ちにもロンを案内しない',()=>{
  for(const riichi of [0,1]){
    const r=table('m12345p45677s789')
    delete r.hands[0].draw
    r.turn=3
    r.hands[0].riichi=riichi
    r.hands[1].tiles=tiles('m669p258s147z3456')
    r.hands[2].tiles=tiles('m149p369s246z2457')
    r.hands[3].tiles=tiles('m137p148s259z1356')
    r.hands[3].draw='m6'
    const unrelated=structuredClone(r)
    unrelated.hands[3].draw='p9'
    unrelated.hands[1].tiles=tiles('m66p25899s147z345')
    const waiting=apply(unrelated,3,'discard:p9_')
    assert.equal(view(waiting,0).responding,true)
    assert.ok(route(waiting,'平和').ron)
    const offered=apply(r,3,'discard:m6_')
    assert.equal(guide(offered).win.option.type,'ron')
    const passed=apply(offered,0,'pass')
    assert.equal(view(passed,0).responding,true)
    assert.equal(passed.hands[0].blocked,false)
    const after=apply(passed,1,'pon:m666=')
    assert.equal(after.hands[0].blocked,true)
    for(const step of [passed,after]){
      assert.deepEqual(view(step,0).waiting,['m3','m6'])
      assert.ok(route(step,'平和').tsumo)
      if(riichi)assert.equal(route(step,'立直').ron,false)
      assert.ok(guide(step).routes.every(a=>a.blocked&&!a.ron))
    }
  }
})

test('見送り後のチーでは打牌で一時フリテンが消える。自分の河に待ちがある場合は残る',()=>{
  const r=table('m12345p456z55666')
  delete r.hands[0].draw
  r.hands[0].blocked=true
  r.turn=3
  r.pending={tile:'m3',answers:[null,'','','']}
  r.hands[3].river=[{tile:'m3'}]
  // If only one wait is blocked the guide can choose the other discard.
  for(const [prior,wait,permanent] of [['','m4',false],['m4','m2',false],['m42','m4',true]]){
    r.hands[0].river=tiles(prior+'s1').map(tile=>({tile}))
    const afterChi=apply(r,0,'chi:m23-4')
    const a=route(afterChi,'役牌')
    const live=view(apply(afterChi,0,a.cut.option.key),0)
    assert.deepEqual(live.waiting,[wait])
    assert.equal(live.blocked,permanent)
    assert.equal(a.blocked,live.blocked)
    assert.equal(a.ron,!permanent)
  }
})

test('見送っても宣言できない終盤や持ち点不足でリーチを狙えると言わない',()=>{
  const r=table('m147p147s147z1255')
  delete r.hands[0].draw
  r.turn=1
  r.pending={tile:'z5',answers:[null,'','','']}
  r.hands[1].river=[{tile:'z5'}]
  for(const [points,cursor] of [[700,54],[25000,121]]){
    r.points[0]=points
    r.cursor=cursor
    assert.doesNotMatch(guide(r).calls.find(c=>c.option.type==='pass').reason,/リーチ/)
  }
})

test('上がりの案内が打牌より優先。返答中のロンも最初に示す',()=>{
  const r=table('m123p456s789z3355','z5')
  assert.equal(guide(r).win.option.type,'tsumo')
  assert.ok(guide(r).win.yaku.some(y=>y.article.name==='役牌'))
  assert.deepEqual(guide(r).routes,[])
  delete r.hands[0].draw
  r.turn=1
  r.pending={tile:'z5',answers:[null,'','','']}
  r.hands[1].river=[{tile:'z5'}]
  assert.equal(guide(r).win.option.type,'ron')
  assert.deepEqual(guide(r).routes,[])
})

test('上がれる手の白と發を同じ記事にまとめてしまわない',()=>{
  const g=guide(table('m123p456z3355566','z6'))
  const honors=g.win.yaku.filter(y=>y.article?.name==='役牌')
  assert.deepEqual(honors.map(y=>y.honor).sort(),['z5','z6'])
  assert.deepEqual(honors.map(y=>y.label).sort(),['役牌・白','役牌・發'].sort())
})

test('ポンの返答中は使う2枚と役への影響、見送りだけ。確定後の食い替えを避ける',()=>{
  const r=table('m147p147s147z1255')
  delete r.hands[0].draw
  r.turn=1
  r.pending={tile:'z5',answers:[null,'','','']}
  r.hands[1].river=[{tile:'z5'}]
  const g=guide(r)
  assert.deepEqual(g.routes,[])
  assert.ok(!g.fallback)
  assert.deepEqual(g.calls.map(c=>c.option.type),['pon','pass'])
  assert.deepEqual(g.calls[0].use,['z5','z5'])
  assert.ok(g.calls[0].recommended)
  assert.match(g.calls[0].reason,/白/)
  const next=apply(r,0,g.calls[0].option.key)
  assert.ok(route(next,'役牌').cut)
  const chi=table('m145678p123s3456')
  delete chi.hands[0].draw
  chi.pending={tile:'m3',answers:[null,'','','']}
  chi.turn=3
  chi.hands[3].river=[{tile:'m3'}]
  const c=guide(chi).calls.find(c=>c.option.type==='chi')
  assert.deepEqual(c.use,['m4','m5'])
  const after=apply(chi,0,c.option.key)
  const v=view(after,0),a=handGuide(v)
  assert.ok(a.routes.length||a.fallback?.cut)
  for(const cut of a.routes.length?a.routes.map(a=>a.cut):[a.fallback.cut]){
    assert.ok(v.options.includes(cut.option))
    assert.notEqual(cut.option.tile,'m6')
  }
})

test('九蓮宝燈の説明は13枚を列挙せず特殊な形として伝える',()=>{
  const a=route(table('m1112345678999','z4'),'純正九蓮宝燈')
  assert.equal(a.other.length,8)
  assert.doesNotMatch(a.reason,/3枚組/)
  assert.match(a.reason,/13枚/)
})

test('一二三の連番にも見える手牌を、ポン・チー・暗槓を含む役の組で見せる',()=>{
  const cases=[
    ['z555-',['対々和','三暗刻']],
    ['s1-23',['三暗刻']],
    ['z5555',['四暗刻単騎']]
  ]
  for(const [meld,roles] of cases){
    const r=table('m111222333z1','z7',[meld])
    for(const role of roles){
      const a=route(r,role)
      const groups=a.groups.map(g=>g.map(p=>p.tile))
      assert.equal(groups.length,4)
      assert.deepEqual(groups.filter(g=>g.length===3),['m111','m222','m333'].map(tiles),role)
      assert.ok(groups.flat().every(t=>!tiles(meld).includes(t)))
    }
  }
})

test('対子・端牌・連番・染め手を生かして別々の役を選べる',()=>{
  const cases=[
    ['m1122p4466s99z336','z7','七対子'],
    ['m119p19s19z123456','p4','国士無双'],
    ['m234p234s24z11556','s8','三色同順'],
    ['m12345679p345z77','s8','一気通貫'],
    ['m23467p34456s668','z3','断幺九'],
    ['m12345678z11336','s7','混一色'],
    ['m333p888s4466','z5','対々和',['z555-']]
  ]
  for(const [hand,draw,yaku,fixed] of cases){
    const r=table(hand,draw,fixed)
    assert.ok(route(r,yaku).cut)
  }
})

test('東が場風と自風の両方でも同じ組で候補を2枠使わない',()=>{
  const r=table('m234p234s24z11556','s8')
  const choices=guide(r).routes
  const winds=choices.filter(a=>['場風','自風'].includes(a.article.name))
  assert.equal(winds.length,1)
  assert.match(winds[0].reason,/場風と自風/)
  assert.ok(choices.some(a=>a.article.name==='三色同順'))
})

test('できている組からかけ離れた手順で枠を埋めない',()=>{
  const r=table('m147p147s147z1234')
  const a=guide(r).routes
  assert.ok(a.length&&a[0].missing.length<=7)
  assert.ok(a.every(b=>b.missing.length<=a[0].missing.length+2))
})

test('4人目のリーチは流局。普通の打牌から続けられる案を出す',()=>{
  const r=table()
  for(const h of r.hands.slice(1)){
    h.tiles=tiles('m123p456s789z1122')
    h.riichi=1
    h.river=[{tile:'z7',riichi:true}]
  }
  assert.equal(apply(r,0,'riichi:z7_').result?.reason,'四家立直')
  const a=guide(r)
  assert.ok(a.routes.length)
  assert.ok(!a.routes.some(b=>b.declare))
})

test('四風連打になる南切りを完成例の前提にしない',()=>{
  const r=table('m123p456s789z3355','z2')
  r.dealer=1
  r.hands[0].river=[]
  for(const h of r.hands.slice(1)){
    h.tiles=tiles('m123p456s789z1144')
    h.river=[{tile:'z2'}]
  }
  assert.equal(apply(r,0,'discard:z2_').result?.reason,'四風連打')
  const g=guide(r)
  assert.ok(g.routes.length||g.fallback)
  assert.ok(!g.routes.some(b=>b.cut.option.tile==='z2'))
  assert.notEqual(g.fallback?.cut?.option.tile,'z2')
})

test('4回目のカンが複数人にまたがると次の打牌で四槓散了',()=>{
  const r=table('m123p456z3355','z7',['s6666'])
  r.kans=4
  for(const [i,h] of r.hands.slice(1).entries()){
    h.melds=[['m7777','p1111','s2222'][i]]
    h.tiles=tiles('m456p234s789z1')
  }
  assert.equal(apply(r,0,'discard:z7_').result?.reason,'四槓散了')
  const g=guide(r)
  assert.deepEqual(g.routes,[])
  assert.match(g.fallback.reason,/四槓散了/)
  assert.deepEqual(g.fallback.improve,[])
})

test('終盤に長い例を作らず、守るための現物も分ける',()=>{
  const r=table('m147p147s147z1234')
  r.hands[1].river=[{tile:'p4',riichi:true}]
  r.hands[1].riichi=1
  r.cursor=121
  const g=guide(r)
  assert.equal(g.guard.cut.option.tile,'p4')
  assert.ok(g.fallback.cut)
  assert.deepEqual(g.routes,[])
  r.cursor=122
  assert.deepEqual(guide(r).routes,[])
})

test('山の順番、裏ドラ、他家の手牌以外は同じ。提案も同じで表示用データを変更しない',()=>{
  const r=table('m12468p230s566z55','z1')
  const v=view(r,0),before=structuredClone(v),a=handGuide(v)
  assert.ok(a.routes.length)
  assert.deepEqual(before,v)
  for(const h of r.hands.slice(1))h.tiles=tiles('m123456p23456s12')
  r.wall[131]='z5'
  r.wall.splice(53,65,...r.wall.slice(53,118).reverse())
  assert.deepEqual(a,guide(r))
})

// Rebuild each example without using the guide's grouping or evaluator.
function verify(r,s){
  const v=view(r,s),g=handGuide(v),h=v.own,rack=h.draw?[...h.tiles,h.draw]:h.tiles
  const seen=[...rack,...v.indicators]
  for(const other of v.hands)seen.push(...other.melds.flatMap(tiles),...other.river.filter(d=>!d.called).map(d=>d.tile))
  assert.ok(g.routes.length<=3)
  assert.equal(new Set(g.routes.map(a=>a.article.name+(a.honor??''))).size,g.routes.length)
  for(const a of g.routes){
    if(v.options.length){
      assert.ok(v.options.includes(a.cut.option))
      assert.equal(rack[a.cut.index],a.cut.option.tile)
      assert.equal(a.cut.index===h.tiles.length,a.cut.option.drawn)
      assert.ok(a.spare.includes(a.cut.index))
    }else assert.equal(a.cut,undefined)
    if(a.declare)assert.ok(v.options.includes(a.declare))
    const pieces=a.groups.flat()
    assert.equal(pieces.length,14-3*h.melds.length)
    for(const p of pieces)if(p.index!==undefined)assert.equal(rack[p.index],p.tile)
    assert.deepEqual([...pieces.filter(p=>p.index!==undefined).map(p=>p.index),...a.spare].sort((a,b)=>a-b),rack.map((_,i)=>i))
    assert.deepEqual(pieces.filter(p=>p.index===undefined).map(p=>p.tile).sort(),a.missing.slice().sort())
    const all=[...seen,...a.missing]
    for(const t of kinds)assert.ok(all.filter(p=>normal(p)===t).length<=4)
    for(const suit of 'mps'){
      assert.ok(all.filter(p=>p===suit+'0').length<=1)
      assert.ok(all.filter(p=>p===suit+'5').length<=3)
    }
    const finished=structuredClone(r)
    delete finished.pending
    finished.cursor=66
    finished.rinshan=false
    const own=finished.hands[s]
    own.tiles=pieces.map(p=>p.tile)
    assert.ok(a.missing.includes(a.final))
    own.tiles.splice(own.tiles.indexOf(a.final),1)
    delete own.draw
    own.river.push(...a.spare.map(i=>({tile:rack[i]})))
    own.ippatsu=false
    if(a.declare)own.riichi=a.article.name==='ダブル立直'?2:1
    assert.ok(waits(own).includes(normal(a.final)))
    assert.ok(a.tsumo||a.ron)
    if(a.ron){
      finished.turn=(s+1)%4
      assert.ok(!own.river.some(d=>waits(own).includes(normal(d.tile))))
      assert.ok(score(finished,s,a.final)?.yaku.some(y=>findYaku(y.name)?.name===a.article.name))
    }
    if(a.tsumo){
      own.draw=a.final
      assert.ok(score(finished,s)?.yaku.some(y=>findYaku(y.name)?.name===a.article.name))
    }
  }
  return g.routes.length
}

test('実戦4席で初手、位置、枚数、見本の役を独立に検証する',()=>{
  let count=0
  for(let i=0;i<3;i++){
    let r=deal(firstStart())
    for(let k=0;!r.result&&k<100;k++){
      const s=actors(r)[0]
      count+=verify(r,s)
      if(k%12===0)verify(r,(s+2)%4)
      r=apply(r,s,decide(view(r,s),'easy').option.key)
    }
  }
  assert.ok(count>30)
})
