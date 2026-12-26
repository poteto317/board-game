import test from 'node:test'
import assert from 'node:assert/strict'
import {records,history} from './drill-fixtures.mjs'
import {analyze} from '../lib/review/analyze.ts'
import {reviewIndex,personalReview} from '../lib/training/reviewIndex.ts'
import {study} from '../lib/training/study.ts'
import {startTry,repair,parseTrack,visits} from '../lib/training/track.ts'
import {evidence,series,hits,rate,improvement,recentChange} from '../lib/training/trends.ts'

const when=(day,hour=12)=>new Date(2025,0,day,hour,0,0).getTime()
const get=r=>personalReview(r,reviewIndex([...analyze(r)]))

for(const r of records)test(r.kind+' counts own turns and attempts, including clean games and no duplicate samples',()=>{
  const entries=[...analyze(r)]
  const mine=entries.filter(e=>e.side===r.side)
  const {match,questions}=get(r)
  assert.equal(match.turns,mine.length)
  const once=startTry(undefined,'miss',when(1))
  const again=startTry(repair(once,once.at),'solo',when(2))
  const {rows}=study(questions.concat(questions),q=>q===questions[0]?{track:again}:{})
  const all=evidence([match,match],rows,'all')
  assert.equal(all.games.length,1)
  assert.equal(all.games[0].hit,mine.filter(e=>e.grade==='blunder').length)
  assert.equal(all.games[0].extra,mine.filter(e=>e.grade==='mistake').length)
  assert.equal(hits(all.games[0],true),questions.length)
  assert.deepEqual(series(all.practice,'day').map(p=>rate(p)),[0,100])
  const safe={id:'different',at:r.at+2,turns:13}
  const scoped=evidence([match,safe],rows,questions[0].item.topic)
  assert.equal(scoped.games[0].total,mine.length)
  assert.equal(hits(scoped.games[0],true),questions.filter(q=>q.item.topic===questions[0].item.topic).length)
  assert.equal(rate(scoped.games[1]),0)
  assert.equal(scoped.practice.length,2)
  assert.equal(evidence([safe],rows,'all').practice.length,0)
  assert.equal(evidence([match],rows,'other').practice.length,0)
})

test('Shared games only contribute for the designated seat. Automatic passes do not change ownership',()=>{
  const r={...records[1],mode:'shared',side:0}
  const index=reviewIndex([...analyze(r)])
  assert.equal(personalReview(r,index).match,undefined)
  for(const seat of [0,1]){
    const personal=personalReview(r,index,seat)
    assert.equal(personal.match.turns,2)
    assert.ok(personal.questions.every(q=>q.item.side===seat))
    assert.equal(personal.questions[0].item.topic,seat?'finish':'guard')
  }
  const oneSide=history('gomoku',[112])
  assert.equal(get(oneSide).match,undefined)
  const repeat=reviewIndex([0,1,0,0,1].map(side=>({side,grade:'normal'})))
  assert.deepEqual(repeat.turns,[3,2])
  assert.equal(get(history('gomoku',[112,113])).questions.length,0)
  const pass={to:-1,control:'pass'},accept={to:-1,control:'accept'}
  const end=history('go',[1,0,30,31,pass,pass,accept,accept])
  assert.equal(get(end).match.turns,3)
})

test('First tries keep the correct order after clock collisions, reveal and same-turn repair',()=>{
  const t=startTry(undefined,'hint',when(1))
  const wrong=startTry(t,'miss',t.at)
  const fixed=repair(wrong,wrong.at)
  const next=startTry(fixed,'reveal',when(2))
  assert.deepEqual(visits(next),[[when(1),'hint'],[when(1)+1,'miss'],[when(2),'reveal']])
  assert.equal(next.repaired,1)
  assert.deepEqual(parseTrack(JSON.stringify(next)),next)
  assert.equal(visits(t).length,1)
  const {match,questions}=get(records[1])
  const points=evidence([match],study(questions,()=>({track:next})).rows,'all').practice
  assert.equal(rate(series(points,'five')[0]),0)
  assert.equal(rate(series(points,'five')[0],true),33.3)
})

test('1.9 totals stay intact. Include only genuinely dated attempts in the chart',()=>{
  const old={at:when(3),last:'solo',fixed:false,streak:1,repaired:1,solo:4,hint:1,miss:2,reveal:1}
  const upgraded=startTry(parseTrack(JSON.stringify(old)),'miss',when(9))
  assert.deepEqual(visits(upgraded),[[when(3),'solo'],[when(9),'miss']])
  const {match,questions}=get(records[1])
  const book=study(questions,()=>({track:upgraded}))
  assert.equal(book.counts.tries,9)
  const report=evidence([match],book.rows,'all')
  assert.deepEqual(report.undated,{total:7,hit:3,extra:1})
  assert.equal(report.practice.length,2)
  const older=study(questions,()=>({mark:'solved'}))
  assert.equal(evidence([match],older.rows,'all').practice.length,0)
  for(const earlier of [false,[[0,'miss']],[[1,'other']],[[when(4),'solo']],[[1,'hint'],[2,'hint']],[[12,'miss'],[12,'miss']]]){
    assert.deepEqual(parseTrack(JSON.stringify({...old,earlier})),old)
  }
})

test('Order and five-item bins use the latest five, weight move counts, and do not mutate the input',()=>{
  const samples=Array.from({length:11},(_,i)=>({at:when(i+1),hit:1,extra:0,total:i<6?5:10})).reverse()
  samples[1].total=60
  const groups=series(samples,'five')
  assert.deepEqual(groups.map(p=>[p.first,p.last]),[[1,1],[2,6],[7,11]])
  assert.equal(groups.at(-1).from,when(7))
  assert.equal(groups.at(-1).to,when(11))
  assert.equal(samples[0].at,when(11))
  assert.equal(rate(groups[2]),5)
  assert.equal(improvement(groups[2],groups[1],'games'),15)
  assert.equal(improvement(groups[2],groups[1],'practice'),-15)
  assert.equal(improvement(groups[0],undefined,'practice'),null)
  assert.deepEqual(series([],'day'),[])
  assert.equal(series(samples,'single').length,11)
})

test('A theme compares equally sized recent windows based on the number of observations',()=>{
  const rows=Array.from({length:13},(_,i)=>({at:i,hit:i<8?1:0,extra:0,total:1}))
  assert.equal(recentChange(rows.slice(0,1),'practice'),undefined)
  assert.deepEqual(recentChange(rows,'games'),{size:5,now:0,then:100,change:100})
  assert.deepEqual(recentChange(rows.slice(5,10),'practice'),{size:2,now:0,then:100,change:-100})
  const games=[{at:3,hit:1,extra:0,total:9},{at:4,hit:0,extra:1,total:1},
    {at:1,hit:1,extra:0,total:1},{at:2,hit:1,extra:1,total:9}]
  assert.deepEqual(recentChange(games,'games'),{size:2,now:10,then:20,change:10})
  assert.deepEqual(recentChange(games,'games',true),{size:2,now:20,then:30,change:10})
})

test('Local day, Monday week and calendar month boundaries skip empty periods, including year changes',()=>{
  const samples=[-1,0,1,1,5,6,32,120].map((day,i)=>({at:when(day,i),total:2,hit:1,extra:0}))
  assert.deepEqual(series(samples,'day').map(p=>p.total),[2,2,4,2,2,2,2])
  const weeks=series(samples,'week')
  assert.deepEqual(weeks.map(p=>p.total),[10,2,2,2])
  assert.equal(weeks[0].start,when(-1,0))
  assert.deepEqual(series(samples,'month').map(p=>p.total),[4,8,2,2])
})
