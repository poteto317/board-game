import test from 'node:test'
import assert from 'node:assert/strict'
import {cardOf,deckSize,handPoints} from '../lib/uno/cards.ts'
import {
  InvalidMove,validCount,validMove,deal,canPlayCard,playableCards,needsUnoCall,
  view,step,resignMatch,placeOf,scoreOf,standingLabel
} from '../lib/uno/game.ts'

function pick(color,kind,skip=0){
  let seen=0
  for(let id=0;id<deckSize;id++){
    const c=cardOf(id)
    if(c.color===color&&c.kind===kind){
      if(seen===skip)return id
      seen++
    }
  }
  throw Error('missing '+color+':'+kind+'#'+skip)
}
function cardsOf(m){
  const list=[...m.hands.flat(),...m.deck,...m.discard,m.topCard]
  if(m.pendingDraw!==null)list.push(m.pendingDraw)
  return list
}
function checkConservation(m,expectedCount=deckSize){
  const seen=new Set()
  for(const id of cardsOf(m)){
    assert.ok(Number.isInteger(id)&&id>=0&&id<deckSize,'invalid id '+id)
    assert.ok(!seen.has(id),'duplicate id '+id)
    seen.add(id)
  }
  assert.equal(seen.size,expectedCount,'expected '+expectedCount+' cards, got '+seen.size)
}
function rest(used){
  const s=new Set(used)
  const out=[]
  for(let id=0;id<deckSize;id++)if(!s.has(id))out.push(id)
  return out
}
function setup(opts){
  const hands=opts.hands
  const discard=opts.discard??[]
  const topCard=opts.topCard
  const used=[...hands.flat(),...discard,topCard,...(opts.deck??[])]
  const deck=opts.deck??rest(used)
  return deal(hands.length,opts.starter??0,()=>0,{
    hands,deck,discard,topCard,activeColor:opts.activeColor??cardOf(topCard).color??'red',
    turn:opts.turn??0,direction:opts.direction??1
  })
}
function rng(seed=1){
  let s=seed>>>0
  return ()=>{s=(s*1664525+1013904223)>>>0;return s/0x100000000}
}

test('初期配札は各7枚で最初の場札が必ず数字カードになる',()=>{
  for(let seed=1;seed<=12;seed++){
    for(const count of [2,3,4]){
      const m=deal(count,seed%count,rng(seed))
      checkConservation(m)
      for(const h of m.hands)assert.equal(h.length,7)
      assert.match(cardOf(m.topCard).kind,/^[0-9]$/)
      assert.equal(m.activeColor,cardOf(m.topCard).color)
      assert.equal(m.turn,seed%count)
    }
  }
  assert.equal(validCount(2),true)
  assert.equal(validCount(4),true)
  assert.equal(validCount(1),false)
  assert.equal(validCount(5),false)
  assert.equal(validMove({key:'draw'}),true)
  assert.equal(validMove({key:'play',card:0,color:'red'}),true)
  assert.equal(validMove({key:'play',card:108}),false)
  assert.equal(validMove({key:'play',card:0,color:'pink'}),false)
})

test('出せる札の判定（色一致・値一致・wild・wild4の現在色なし条件）',()=>{
  const r5=pick('red','5'),b5=pick('blue','5'),g2=pick('green','2')
  const w=pick(null,'wild'),w4=pick(null,'wild4')
  const r1=pick('red','1')
  assert.equal(canPlayCard([r5,w4],b5,'blue',r5),true)
  assert.equal(canPlayCard([r5,w4],b5,'blue',w4),true)
  // 手札に現在色(red)と別色(blue)が混在し、値一致と同時に成り立つ状況でも wild4 は出せない
  assert.equal(canPlayCard([r5,r1,w4],b5,'red',w4),false)
  assert.equal(canPlayCard([r5,w,w4],g2,'green',w),true)
  assert.equal(canPlayCard([r5,w,w4],g2,'green',w4),true)
  assert.equal(canPlayCard([r5,g2],r1,'red',g2),false)
})

