import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')

test('the packaged offline app includes billiards',async()=>{
  const manifest=await read('android/AndroidManifest.xml')
  const code=Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])
  assert.ok(code>=38,'ビリヤードを含む版')
  // The minifier writes non-ASCII text as \u escapes.
  const offline=(await read('public/offline.html')).replace(/\\u([\da-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  assert.ok((await read('public/sw.js')).includes("billiards:'ビリヤード'"))
  for(const marker of ['ビリヤード','bl-table','bl-ball','bl-controls','banbiyori-billiards-v1-']){
    assert.ok(offline.includes(marker),marker)
  }
})
