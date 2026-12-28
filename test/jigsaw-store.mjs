import test from 'node:test'
import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {albumStore} from '../lib/jigsaw/store.ts'

const day=86400000
const midnight=Date.parse('2026-12-28T00:00:00+09:00')
const design={subject:'reef',style:'book'}
const art=(created=midnight)=>({...design,created,id:crypto.randomUUID()})

function setup(t){
  const db=storage()
  t.after(()=>db.close())
  return owner=>{
    const store=albumStore(db,owner)
    return {...store,reserve:item=>store.reserve(item,()=>item.created)}
  }
}
test('期限切れの予約整理は保存済みの絵を含まない部分インデックスを使う',async t=>{
  const db=storage(),prepare=db.prepare
  t.after(()=>db.close())
  let cleanup=''
  db.prepare=sql=>{
    if(sql.startsWith('DELETE FROM jigsaw_art'))cleanup=sql
    return prepare(sql)
  }
  const me=albumStore(db,'a'),first=art()
  assert.ok(await me.reserve(first,()=>midnight))
  assert.ok(await me.finish(first.id,'permanent'))
  const failed=art(midnight+1)
  assert.ok(await me.reserve(failed,()=>failed.created))
  assert.ok(await me.finish(failed.id,null))
  assert.ok(await me.reserve(art(),()=>midnight+8*day))
  assert.equal(await me.read(first.id),'permanent')
  assert.equal(await prepare('SELECT id FROM jigsaw_art WHERE id=?').bind(failed.id).first(),null)
  const {results}=await prepare('EXPLAIN QUERY PLAN '+cleanup).bind(midnight+day).all()
  assert.match(results.map(row=>row.detail).join(' '),/USING INDEX jigsaw_cleanup/)
})

test('1人の並行予約は1つ。日次3回に失敗と削除も含め、日本時間0時に回復する',async t=>{
  const db=setup(t),me=db('a'),before=midnight-2000
  const first=art(before)
  assert.deepEqual(await Promise.all([me.reserve(first),db('a').reserve(art(before))]),[true,false])
  assert.equal((await me.list(true,before)).busy,true)
  assert.equal(await me.finish(first.id,null),true)
  assert.equal(await me.reserve(first),false)
  const second=art(before+10)
  assert.ok(await me.reserve(second))
  assert.ok(await me.finish(second.id,'photo'))
  assert.ok(await me.remove(second.id))
  const third=art(before+20)
  assert.ok(await me.reserve(third))
  assert.ok(await me.finish(third.id,null))
  assert.equal(await me.reserve(art(midnight-1)),false)
  assert.deepEqual(await me.list(true,midnight-1),{pictures:[],busy:false,left:0,enabled:true})
  assert.equal((await me.list(true,midnight)).left,3)
  assert.ok(await me.reserve(art(midnight)))
})

test('別のアカウントと最後の枠を同時に使っても全体で10回を超えない',async t=>{
  const db=setup(t)
  for(let i=0;i<9;i++)assert.equal(await db('player'+i).reserve(art()),true)
  assert.equal((await db('x').list(true,midnight)).left,1)
  const ok=await Promise.all(['x','y','z'].map(n=>db(n).reserve(art())))
  assert.equal(ok.filter(Boolean).length,1)
  assert.equal((await db('y').list(true,midnight)).left,0)
  assert.equal(await db('new').reserve(art(midnight+1)),false)
  assert.ok(await db('new').reserve(art(midnight+day)))
})

test('新しい順の一覧に画像を含めず、同一アカウントでだけ再取得・削除できる',async t=>{
  const db=setup(t),mine=db('a'),other=db('b')
  const first=art(),next=art(midnight+1)
  assert.ok(await mine.reserve(first))
  assert.equal(await other.finish(first.id,'wrong'),false)
  assert.ok(await mine.finish(first.id,'first'))
  assert.ok(await mine.reserve(next))
  assert.ok(await mine.finish(next.id,'next'))
  assert.equal(await mine.finish(next.id,'overwritten'),false)
  assert.deepEqual(structuredClone(await db('a').list(false,midnight+2)),{pictures:[next,first],left:1,busy:false,enabled:false})
  assert.deepEqual((await other.list(true,midnight+2)).pictures,[])
  assert.equal(await other.read(first.id),null)
  assert.equal(await other.remove(first.id),false)
  assert.equal(await db('a').read(first.id),'first')
  assert.equal(await mine.remove(first.id),true)
  assert.equal(await mine.remove(first.id),false)
  assert.equal(await db('a').read(first.id),null)
  assert.equal(await db('a').read(next.id),'next')
})

test('満杯のときは自動削除も回数消費もせず、1枚空ければ作れる',async t=>{
  const db=setup(t),me=db('a'),first=art()
  for(let i=0;i<12;i++){
    const item=i===0?first:art(midnight+day*i)
    assert.ok(await me.reserve(item))
    assert.ok(await me.finish(item.id,'stored'))
  }
  const now=midnight+day*12
  assert.equal(await me.reserve(art(now)),false)
  const full=await me.list(true,now)
  assert.equal(full.pictures.length,12)
  assert.equal(full.left,3)
  assert.equal(await me.read(first.id),'stored')
  assert.ok(await me.remove(first.id))
  assert.ok(await me.reserve(art(now)))
})

test('先に受け付けた要求が遅れて登録されても、最後に確保した枠の画像を保存できる',async t=>{
  const me=setup(t)('a')
  const slow=art(midnight),fast=art(midnight+1)
  assert.ok(await me.reserve(fast))
  assert.ok(await me.finish(fast.id,null))
  assert.ok(await me.reserve(slow))
  assert.ok(await me.finish(slow.id,'saved'))
  assert.equal(await me.read(slow.id),'saved')
  assert.deepEqual(structuredClone(await me.list(true,midnight+2)),{pictures:[slow],busy:false,left:1,enabled:true})
})

test('予約前の処理が日本時間0時をまたいだ場合は登録時の日付で数える',async t=>{
  const db=storage()
  t.after(()=>db.close())
  const me=albumStore(db,'a'),id=crypto.randomUUID()
  t.mock.timers.enable({apis:['Date'],now:midnight-1})
  const pending=me.reserve({...design,id})
  t.mock.timers.tick(2)
  assert.ok(await pending)
  assert.equal((await me.list(true,midnight-1)).left,3)
  assert.equal((await me.list(true,midnight+1)).left,2)
})

test('中断した予約の期限を過ぎれば次を作れる。遅い古い完了は新しい予約に割り込まない',async t=>{
  const me=setup(t)('a'),old=art(midnight-1),next=art(midnight+120000)
  assert.ok(await me.reserve(old))
  assert.equal(await me.reserve(art(midnight+1000)),false)
  assert.equal((await me.list(true,midnight+120000)).busy,false)
  assert.ok(await me.reserve(next))
  assert.equal(await me.finish(old.id,'late'),false)
  assert.ok(await me.finish(next.id,'ok'))
  assert.equal(await me.finish(old.id,'late'),false)
  assert.deepEqual(structuredClone((await me.list(true,midnight+125000)).pictures),[next])
})
