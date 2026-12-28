import test from 'node:test'
import assert from 'node:assert/strict'
import {activeBook,openBook} from '../lib/player/book.ts'
import {validEntry} from '../lib/player/records.ts'
import {recordResult,readResults,resultPrefix,summary} from '../lib/poker/records.ts'

test('精算後の収支は人数に応じた利益と損失の限界で検証する',()=>{
  const id='c'.repeat(32)
  for(let count=2;count<=6;count++){
    const valid=delta=>validEntry({key:resultPrefix+id,revision:0,value:JSON.stringify({
      id,at:1234,mode:'online',level:'normal',variant:'holdem',count,delta
    })})
    const win=(count-1)*1000,loss=count*500
    assert.ok(valid(win))
    assert.ok(valid(-loss))
    assert.equal(valid(win+1),false)
    assert.equal(valid(-loss-1),false)
  }
})

test('ログインした本人のハンド収支だけを重複なく記録',t=>{
  t.after(()=>activeBook()?.close())
  const row={id:'a'.repeat(32),at:Date.now(),mode:'cpu',variant:'draw',level:'hard',count:4,delta:12}
  const valid=(result,revision=0)=>validEntry({key:resultPrefix+row.id,value:JSON.stringify(result),revision})
  assert.ok(valid(row))
  for(const bots of [0,1,2])assert.ok(valid({...row,mode:'online',bots}))
  for(const bots of [-1,3,4,1.5,'1',null])assert.equal(valid({...row,mode:'online',bots}),false)
  assert.equal(valid({...row,bots:2}),false)
  assert.ok(validEntry({key:'banbiyori-tutorial-v1-poker',value:'["pk-one"]',revision:1}))
  assert.ok(valid({...row,delta:-1000,at:8640000000000000}))
  assert.ok(!valid(row,1))
  for(const bad of [{id:'a'},{id:'b'.repeat(32)},{delta:-4000},{delta:4000},{delta:3.5},{delta:'4'},{at:0},{at:8640000000000001},
    {count:7},{count:1},{level:'auto'},{mode:'shared'},{mode:'practice'},{variant:'other'},{name:'私'},{hand:[10]},{table:'x'},{deck:[]}]){
    assert.equal(valid({...row,...bad}),false,JSON.stringify(bad))
  }
  assert.equal(activeBook(),undefined)
  assert.ok(recordResult(row))
  assert.deepEqual(readResults(),[])
  const invalid={key:resultPrefix+'c'.repeat(32),value:JSON.stringify(row),revision:1}
  openBook({tag:'0000000027',name:'ゲストではない'},[invalid])
  assert.deepEqual(readResults(),[])
  assert.ok(recordResult(row))
  assert.ok(recordResult(row))
  assert.deepEqual(readResults(),[row])
  assert.equal(recordResult({...row,hand:[43]}),false)
  const loss={...row,id:'b'.repeat(32),level:'easy',mode:'online',delta:-5,at:row.at+1}
  assert.ok(recordResult(loss))
  assert.deepEqual(readResults(),[loss,row])
  assert.deepEqual(summary([...readResults(),{...row,delta:0}]),{played:3,wins:1,losses:1,draws:1,rate:1/2})
  assert.equal(summary(readResults(),'hard').wins,1)
  assert.throws(()=>openBook({tag:'0000000028',name:'別'},[]))
  activeBook().close()
  assert.equal(recordResult(row),false)
  assert.deepEqual(readResults(),[])
})