test('skip・reverse（2人スキップ vs 3〜4人反転）・3人から2人投了後のreverse',()=>{
  // 2人戦 reverse はスキップと同じで自分の番が続く
  const rRev=pick('red','reverse'),r1=pick('red','1'),r2=pick('red','2'),b1=pick('blue','1'),b2=pick('blue','2')
  let m=setup({hands:[[rRev,r1,r2],[b1,b2]],topCard:pick('red','3')})
  m=step(m,0,{key:'play',card:rRev})
  assert.equal(m.turn,0)
  checkConservation(m)
  // 3人戦 reverse は進行方向反転
  let m3=setup({hands:[[rRev,r1,r2],[b1,b2],[pick('green','1'),pick('green','2')]],topCard:pick('red','3')})
  m3=step(m3,0,{key:'play',card:rRev})
  assert.equal(m3.direction,-1)
  assert.equal(m3.turn,2)
  // 3人戦から1人投了してアクティブ2人になったら reverse はスキップ扱い
  let m3r=setup({hands:[[rRev,r1,r2],[b1,b2],[pick('green','1'),pick('green','2')]],topCard:pick('red','3')})
  m3r=resignMatch(m3r,1,[0,1,2])
  m3r=step(m3r,0,{key:'play',card:rRev})
  assert.equal(m3r.turn,0)
  checkConservation(m3r)
  // skip も次席を飛ばす
  const gSkip=pick('green','skip')
  let ms=setup({hands:[[gSkip,pick('green','3'),pick('green','4')],[b1],[r1]],topCard:pick('green','5')})
  ms=step(ms,0,{key:'play',card:gSkip})
  assert.equal(ms.turn,2)
})

test('draw2・wild4は重ね出し不可でペナルティ後に手番を飛ばす。色札へのcolor指定は拒否',()=>{
  const rD2=pick('red','draw2',0),rD2b=pick('red','draw2',1),r3=pick('red','3'),w4=pick(null,'wild4'),g1=pick('green','1')
  let m=setup({hands:[[rD2,r3],[rD2b,g1],[pick('blue','1')]],topCard:pick('red','4')})
  assert.throws(()=>step(m,0,{key:'play',card:rD2,color:'red'}),InvalidMove)
  m=step(m,0,{key:'play',card:rD2})
  // 席1は2枚引かされて飛ばされ、席2の番
  assert.equal(m.hands[1].length,4)
  assert.equal(m.turn,2)
  checkConservation(m)
  // wild4 は現在色なし時のみ可、color必須、次の人が4枚引いてスキップ
  // 山札が2枚しか無く、捨て札へ送られた直前の topCard(赤9) と合わせて最大3枚だけ引く
  let mw=setup({hands:[[w4,g1],[pick('blue','2'),pick('blue','3')]],topCard:pick('red','9'),deck:[pick('yellow','1'),pick('yellow','2')]})
  assert.throws(()=>step(mw,0,{key:'play',card:w4}),InvalidMove)
  mw=step(mw,0,{key:'play',card:w4,color:'green'})
  assert.equal(mw.activeColor,'green')
  assert.equal(mw.hands[1].length,5)
  assert.equal(mw.turn,0)
  checkConservation(mw,7)
})

test('draw後のpendingDraw（出せる時は他札禁止・pass・出せない時は即次席）',()=>{
  const r5=pick('red','5'),r6=pick('red','6'),b2=pick('blue','2'),r7=pick('red','7')
  // 引いた札(r6)が出せる場合
  let m=setup({hands:[[r5,b2],[pick('yellow','1'),pick('yellow','2')]],topCard:pick('red','4'),deck:[r6,r7]})
  m=step(m,0,{key:'draw'})
  assert.equal(m.pendingDraw,r6)
  assert.equal(m.turn,0)
  // 秘匿: 相手視点の pendingDraw と公開ログに引いた札の ID/色は出ない
  assert.equal(view(m,1).pendingDraw,null)
  assert.equal(m.log.at(-1).card,undefined)
  assert.equal(m.log.at(-1).color,undefined)
  // 他の手札 r5 は出せない
  assert.throws(()=>step(m,0,{key:'play',card:r5}),InvalidMove)
  assert.deepEqual(playableCards(view(m,0)),[r6])
  // pass で手札に残して次席へ、ログにカード情報なし
  const passed=step(m,0,{key:'pass'})
  assert.equal(passed.pendingDraw,null)
  assert.equal(passed.hands[0].length,3)
  assert.equal(passed.turn,1)
  assert.equal(passed.log.at(-1).card,undefined)
  checkConservation(passed,7)
  // 出せる引いた札をプレイすることも可能
  const played=step(m,0,{key:'play',card:r6})
  assert.equal(played.topCard,r6)
  assert.equal(played.pendingDraw,null)
  assert.equal(played.turn,1)
  checkConservation(played,7)
  // 引いた札が出せない場合は即次席へ
  const g9=pick('green','9')
  let m2=setup({hands:[[r5,b2],[pick('yellow','1')]],topCard:pick('red','4'),deck:[g9]})
  m2=step(m2,0,{key:'draw'})
  assert.equal(m2.pendingDraw,null)
  assert.equal(m2.turn,1)
  assert.equal(m2.hands[0].includes(g9),true)
  assert.equal(m2.log.at(-1).card,undefined)
  checkConservation(m2,5)
})

