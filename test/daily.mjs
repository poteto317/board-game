import test from 'node:test'
import assert from 'node:assert/strict'
import {clearGuestPractice} from '../lib/training/cache.ts'
import {games,play} from '../lib/game.ts'
import {records,history,own} from './drill-fixtures.mjs'
import {analyze} from '../lib/review/analyze.ts'
import {judge} from '../lib/drill/judge.ts'
import {positionOf} from '../lib/drill/questions.ts'
import {study} from '../lib/training/study.ts'
import {personalReview,reviewIndex} from '../lib/training/reviewIndex.ts'
import {startTry} from '../lib/training/track.ts'
import {basics} from '../lib/training/basics.ts'
import {makeMenu} from '../lib/training/menu.ts'
import {emptyJournal,answer,keepDay,dayKey,dayDate,shiftDay,dayNumber,credit,visibleSlots,progress,parseJournal} from '../lib/training/daily.ts'
import {dailyAnswer,journalFor,storeMenu} from '../lib/training/dailyStore.ts'

const date='2026-12-27'
function build(kind,rows=[],journal=emptyJournal(),today=date,read,side){
  const index=rows.map(r=>personalReview(r,reviewIndex([...analyze(r)]),side))
  const book=study(index.flatMap(i=>i.questions),read)
  return makeMenu(kind,today,journal,book,index.flatMap(i=>i.match??[]))
}
const ids=day=>visibleSlots(day).map(s=>s.id)
for(const kind of games){
  test(kind+' 15 distinct starter positions and valid CPU solutions, without a game record',()=>{
    const seen=new Set()
    for(const b of basics(kind)){
      const q=b.question()
      assert.equal(q.record,undefined)
      assert.equal(q.key,undefined)
      assert.equal(q.item.topic,b.topic)
      const p=positionOf(q)
      assert.ok(p)
      const code=p.turn+'|'+p.cells.join(',')
      assert.ok(!seen.has(code))
      seen.add(code)
      assert.equal(judge(p,q.item,q.item.better).verdict,'correct')
      if(q.item.reply)play(play(p,q.item.move),q.item.reply)
    }
    assert.equal(seen.size,15)
    const {day,tasks}=build(kind)
    assert.equal(day.slots.length,5)
    assert.equal(ids(day).length,3)
    assert.equal(new Set(day.slots.map(s=>s.id)).size,5)
    assert.ok(tasks.every(t=>!t.personal))
    assert.deepEqual(ids(build(kind).day),ids(day))
    assert.notDeepEqual(ids(build(kind,[],emptyJournal(),shiftDay(date,1)).day),ids(day))
  })

  test(kind+' puts personal mistakes first, keeps a started day and reviews missed questions tomorrow',()=>{
    const r=records.find(r=>r.kind===kind)
    const {day,tasks}=build(kind,[r])
    const first=tasks[0]
    assert.ok(first.personal)
    assert.equal(first.question().record.id,r.id)
    assert.ok(own(r).some(q=>q.key===first.id))
    assert.equal(first.question().item.side,r.side)
    assert.ok(positionOf(first.question()))
    const missed=answer(day,first.id,'miss')
    const journal=keepDay(emptyJournal(),missed)
    const resume=build(kind,[r],journal,date,()=>({mark:'solved'}))
    assert.deepEqual(resume.day,missed)
    assert.deepEqual(parseJournal(JSON.stringify(journal)),journal)
    const next=build(kind,[r],journal,shiftDay(date,1),q=>q.key===first.id?{track:startTry(undefined,'miss',10)}:{})
    assert.equal(next.tasks[0].id,first.id)
    assert.equal(progress(next.day).done,0)
    assert.ok(next.day.slots.every(s=>!s.first))
    assert.deepEqual(progress(missed),{goal:3,left:3,done:0,solo:0,achieved:false})
  })
}

test('A first-try correct solution, hint and retry give distinct credit without double counting',()=>{
  const {day}=build('go')
  const [a,b,c]=ids(day)
  const start=answer(day,c,'reveal')
  assert.equal(progress(start).done,0)
  const second=answer(start,c,'solo')
  assert.equal(credit(second.slots[2]),'retry')
  const smaller={...second,goal:1}
  assert.deepEqual(ids(smaller),[c])
  assert.equal(progress(smaller).achieved,true)
  assert.equal(answer(smaller,a,'solo'),smaller)
  const third=answer(second,a,'solo')
  const result=answer(third,b,'hint')
  assert.deepEqual(progress(result),{goal:3,left:0,done:3,solo:1,achieved:true})
  assert.deepEqual(result.slots.slice(0,3).map(credit),['solo','hint','retry'])
  assert.equal(answer(result,b,'solo'),result)
  assert.equal(answer(result,c,'miss'),result)
  assert.equal(progress({...result,goal:5}).left,2)
  assert.equal(progress(day).done,0)
})

