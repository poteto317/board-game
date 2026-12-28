import assert from 'node:assert/strict'
import test from 'node:test'
import {albumClient,AlbumSessionError,messageFor,timeoutMessage} from '../lib/jigsaw/client.ts'

test('待ち時間を超えた案内は、絵を作成中か、一覧・閲覧・削除中かを区別する',()=>{
  assert.match(timeoutMessage(true),/作り直す前にマイアルバム/)
  assert.doesNotMatch(timeoutMessage(false),/作り直|生成/)
  assert.match(timeoutMessage(false),/通信|接続/)
  assert.doesNotMatch(messageFor(new Error('private information')),/private/)
})

test('ログイン失効は通常の通信失敗と区別し、HTMLなどの応答でも本人の画面を閉じられる',async t=>{
  const api=albumClient('0123456789',new AbortController().signal)
  let status=401
  t.mock.method(globalThis,'fetch',async()=>new Response('untrusted',{status}))
  await assert.rejects(api.list(),AlbumSessionError)
  status=403
  await assert.rejects(api.remove(crypto.randomUUID()),AlbumSessionError)
  status=503
  await assert.rejects(api.list(),e=>!(e instanceof AlbumSessionError))
})