test('山札補充と全パス終了（consecutivePassesリセットとcatch非リセット・引き分け判定）',()=>{
  const r1=pick('red','1'),b2=pick('blue','2'),g3=pick('green','3'),y4=pick('yellow','4')
  // 山札が空で捨て札があれば topCard を残して混ぜ直して引く（黄・緑の非一致札なので即手札へ）
  let m=setup({hands:[[r1,b2],[g3,y4]],topCard:pick('red','5'),discard:[pick('yellow','9'),pick('green','8')],deck:[]})
  m=step(m,0,{key:'draw'})
  assert.equal(m.hands[0].length,3)
  assert.equal(m.consecutivePasses,0)
  checkConservation(m,7)
  // 山札も捨て札も空で全員連続パスすると残り枚数→点数で勝敗/引き分け
  let mp=setup({hands:[[r1,b2],[pick('red','2'),pick('blue','1')]],topCard:pick('yellow','9'),discard:[],deck:[]})
  mp=step(mp,0,{key:'draw'})
  assert.equal(mp.consecutivePasses,1)
  assert.equal(mp.order,null)
  mp=step(mp,1,{key:'draw'})
  assert.equal(mp.draw,true)
  assert.equal(mp.winner,null)
  assert.equal(placeOf(mp,0),1)
  assert.equal(placeOf(mp,1),1)
  assert.equal(scoreOf(mp,0),0)
  // 枚数差がある全パスは少ない方が単独勝利で、勝者は他席の残り点数を得る
  let mw=setup({hands:[[r1],[b2,g3]],topCard:pick('yellow','9'),discard:[],deck:[]})
  mw=step(mw,0,{key:'draw'})
  mw=step(mw,1,{key:'draw'})
  assert.equal(mw.draw,false)
  assert.equal(mw.winner,0)
  assert.equal(scoreOf(mw,0),handPoints([b2,g3]))
  assert.equal(scoreOf(mw,1),0)
  assert.equal(placeOf(mw,0),1)
  assert.equal(placeOf(mw,1),2)
  // catch は consecutivePasses をリセットしない（かつ draw で見逃すと unoExposed が消える）
  let mc2=setup({hands:[[r1,pick('red','3')],[g3,y4],[pick('yellow','1'),pick('blue','1')]],topCard:pick('red','5'),discard:[],deck:[]})
  mc2=step(mc2,0,{key:'play',card:r1})
  mc2=step(mc2,1,{key:'draw'})
  assert.equal(mc2.unoExposed,null)
  assert.equal(mc2.pendingDraw,pick('red','5'))
  let mc3=setup({hands:[[g3,y4],[r1,b2]],topCard:pick('red','5'),discard:[],deck:[]})
  mc3=step(mc3,0,{key:'draw'})
  assert.equal(mc3.consecutivePasses,1)
  mc3.unoExposed=1
  mc3.hands[1]=[r1]
  // 席0の番で catch しても consecutivePasses は 1 のまま
  mc3.turn=0
  mc3=step(mc3,0,{key:'catch'})
  assert.equal(mc3.consecutivePasses,1)
  assert.equal(mc3.unoExposed,null)
})

