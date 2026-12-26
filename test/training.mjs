import test from 'node:test'
import assert from 'node:assert/strict'
import {games,initial,legal,play} from '../lib/game.ts'
import {analyze} from '../lib/review/analyze.ts'
import {collect,positionOf} from '../lib/drill/questions.ts'
import {example} from '../lib/drill/examples.ts'
import {judge} from '../lib/drill/judge.ts'
import {history,records,own} from './drill-fixtures.mjs'
import {study,chooseSet,mixedSet,percent} from '../lib/training/study.ts'
import {topicInfo} from '../lib/training/topics.ts'
import {startTry,repair,parseTrack} from '../lib/training/track.ts'

for(const r of records)test(r.kind+' links personal review evidence to the exact playable exercise',()=>{
  const problems=own(r)
  const book=study(problems)
  assert.ok(book.groups.length)
  assert.equal(book.total,problems.length)
  assert.equal(book.counts.tries,0)
  assert.equal(percent(book.counts),null)
  for(const group of book.groups){
    assert.equal(group.games,1)
    assert.equal(group.info,topicInfo(r.kind,group.topic))
    assert.notEqual(group.topic,'other')
    assert.ok(group.info.name.length&&group.info.advice.length)
    for(const q of chooseSet(group.rows)){
      assert.equal(q.item.topic,group.topic)
      assert.equal(q.item.side,r.side)
      const pos=positionOf(q)
      assert.equal(judge(pos,q.item,q.item.better).verdict,'correct')
    }
  }
})

test('Opening, defence, attack, drop mates and corner play use distinct topics without matching display copy',()=>{
  const top=records.map(r=>own(r)[0])
  assert.deepEqual(top.map(q=>q.item.topic),['corner','finish','block','opening','finish'])
  const white=own({...records[1],side:0})
  assert.equal(white[0].item.topic,'guard')
  const five=history('gomoku',[112,0,111,2,113,4,114,6,77],undefined,0)
  assert.equal(own(five).find(q=>q.item.ply===9).item.topic,'five')
  const renamed=structuredClone(top[0])
  renamed.item.title='表示だけ変更'
  assert.equal(study([renamed]).groups[0].topic,'corner')
  assert.equal(study(games.map(example)).total,0)
})

test('Progress uses one first answer per visit. Correcting it cannot manufacture a second answer',()=>{
  let t=startTry(undefined,'miss',1)
  const fixed=repair(t,t.at)
  assert.equal(fixed.repaired,1)
  assert.equal(t.repaired,0)
  assert.deepEqual(repair(fixed,t.at),fixed)
  t=startTry(fixed,'hint',2)
  assert.deepEqual(repair(t,1),t)
  t=startTry(t,'reveal',3)
  t=startTry(t,'solo',4)
  assert.equal(t.streak,1)
  assert.equal(t.solo,1)
  assert.equal(t.miss,1)
  assert.equal(t.hint,1)
  assert.equal(t.reveal,1)
  assert.deepEqual(parseTrack(JSON.stringify(t)),t)
  for(const bad of ['','{}','not json','null',JSON.stringify({...t,solo:-5}),JSON.stringify({...t,streak:12}),JSON.stringify({...t,last:'broken'})]){
    assert.equal(parseTrack(bad),undefined)
  }
})

test('Legacy progress counts as evidence but never as a guessed unaided success. Duplicate questions count once',()=>{
  const [a,b]=own(records[0])
  const state=q=>({mark:q===a?'solved':'review'})
  const book=study([a,a,b],state)
  assert.equal(book.total,2)
  assert.equal(book.counts.legacySolved,1)
  assert.equal(book.counts.legacyReview,1)
  assert.equal(book.counts.tries,0)
  assert.equal(book.review.length,1)
  assert.equal(chooseSet(book.rows,1)[0],b)
  assert.equal(percent(book.counts),null)
})

test('Repeated games and missed exercises move up, independent successes move down',()=>{
  const [a,b]=own(records[0])
  const [c]=own(history('reversi'))
  const items=[a,b,c]
  const tracks=new Map()
  const read=q=>({track:tracks.get(q.key)})
  const take=(q,value,n)=>tracks.set(q.key,startTry(tracks.get(q.key),value,n))
  const book=study(items,read)
  assert.equal(book.groups[0].games,2)
  assert.equal(book.groups[0].blunders,2)
  assert.equal(book.groups[0].topic,a.item.topic)
  take(b,'miss',10);take(b,'reveal',11)
  take(a,'solo',12);take(c,'solo',13)
  const weak=study(items,read)
  assert.equal(weak.groups[0].topic,b.item.topic)
  assert.equal(weak.rows[0].q,b)
  assert.equal(weak.review.length,1)
  assert.equal(percent(weak.counts),50)
  take(b,'solo',14)
  const improved=study(items,read)
  assert.equal(improved.review.length,0)
  assert.equal(improved.counts.unaided,3)
  assert.equal(percent(improved.counts),60)
  take(c,'hint',15)
  assert.equal(study(items,read).rows[0].q,c)
})

test('A concentrated set is bounded, does not mix players or games, and ignores missing history',()=>{
  assert.deepEqual(chooseSet(study([]).rows),[])
  const r=records[2],both={...r,mode:'shared',level:undefined,side:0}
  const report=[...analyze(both)]
  assert.equal(collect(both,report).length,0)
  const side=collect(both,report,1)
  const group=study(side).groups[0]
  assert.ok(group.rows.every(row=>row.q.item.side===1))
  const many=Array.from({length:7},()=>own(history('reversi'))).flat()
  const focused=chooseSet(study(many).rows,5)
  assert.equal(focused.length,5)
  assert.equal(new Set(focused.map(q=>q.key)).size,5)
  assert.ok(focused.every(q=>q.item.grade==='blunder'))
})

test('Frequent problems break ties. A short round mixes topics, giving outstanding reviews precedence',()=>{
  const items=Array.from({length:6},()=>own(history('go'))).flat()
  const book=study(items)
  assert.equal(book.groups[0].topic,'liberty')
  assert.deepEqual(book.groups.map(g=>g.games),[6,6])
  assert.equal(mixedSet(book).length,5)
  assert.deepEqual(mixedSet(book,2).map(q=>q.item.topic),['liberty','opening'])
  const weak=study(items,q=>({mark:q.item.topic==='opening'?'review':undefined}))
  assert.ok(mixedSet(weak).every(q=>q.item.topic==='opening'))
  const known=study(items,()=>({mark:'solved'}))
  assert.equal(new Set(mixedSet(known).map(q=>q.key)).size,5)
  assert.deepEqual(mixedSet(known,0),[])
})

test('Every flagged move in a complete Reversi record has a playable topic on either side',()=>{
  let pos=initial('reversi')
  const line=[]
  while(!pos.outcome){
    const to=legal(pos)[0]
    pos=play(pos,{to});line.push(to)
  }
  const r=history('reversi',line)
  for(const s of [0,1]){
    const issues=own({...r,side:s})
    assert.ok(issues.length)
    for(const q of issues)assert.ok(q.item.topic&&topicInfo('reversi',q.item.topic).name)
  }
})
