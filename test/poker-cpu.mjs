import test from 'node:test'
import assert from 'node:assert/strict'
import {view} from '../lib/poker/view.ts'
import {estimate,exchangeCards} from '../lib/poker/strategy.ts'
import {best,handName} from '../lib/poker/hand.ts'
import {decide} from '../lib/poker/cpu.ts'
import {explain,suggest} from '../lib/poker/coach.ts'
import {lessons,examples} from '../lib/poker/lessons.ts'
import {deal,step,nextHand} from '../lib/poker/round.ts'
import {pack,shuffled} from '../lib/poker/cards.ts'
import {legal} from '../lib/poker/bet.ts'
import {levels} from '../lib/cpu/level.ts'
import {cards,act,passive,invariant,seeded} from './poker-helpers.mjs'

test('各席は自分の手札のみ、手渡し中と降りた席は空。交換内容も非公開',()=>{
  let r=deal(3,'draw',{dealer:0})
  const v=view(r,0)
  assert.deepEqual(v.hand,r.hands[0])
  for(const key of ['hands','deck','discard','round','private'])assert.ok(!(key in v))
  assert.deepEqual(view(r,-1).hand,[])
  assert.ok(v.shown.every(h=>!h))
  r=passive(passive(act(r,'fold')))
  assert.deepEqual(view(r,0).hand,[])
  assert.equal(r.stage,'draw')
  const swap=r.hands[1].slice(0,3)
  const m={key:'draw',cards:swap}
  assert.doesNotMatch(explain(view(r,1),m,false),/[♠♥♦♣]/)
  assert.match(explain(view(r,1),m,true),/[♠♥♦♣]/)
  r=act(r,'draw',swap)
  assert.deepEqual(Object.keys(view(r,2).log.at(-1)).sort(),['allIn','amount','key','seat','stage','to'])
  assert.equal(view(r,2).log.at(-1).amount,3)
  r=passive(passive(act(r,'draw',[])))
  assert.equal(r.result.showdown,true)
  assert.deepEqual(view(r,-1).shown,[null,r.hands[1],r.hands[2]])
  const folded=act(deal(2,'holdem',{dealer:0}),'fold')
  assert.deepEqual(view(folded,-1).shown,[null,null])
})

test('ドローで役を崩さず、4枚のフラッシュ・ストレート候補は残す',()=>{
  for(const [from,removed] of [
    ['Ac Ad Ah 7s 7c',''], ['9s 9c 9d 9h As',''], ['3s 4s 5d 6s 7c',''],
    ['2c 2d Kc Kd 5s','5s'],['2c 2d 2s Ah Jd','Ah Jd'],['As Ac Qs 7h 3h','Qs 7h 3h'],
    ['8h 2h Qh 7h As','As'],['Ad 2c 4s 5d Js','Js'],['8c 9s Td Jd 2c','2c']
  ])assert.deepEqual(exchangeCards(cards(from),'hard'),removed?cards(removed):[],from)
})

test('実際の選択を説明。CPUの解説は隠れた役や札を明かさない',()=>{
  const r=deal(2,'holdem',{dealer:0})
  const v=view(r,0)
  assert.match(explain(v,{key:'fold'},true),/降り|フォールド/)
  assert.match(explain(v,{key:'call'},true),/10/)
  assert.match(explain(v,{key:'raise',to:40},true),/40/)
  const result=suggest(v,'hard',seeded(10))
  assert.match(result.reason,/試算/)
  const draw=deal(2,'draw',{dealer:0})
  const drawing=passive(passive(draw))
  const hand=cards('8h 2h Qh 7h As')
  const hint=suggest({...view(drawing,drawing.turn),hand},'hard')
  assert.deepEqual(hint.move.cards,cards('As'))
  assert.match(hint.reason,/フラッシュ/)
  const modified={...r,hands:[r.hands[0],r.deck.slice(-2)],deck:r.hands[1].concat(r.deck.slice(0,-2))}
  const other=view(modified,0)
  assert.deepEqual(v,other)
  assert.deepEqual(suggest(other,'hard',seeded(10)),result)
  const top={...v,hand:cards('As Ks'),board:cards('Ts Js Qs 6d 5h'),stage:'river'}
  assert.equal(decide(top,'hard',seeded()).move.key,'raise')
  assert.doesNotMatch(explain(top,{key:'raise',to:40},false),/ロイヤル|フラッシュ|[♠♥♦♣]/)
})

test('10種類の役の見本と教材が判定と一致',()=>{
  assert.equal(examples.length,10)
  assert.equal(new Set(examples.map(e=>e.name)).size,10)
  let last=Infinity
  for(const e of examples){
    const h=best(e.cards)
    assert.equal(h.cards.length,5)
    assert.equal(handName(h),e.name)
    assert.ok(h.score<last)
    last=h.score
    assert.ok(e.note.length>8)
  }
  assert.ok(lessons.length>=8)
  assert.equal(new Set(lessons.map(l=>l.id)).size,lessons.length)
  for(const l of lessons){
    assert.ok(l.id.startsWith('pk-')&&l.answers[l.answer]&&l.why&&l.hint)
    assert.ok(l.field.length&&l.answers.length>=2)
  }
})