test('UNO宣言（2枚→1枚・1枚+pendingDraw・2人スキップ対象外）とcatch指摘',()=>{
  const r1=pick('red','1'),r2=pick('red','2'),rSkip=pick('red','skip'),g1=pick('green','1'),b1=pick('blue','1')
  // 2枚→1枚で宣言忘れ -> unoExposed=0 -> 席1のcatchで席0が+2枚、手番は席1のまま
  let m=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5')})
  m=step(m,0,{key:'play',card:r1})
  assert.equal(m.unoExposed,0)
  const beforePass=m.consecutivePasses
  m=step(m,1,{key:'catch'})
  assert.equal(m.unoExposed,null)
  assert.equal(m.hands[0].length,3)
  assert.equal(m.turn,1)
  assert.equal(m.consecutivePasses,beforePass)
  checkConservation(m)
  // 宣言すれば unoExposed は立たない
  let ms=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5')})
  ms=step(ms,0,{key:'play',card:r1,uno:true})
  assert.equal(ms.unoExposed,null)
  assert.throws(()=>step(ms,1,{key:'catch'}),InvalidMove)
  // 2人戦 skip/reverse で2枚→1枚は再び自分の番なので対象外（uno:true を送っても無視）
  assert.equal(needsUnoCall(2,[],0,2,null,rSkip),false)
  assert.equal(needsUnoCall(2,[],0,2,null,pick('red','reverse')),false)
  let mk=setup({hands:[[rSkip,r2],[b1,g1]],topCard:pick('red','5')})
  mk=step(mk,0,{key:'play',card:rSkip,uno:true})
  assert.equal(mk.unoExposed,null)
  assert.equal(mk.turn,0)
  // 手札1枚＋pendingDrawからpendingDrawを出して1枚のまま次席へ渡す場合もUNO宣言が必要
  assert.equal(needsUnoCall(2,[],0,1,r1,r1),true)
  let mp=setup({hands:[[b1],[g1,r2]],topCard:pick('red','5'),deck:[r1]})
  mp=step(mp,0,{key:'draw'})
  assert.equal(mp.pendingDraw,r1)
  mp=step(mp,0,{key:'play',card:r1})
  assert.equal(mp.unoExposed,0)
  assert.equal(mp.turn,1)
  checkConservation(mp,5)
  // 宣言忘れ中に次手番の席1が投了したら unoExposed は解除される
  let m3=setup({hands:[[r1,r2],[b1,g1],[pick('yellow','1'),pick('yellow','2')]],topCard:pick('red','5')})
  m3=step(m3,0,{key:'play',card:r1})
  assert.equal(m3.unoExposed,0)
  m3=resignMatch(m3,1,[0,1,2])
  assert.equal(m3.unoExposed,null)
  checkConservation(m3)
})

test('2人/3〜4人投了（winScore=0・resigned記録・pendingDraw返却・人間0人優先・全パス再判定）',()=>{
  const r1=pick('red','1'),r2=pick('red','2'),b1=pick('blue','1'),g1=pick('green','1')
  // 2人投了: winner=1, resigned=[0], winScore=0
  let m2=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5')})
  m2=resignMatch(m2,0,[0,1])
  assert.equal(m2.winner,1)
  assert.deepEqual(m2.resigned,[0])
  assert.deepEqual(m2.order,[1,0])
  assert.equal(m2.winScore,0)
  assert.equal(scoreOf(m2,1),0)
  assert.equal(placeOf(m2,0),null)
  checkConservation(m2)
  // 2人卓で相手(席0)が pendingDraw を保持している間に席1が投了してもカードが消えない
  let m2p=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5'),deck:[pick('red','6')]})
  m2p=step(m2p,0,{key:'draw'})
  assert.equal(m2p.pendingDraw,pick('red','6'))
  m2p=resignMatch(m2p,1,[0,1])
  assert.equal(m2p.pendingDraw,null)
  assert.ok(m2p.hands[0].includes(pick('red','6')))
  checkConservation(m2p,6)
  // 3人卓で手番中の席0が pendingDraw を抱えて投了 -> pendingDraw も山札底へ戻る
  let m3=setup({hands:[[r1],[b1,g1],[pick('yellow','1')]],topCard:pick('red','5'),deck:[r2]})
  m3=step(m3,0,{key:'draw'})
  assert.equal(m3.pendingDraw,r2)
  m3=resignMatch(m3,0,[0,1,2])
  assert.equal(m3.pendingDraw,null)
  assert.ok(m3.deck.includes(r2))
  assert.ok(m3.deck.includes(r1))
  assert.equal(m3.turn,1)
  checkConservation(m3,6)
  // 3人卓（人間0,1・CPU2）で人間2人投了時は「残アクティブ1人(CPU)」より「人間0人(abandoned)」を優先
  let mab=setup({hands:[[r1],[b1],[g1]],topCard:pick('red','5')})
  mab=resignMatch(mab,0,[0,1])
  assert.equal(mab.order,null)
  mab=resignMatch(mab,1,[1])
  assert.equal(mab.abandoned,true)
  assert.equal(mab.winner,null)
  assert.deepEqual(mab.order,[2,1,0])
  checkConservation(mab)
  // 進行中は standings=null かつ scores はすべて 0（非公開情報漏洩防止）
  let mp=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5')})
  assert.equal(view(mp,0).standings,null)
  assert.deepEqual(view(mp,0).scores,[0,0])
  // 投了で手札が山札へ戻った場合は consecutivePasses を 0 に戻して続行する
  let mpc=setup({hands:[[pick('blue','8')],[pick('green','8')],[pick('yellow','8')]],topCard:pick('red','5'),discard:[],deck:[]})
  mpc=step(mpc,0,{key:'draw'})
  mpc=step(mpc,1,{key:'draw'})
  assert.equal(mpc.consecutivePasses,2)
  assert.equal(mpc.order,null)
  mpc=resignMatch(mpc,2,[0,1,2])
  assert.equal(mpc.consecutivePasses,0)
  assert.equal(mpc.order,null)
  assert.ok(mpc.deck.length>0)
  checkConservation(mpc,4)
})

