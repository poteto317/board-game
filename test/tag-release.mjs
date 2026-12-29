import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {standaloneFile} from '../scripts/standalone.mjs'

const read=f=>readFileSync(f,'utf8')
const manifest=read('android/AndroidManifest.xml')
const html=read('public/offline.html'),worker=read('public/sw.js')

test('鬼ごっこを含むAndroidとPC版の版番号',()=>{
  const code=Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])
  assert.ok(code>=34,'鬼ごっこは34から')
  if(code===34)assert.equal(standaloneFile(manifest),'outputs/board-game-1-30-0.html')
})

test('配布シェルにキャラ・マップ・ダッシュ・待機室・招待と成績が揃う',()=>{
  for(const token of ['tag-arena','tg-actor','tg-map','tg-boost','tg-stick','tg-wait',
    'tg-share','tg-invite-friend','tg-ready','tg-finish','banbiyori-tag-v1-']){
    assert.ok(html.includes(token),token+' がありません')
  }
  const id=html.match(/<div id="root" data-bundle="([a-f0-9]{16})">/)?.[1]
  assert.ok(id)
  const plain=html.replace(' data-bundle="'+id+'"','')
  assert.equal(id,createHash('sha256').update(plain).digest('hex').slice(0,16))
  assert.ok(worker.includes('const bundleId="'+id+'"'))
  assert.ok(worker.endsWith(read('scripts/service-worker.js')))
})

test('オフラインキャッシュの識別子が配布する全ファイルの内容と一致する',()=>{
  const [,cache,list]=worker.match(/const cache="banbiyori-shell-([a-f0-9]{16})",files=(\[.*?\]);/)??[]
  assert.ok(cache)
  const hash=createHash('sha256')
  for(const path of JSON.parse(list)){
    assert.match(path,/^\/[a-z0-9.-]+$/)
    hash.update(readFileSync('public'+path))
  }
  hash.update(read('scripts/service-worker.js'))
  assert.equal(cache,hash.digest('hex').slice(0,16))
})
