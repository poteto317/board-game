import test from 'node:test'
import assert from 'node:assert/strict'
import {tagMessage} from '../app/tag/status.ts'

test('罠と交代の足止めは長い方を示し、移動再開とタッチ解禁を区別する',()=>{
  const hud={it:1,tick:200,freeze:30,stuck:0,lock:36}
  const message=(change={},trap='')=>tagMessage({...hud,...change},1,trap)
  assert.equal(message(),'足止め あと1.0秒')
  assert.equal(message({stuck:27},'クモの巣'),'足止め あと1.0秒')
  assert.equal(message({stuck:42},'落とし穴'),'落とし穴 あと1.4秒')
  assert.equal(message({freeze:1}),'足止め あと0.1秒')
  assert.equal(message({freeze:0,lock:6}),'移動OK・タッチ待ち')
  assert.equal(message({freeze:0,lock:0}),'相手にタッチ！')
})
