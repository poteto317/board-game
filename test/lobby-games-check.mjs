import test from 'node:test'
import assert from 'node:assert/strict'
import {checkGameNames,lobbyGames as names} from './lobby-games.mjs'

test('ホーム一覧は並び順を問わず、重複・欠落・想定外の表紙を検出する',()=>{
  checkGameNames(names.toReversed())
  assert.throws(()=>checkGameNames(names.slice(1)),assert.AssertionError)
  assert.throws(()=>checkGameNames([...names,'追加']),assert.AssertionError)
  assert.throws(()=>checkGameNames([...names.slice(1),names[1]]),assert.AssertionError)
})
