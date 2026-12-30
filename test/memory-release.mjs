import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {standaloneFile} from '../scripts/standalone.mjs'

const read=name=>readFileSync(name,'utf8')
test('神経衰弱はAndroid・PC・オフライン用の共通画面と招待通知に含まれる',()=>{
  const manifest=read('android/AndroidManifest.xml')
  const code=Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])
  assert.ok(read('README.md').includes(standaloneFile(manifest)),'the documented download matches the build')
  assert.ok(code>=37)
  if(code===37)assert.equal(standaloneFile(manifest),'outputs/board-game-1-32-0.html')
  const shell=read('public/offline.html').replace(/\\u([\da-f]{4})/gi,(_,code)=>String.fromCharCode(parseInt(code,16)))
  for(const marker of ['神経衰弱','mm-grid','mm-slot','mm-status','mm-summary','banbiyori-memory-v1-']){
    assert.ok(shell.includes(marker),marker)
  }
  const worker=read('public/sw.js')
  assert.ok(worker.includes("memory:'神経衰弱'"))
  assert.ok(worker.endsWith(read('scripts/service-worker.js')))
})