test('通常勝利で勝者は他席残り手札の合計点を獲得する',()=>{
  const r1=pick('red','1'),b9=pick('blue','9'),w4=pick(null,'wild4')
  let m=setup({hands:[[r1],[b9,w4]],topCard:pick('red','3')})
  m=step(m,0,{key:'play',card:r1,uno:true})
  assert.equal(m.winner,0)
  assert.equal(m.winScore,59)
  assert.equal(scoreOf(m,0),59)
  assert.equal(scoreOf(m,1),0)
  assert.equal(placeOf(m,0),1)
  assert.equal(placeOf(m,1),2)
  assert.equal(view(m,0).standings.length,2)
  assert.deepEqual(view(m,0).scores,[59,0])
  checkConservation(m)
})

test('standingLabelは投了・同点1位・通常順位をplaceOfと揃える',()=>{
  const r1=pick('red','1'),b1=pick('blue','1'),g3=pick('green','3'),y4=pick('yellow','4')
  let draw=setup({hands:[[r1],[b1],[g3,y4]],topCard:pick('yellow','9'),discard:[],deck:[]})
  draw=step(draw,0,{key:'draw'})
  draw=step(draw,1,{key:'draw'})
  draw=step(draw,2,{key:'draw'})
  const dv=view(draw,0)
  assert.deepEqual(dv.standings.map((row,i)=>standingLabel(dv,row,i)),['1位','1位','3位'])
  let quit=setup({hands:[[r1,b1],[g3,y4]],topCard:pick('red','5')})
  quit=resignMatch(quit,0,[0,1])
  const qv=view(quit,1)
  assert.deepEqual(qv.standings.map((row,i)=>standingLabel(qv,row,i)),['1位','投了'])
})

test('stepは山札再補充・draw2・wild4でも入力配列を破壊変更しない',()=>{
  const rD2=pick('red','draw2'),w4=pick(null,'wild4'),g1=pick('green','1'),b2=pick('blue','2'),y3=pick('yellow','3')
  const freeze=m=>{
    m.hands.forEach(h=>Object.freeze(h))
    Object.freeze(m.hands);Object.freeze(m.deck);Object.freeze(m.discard)
    Object.freeze(m.resigned);Object.freeze(m.log);return Object.freeze(m)
  }
  const m1=freeze(setup({hands:[[g1,y3],[b2]],topCard:pick('red','5'),deck:[],discard:[rD2,pick('green','2')]}))
  assert.equal(step(m1,0,{key:'draw'},()=>0).ply,1)
  const m2=freeze(setup({hands:[[rD2,g1],[b2]],topCard:pick('red','5'),deck:[y3],discard:[pick('green','2')]}))
  assert.equal(step(m2,0,{key:'play',card:rD2,uno:true},()=>0).hands[1].length,3)
  const m3=freeze(setup({hands:[[w4,g1],[b2]],topCard:pick('red','5'),deck:[],discard:[pick('green','2'),pick('blue','3'),y3,pick('yellow','4')]}))
  assert.equal(step(m3,0,{key:'play',card:w4,color:'green',uno:true},()=>0).hands[1].length,5)
})

