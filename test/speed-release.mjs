import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {standaloneFile} from '../scripts/standalone.mjs'

const read=file=>readFileSync(file,'utf8')
const manifest=read('android/AndroidManifest.xml')
const shell=read('public/offline.html').replace(/\\u([\da-f]{4})/gi,(_,code)=>String.fromCharCode(parseInt(code,16)))

test('スピードを1.31.0からAndroid版とPC単体版に収録する',()=>{
  const code=Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])
  assert.ok(code>=35,'スピードは35から')
  if(code===35)assert.equal(standaloneFile(manifest),'outputs/board-game-1-31-0.html')
})

test('ボードゲームの配布用画面にスピードの札、対面操作、練習、オンラインと記録がある',()=>{
  for(const name of ['<title>ボードゲーム</title>','スピード','sp-card','sp-pile','data-for','sp-lesson',
    'sp-advance','sp-ready','sp-online','sp-result','banbiyori-speed-v1-']){
    assert.ok(shell.includes(name),name+' がありません')
  }
})

test('スピードへの招待を通知するワーカーも更新済み',()=>{
  const worker=read('public/sw.js')
  assert.ok(worker.includes("speed:'スピード'"))
  assert.ok(worker.endsWith(read('scripts/service-worker.js')))
})