test('Older data, damaged entries and confusing calendar transitions cannot leak between days',()=>{
  const {day}=build('go')
  let value=emptyJournal()
  for(let n=0;n<60;n++)value=keepDay(value,{...day,date:shiftDay(date,n),goal:5})
  assert.equal(value.days.length,28)
  assert.equal(value.days[0].date,shiftDay(date,59))
  assert.equal(dayKey(dayDate('2024-02-29')),'2024-02-29')
  assert.equal(shiftDay('2024-12-31',1),'2025-01-01')
  assert.equal(dayNumber('2025-03-10')-dayNumber('2025-03-09'),1)
  for(const bad of ['{','null','{"goal":9,"days":[]}',null]){
    assert.deepEqual(parseJournal(bad),emptyJournal())
  }
  const same=day.slots[0]
  for(const broken of [null,{...day,date:'2025-02-29'},{...day,slots:Array(5).fill(same)},
    {...day,slots:[{...same,solved:true},...day.slots.slice(1)]}]){
    const restored=parseJournal(JSON.stringify({goal:5,days:[broken,day,day]}))
    assert.deepEqual(restored.days,[day])
  }
})

test('Shared player changes remove the other seat. Identical openings and incoming matches keep one task per position',()=>{
  const pair={...history('chess'),mode:'shared',side:0,level:undefined}
  const untouched=build('chess',[pair]).day
  assert.ok(untouched.slots.every(s=>s.id.startsWith('basic-')))
  const first=build('chess',[pair],emptyJournal(),date,undefined,0)
  const journal=keepDay(emptyJournal(),answer(first.day,first.tasks[0].id,'solo'))
  const second=build('chess',[pair],journal,date,undefined,1)
  assert.equal(progress(second.day).done,0)
  assert.ok(second.tasks.every(t=>!t.personal||t.question().item.side===1))
  const repeats=build('chess',Array.from({length:10},()=>history('chess')))
  assert.equal(repeats.tasks.filter(t=>t.personal).length,1)
  const seen=repeats.tasks.map(t=>positionOf(t.question()).cells.join(','))
  assert.equal(new Set(seen).size,5)
  const cold=build('chess').day
  const solved=answer(cold,ids(cold)[0],'solo')
  const fresh=build('chess',[history('chess')],keepDay(emptyJournal(),solved))
  assert.equal(progress(fresh.day).done,1)
  assert.ok(fresh.tasks.some(t=>t.personal))
})

test('Improving and deteriorating practice results reverse the priority of otherwise equivalent topics',()=>{
  const r=records[0], [a,b]=own(r)
  const mk=(q,topic)=>({...q,item:{...q.item,grade:'mistake',topic}})
  const qs=[mk(a,'corner'),mk(b,'mobility')]
  const trend=reverse=>{
    const book=study(qs,q=>{
      let track
      const falling=(q===qs[0])!==reverse
      // Both themes have the same totals, final miss and review weight.
      // Only the direction of the measured change distinguishes them.
      for(let i=0;i<10;i++){
        const right=falling?i<4:i>=5&&i<9
        track=startTry(track,right?'solo':'miss',100+i)
      }
      return {track}
    })
    return makeMenu('reversi',date,emptyJournal(),book,[{id:r.id,at:10,turns:3}]).tasks
  }
  assert.equal(trend(false)[0].topic,'corner')
  assert.equal(trend(true)[0].topic,'mobility')
  assert.match(trend(false)[0].reason,/自力正解率.*悪化/)
})

test('Rate of personal blunders can change the choice even with equal game counts and no practice',()=>{
  const rs=Array.from({length:6},(_,i)=>({...history('reversi'),at:i+1}))
  const before=rs.map((r,i)=>{
    const q=own(r)[i<3?0:1]
    return {...q,item:{...q.item,grade:'blunder',topic:i<3?'corner':'mobility'}}
  })
  for(const reverse of [true,false]){
    const matches=rs.map(r=>({id:r.id,at:reverse?7-r.at:r.at,turns:3}))
    const tasks=makeMenu('reversi',date,emptyJournal(),study(before),matches).tasks
    assert.equal(tasks[0].topic,reverse?'corner':'mobility')
    assert.match(tasks[0].reason,/悪手率.*悪化/)
  }
})

test('The next day rotates mastered basics and brings an unresolved exercise back first',()=>{
  for(const kind of games){
    const {day}=build(kind)
    const [a,b,c]=ids(day)
    const previous=answer(answer(answer(day,a,'solo'),b,'miss'),c,'hint')
    const journal=keepDay(emptyJournal(),previous)
    const next=build(kind,[],journal,shiftDay(date,1)).day
    assert.equal(ids(next)[0],b)
    assert.ok(ids(next).includes(c))
    assert.ok(!ids(next).includes(a))
    assert.equal(progress(next).done,0)
  }
})

test('Guest goals and late answers work without storage and expire when leaving practice',()=>{
  const date=dayKey()
  const {day}=build('chess',[],emptyJournal(),date)
  assert.equal(storeMenu('chess',day,5),true)
  const [id]=ids(day)
  dailyAnswer('chess',id,'solo',shiftDay(date,-1))
  assert.equal(progress(journalFor('chess').days[0]).done,0)
  dailyAnswer('chess',id,'solo',date)
  storeMenu('chess',day)
  const saved=journalFor('chess')
  assert.equal(saved.goal,5)
  assert.equal(progress(saved.days[0]).solo,1)
  assert.deepEqual(journalFor('go'),emptyJournal())
  const next=build('chess',[],saved,shiftDay(date,1)).day
  assert.equal(next.goal,5)
  assert.equal(progress(next).done,0)
  assert.ok(!ids(next).includes(id))
  assert.ok(clearGuestPractice())
  assert.deepEqual(journalFor('chess'),emptyJournal())
})