test('4人逆回り・catch拒否・pendingDraw投了・同枚数点数差・最終draw2/wild4得点・validMove不正入力',()=>{
  const r1=pick('red','1'),r2=pick('red','2'),r9=pick('red','9'),b1=pick('blue','1'),b2=pick('blue','2'),g1=pick('green','1'),y1=pick('yellow','1')
  const rSkip=pick('red','skip'),rRev=pick('red','reverse'),rD2=pick('red','draw2'),w4=pick(null,'wild4')
  // 4人逆回り: 席0のreverseでdirection=-1になり0->3へ折り返す
  let m4=setup({hands:[[rRev,r1],[b1,b2],[g1,pick('green','2')],[y1,pick('yellow','2')]],topCard:pick('red','5'),deck:[pick('green','9'),r2,pick('blue','3'),pick('blue','4'),pick('green','3'),pick('green','4')]})
  m4=step(m4,0,{key:'play',card:rRev})
  assert.equal(m4.direction,-1)
  assert.equal(m4.turn,3)
  // 逆回りのまま投了席(席2)をスキップし draw2 を食らった次席を飛ばす
  m4=resignMatch(m4,2,[0,1,3])
  m4=step(m4,3,{key:'draw'}) // 引けず席1へ
  assert.equal(m4.turn,1)
  m4.hands[1]=[rD2,b1]
  m4.activeColor='red'
  m4=step(m4,1,{key:'play',card:rD2})
  // 逆回りで席1の次は席0（+2枚）、さらにその次は投了済みの席2を飛ばして席3
  assert.equal(m4.turn,3)
  assert.equal(m4.hands[0].length,3)
  // 逆回り skip と wild4（折り返し）
  let m4w=setup({hands:[[rSkip,r1],[b1,b2],[g1,pick('green','2')],[w4,y1]],topCard:pick('red','5'),direction:-1,turn:0,deck:[r2,pick('blue','3'),pick('green','3'),pick('yellow','3')]})
  m4w=step(m4w,0,{key:'play',card:rSkip})
  assert.equal(m4w.turn,2)
  m4w.turn=3
  m4w.activeColor='blue'
  m4w=step(m4w,3,{key:'play',card:w4,color:'green'})
  assert.equal(m4w.turn,1) // 3->2(+4枚)->1
  assert.equal(m4w.hands[2].length,6)
  // catch 拒否（pendingDraw中・自己指摘・投了済み対象）
  const mc=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5'),pendingDraw:r9,unoExposed:1})
  assert.throws(()=>step(mc,0,{key:'catch'}),InvalidMove)
  const mcSelf=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5'),unoExposed:0})
  assert.throws(()=>step(mcSelf,0,{key:'catch'}),InvalidMove)
  // 2人卓で手番側が pendingDraw を抱えて投了しても山札へ返る
  let m2t=setup({hands:[[r1,r2],[b1,g1]],topCard:pick('red','5'),deck:[r9]})
  m2t=step(m2t,0,{key:'draw'})
  m2t=resignMatch(m2t,0,[0,1])
  assert.equal(m2t.pendingDraw,null)
  assert.ok(m2t.deck.includes(r9))
  checkConservation(m2t,6)
  // 3人卓で非手番席(最後の人間)が投了して abandoned になるとき pendingDraw を手札へ戻す
  let m3a=setup({hands:[[r1],[b1],[g1]],topCard:pick('red','5'),deck:[r9]})
  m3a=step(m3a,0,{key:'draw'})
  m3a=resignMatch(m3a,1,[1])
  assert.equal(m3a.abandoned,true)
  assert.equal(m3a.pendingDraw,null)
  assert.ok(m3a.hands[0].includes(r9))
  checkConservation(m3a,5)
  // 全パス同枚数・点数差で単独勝利
  let mt=setup({hands:[[r1],[b2]],topCard:pick('yellow','9'),discard:[],deck:[]})
  mt=step(mt,0,{key:'draw'})
  mt=step(mt,1,{key:'draw'})
  assert.equal(mt.draw,false)
  assert.equal(mt.winner,0)
  assert.equal(mt.winScore,2)
  // 最終札が draw2 / wild4 なら罰則ドロー分も winScore に含める
  let mwd=setup({hands:[[rD2],[b1]],topCard:pick('red','5'),deck:[r9,b2]})
  mwd=step(mwd,0,{key:'play',card:rD2})
  assert.equal(mwd.winner,0)
  assert.equal(mwd.winScore,handPoints([b1,r9,b2]))
  let mw4=setup({hands:[[w4],[b1]],topCard:pick('red','5'),deck:[r9,b2,g1,y1]})
  mw4=step(mw4,0,{key:'play',card:w4,color:'green'})
  assert.equal(mw4.winner,0)
  assert.equal(mw4.winScore,handPoints([b1,r9,b2,g1,y1]))
  // validMove 不正入力
  for(const bad of [null,[],{key:'play',card:r1,extra:1},{key:'play',card:r1,uno:'true'},{key:'play',card:w4,color:null},{key:'draw',extra:1}]){
    assert.equal(validMove(bad),false)
  }
})