function sidePot(board){
  const top=cards('Jd Ad Qd Jh Ah Qh '+board)
  const deck=top.concat(pack.filter(c=>!top.includes(c)))
  let r=deal(3,'holdem',{dealer:0,stack:[1000,1980,20],deck})
  for(let i=0;i<6;i++)r=passive(r)
  return act(r,'raise',500)
}

test('場がロイヤルなら短いオールインがいても、コールで両方のポットを分ける',()=>{
  const r=sidePot('Ts Js Qs Ks As')
  const v=view(r,0)
  const end=act(r,'call')
  assert.deepEqual(end.result.won,[520,520,20])
  assert.equal(end.result.delta[0],0)
  assert.equal(act(r,'fold').result.delta[0],-20)
  for(const level of ['normal','hard']){
    const hint=suggest(v,level,seeded(155))
    assert.equal(hint.move.key,'call')
    assert.match(hint.reason,/49%/)
  }
})

test('少額の相手に負けても、別の相手に勝てばサイドポットの取り分がある',()=>{
  const r=sidePot('3d 7h 5c 8h 9s')
  const v=view(r,0)
  const hidden=pack.filter(c=>!v.board.includes(c)&&!v.hand.includes(c))
  const rival=shuffled(hidden,seeded(15))
  const score=h=>best(v.board.concat(h)).score
  assert.ok(score(rival.slice(2,4))>score(v.hand)&&score(v.hand)>score(rival.slice(0,2)))
  assert.deepEqual(act(r,'call').result.won,[1000,0,60])
  assert.equal(estimate(v,seeded(15),1).equity,1000/1060)
})

test('ドローの試算でも、残り山を含め直前までの交換済みの札と一緒に混ぜる',()=>{
  const game=deal(6,'draw',{dealer:0,deck:pack})
  const v={...view(game,game.turn),hand:cards('3s 5h 7s 9d Jc')}
  let refills=0
  for(let seed=75;seed<=400;seed++){
    const rng=seeded(seed)
    const sizes=[]
    estimate(v,n=>{sizes.push(n);return rng(n)},1)
    // The first shuffle covers all 47 unknown cards. The next one
    // includes the 22 cards left after the six original hands.
    if(sizes.length>46){
      assert.equal(sizes[46],22)
      refills++
    }
  }
  assert.ok(refills>0)
})

test('全額を出して残る相手がいればレイズだけで獲得できるとは説明しない',()=>{
  const r=deal(3,'holdem',{stack:[500,500,20],dealer:0,deck:pack})
  const v=view(r,0)
  for(const own of [true,false]){
    const reason=explain(v,{key:'raise',to:40},own)
    assert.doesNotMatch(reason,/全員が降り|その場で獲得/)
    assert.match(reason,/オールイン.*役/)
    if(!own)assert.doesNotMatch(reason,/[♠♥♦♣]/)
  }
  assert.equal(act(act(r,'raise',40),'fold').result.showdown,true)
})

test('CPUの判断には手札を含む解説文を付けない',()=>{
  const r=deal(2,'holdem',{dealer:0,deck:pack})
  const choice=decide(view(r,0),'normal',seeded(55))
  assert.ok(choice.move)
  assert.equal('reason' in choice,false)
})

test('6人ドローの試算は全員に配ってから交換する。大量交換でも最後の手札が欠けない',()=>{
  const game=deal(6,'draw',{dealer:0,deck:pack})
  const v={...view(game,game.turn),hand:cards('3s 5h 7s 9d Jc')}
  assert.equal(exchangeCards(v.hand,'normal').length,5)
  const recommendation=suggest(v,'hard',seeded(268))
  assert.match(recommendation.reason,/試算/)
})

test('両方式・2〜6人・3難度で240ハンド。停滞や二重払いがない',()=>{
  const rng=seeded(42)
  for(const variant of ['holdem','draw'])for(const level of levels)for(let count=2;count<=6;count++){
    let r=deal(count,variant,{dealer:0,deck:shuffled(pack,rng)})
    for(let n=0;n<8;n++){
      let actions=0
      while(!r.result){
        invariant(r)
        const v=view(r,r.turn)
        assert.deepEqual(v.hand,r.hands[r.turn])
        assert.deepEqual(legal(r),legal(v))
        const m=decide(v,level,rng)
        assert.ok(m.move)
        assert.doesNotMatch(explain(v,m.move,false),/[♠♥♦♣]/)
        r=step(JSON.parse(JSON.stringify(r)),r.turn,m.move,rng)
        assert.ok(++actions<=160,variant+' '+level)
      }
      invariant(r)
      r=nextHand(r,rng)
    }
  }
})
