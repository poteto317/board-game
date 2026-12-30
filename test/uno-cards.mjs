import test from 'node:test'
import assert from 'node:assert/strict'
import {
  colors,deckSize,cardOf,isCardId,isColor,cardPoints,handPoints,cardLabel,sortHand
} from '../lib/uno/cards.ts'

test('108枚のカード構成と一意なIDを持つ',()=>{
  assert.equal(deckSize,108)
  const counts=new Map()
  for(let id=0;id<deckSize;id++){
    assert.equal(isCardId(id),true)
    const c=cardOf(id)
    assert.equal(c.id,id)
    const key=(c.color??'wild')+':'+c.kind
    counts.set(key,(counts.get(key)??0)+1)
    assert.ok(cardLabel(id).length>0)
  }
  for(const color of colors){
    assert.equal(counts.get(color+':0'),1)
    for(let n=1;n<=9;n++)assert.equal(counts.get(color+':'+n),2)
    for(const k of ['skip','reverse','draw2'])assert.equal(counts.get(color+':'+k),2)
  }
  assert.equal(counts.get('wild:wild'),4)
  assert.equal(counts.get('wild:wild4'),4)
  assert.equal(isCardId(-1),false)
  assert.equal(isCardId(108),false)
  assert.equal(isCardId(1.5),false)
  assert.equal(isCardId('0'),false)
  assert.equal(isColor('red'),true)
  assert.equal(isColor('purple'),false)
})

test('点数計算と手札ソートが安定している',()=>{
  const by=(color,kind)=>{
    for(let id=0;id<deckSize;id++){
      const c=cardOf(id)
      if(c.color===color&&c.kind===kind)return id
    }
    throw Error('not found')
  }
  assert.equal(cardPoints(by('red','0')),0)
  assert.equal(cardPoints(by('blue','7')),7)
  assert.equal(cardPoints(by('green','skip')),20)
  assert.equal(cardPoints(by('yellow','reverse')),20)
  assert.equal(cardPoints(by('red','draw2')),20)
  const wild=Array.from({length:deckSize},(_,i)=>i).find(i=>cardOf(i).kind==='wild')
  const wild4=Array.from({length:deckSize},(_,i)=>i).find(i=>cardOf(i).kind==='wild4')
  assert.equal(cardPoints(wild),50)
  assert.equal(cardPoints(wild4),50)
  const hand=[wild4,by('blue','9'),by('red','0'),by('red','draw2')]
  assert.equal(handPoints(hand),50+9+0+20)
  const sorted=sortHand(hand)
  assert.deepEqual(sorted,[by('red','0'),by('red','draw2'),by('blue','9'),wild4])
  assert.notEqual(sorted,hand)
})
