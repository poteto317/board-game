import test from 'node:test'
import assert from 'node:assert/strict'
import {best,handName} from '../lib/poker/hand.ts'
import {shuffled,value} from '../lib/poker/cards.ts'
import {cards,seeded} from './poker-fixture.mjs'

const rank=text=>best(cards(text))
test('52枚と2の強さ、配札元を変えない',()=>{
  const pile=Array.from({length:52},(_,i)=>i)
  const shuffledCards=shuffled(pile,seeded(12))
  assert.notDeepEqual(shuffledCards,pile)
  assert.deepEqual(shuffledCards.sort((a,b)=>a-b),pile)
  assert.deepEqual(cards('2s 3h Td Jc Qs Kd Ac').map(value),[2,3,10,11,12,13,14])
})
test('Aの両端、同じマークで10からA、マークが違えば同点',()=>{
  assert.equal(best([44,0,4,8,48,37,38]).cards.length,5)
  assert.equal(best([44,0,4,8,48]).category,8)
  assert.equal(handName(rank('As Ks Qs Js Ts 9s 2h')),'ロイヤルフラッシュ')
  assert.equal(rank('Ah Kh Qh Jh Th').score,rank('As Ks Qs Js Ts').score)
  assert.ok(rank('2h 3s 4h 5c 6s').score>rank('As 2s 3s 4h 5c').score)
  assert.deepEqual(rank('As 2s 3s 4h 5c Kh 2d').cards,cards('5c 4h 3s 2s As'))
  assert.equal(rank('Qs Ks Ac 2c 3d').category,0)
  assert.equal(rank('3s 4h 4s 5s 6d 7s 9s').category,5)
})
test('同じ役で使う残りの札を順に比べる',()=>{
  for(const [a,b] of [
    ['As Kd Qh Jc 9s','Ad Kc Qs Jd 8h'], ['2s 2d Ac Kh Jc','2s 2d Ac Kh Tc'],
    ['As Ah 2c 2s 3s','Kd Kc Qs Qd As'], ['As Ah 2c 2s Ks','As Ah 2d 2s Qs'],
    ['3s 3h 3c Ad Kh','3s 3d 3c Ac Qd'], ['Ac Kc 7c 6c 5c','As Ks 7s 6s 4s'],
    ['5h 5d 5s 2h 2d','4s 4d 4c Ah Ad'], ['5h 5d 5s 3h 3d','5h 5d 5s 2h 2d'],
    ['2s 2h 2d 2c As','2s 2h 2d 2c Kh'], ['6d 7d 8d 9d Td','5c 6c 7c 8c 9c']
  ])assert.ok(rank(a).score>rank(b).score,a+' > '+b)
})
test('三つ組2つ・ペア3つ・場の5枚を採用',()=>{
  assert.equal(rank('3s 3h 3d 2s 2d 2c As').score,rank('3s 3h 3d 2d 2c').score)
  assert.equal(rank('3s 3h 4d 4s 2d 2c As').score,rank('4s 4d 3s 3h As').score)
  assert.deepEqual(rank('As Ks Qs Js Ts Ad Ah').cards,cards('As Ks Qs Js Ts'))
  for(const text of ['2s 2s 3c 4c 5h','As Qs Js 3c'])assert.throws(()=>rank(text))
  assert.throws(()=>best([52,3,2,1,0]))
})
test('5枚全2,598,960通りの役別件数と同点グループ',()=>{
  const counts=Array(9).fill(0),scores=new Set()
  for(let a=0;a<48;a++)for(let b=a+1;b<49;b++)for(let c=b+1;c<50;c++)
    for(let d=c+1;d<51;d++)for(let e=d+1;e<52;e++){
      const h=best([a,b,c,d,e])
      counts[h.category]++
      scores.add(h.score)
    }
  assert.deepEqual(counts,[1302540,1098240,123552,54912,10200,5108,3744,624,40])
  assert.equal(scores.size,7462)
})
test('6〜7枚から選んだ5枚はすべての部分集合の最大値',()=>{
  const rng=seeded(45),pack=Array.from({length:52},(_,i)=>i)
  for(let n=0;n<3000;n++){
    const pool=shuffled(pack,rng).slice(0,6+n%2)
    const h=best(pool)
    const options=[]
    for(let i=0;i<pool.length;i++)for(let j=pool.length===7?i+1:pool.length;j<=pool.length;j++){
      const five=pool.filter((_,k)=>k!==i&&k!==j)
      if(five.length===5)options.push(best(five).score)
    }
    assert.equal(h.score,Math.max(...options),pool.join(','))
    assert.equal(h.cards.length,5)
    assert.ok(h.cards.every(c=>pool.includes(c)))
    assert.equal(best(h.cards).score,h.score)
  }
})
