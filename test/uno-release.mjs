import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {assertNoPublicUnoLeaksInText} from '../scripts/check-public-uno.mjs'

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8')

test('the packaged public offline app excludes uno',async()=>{
  const manifest=await read('android/AndroidManifest.xml')
  const code=Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])
  assert.ok(code>=40,'1.35.0以降の版')
  assertNoPublicUnoLeaksInText(await read('public/offline.html'),'public/offline.html')
  assertNoPublicUnoLeaksInText(await read('public/sw.js'),'public/sw.js')
})
