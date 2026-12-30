import assert from 'node:assert/strict'
import path from 'node:path'
import test from 'node:test'
import {build} from 'esbuild'
import {loadConfigFromFile} from 'vite'
import {findPublicUnoLeaks} from '../scripts/check-public-uno.mjs'
import {isPrivateUnoModule,unoModuleGuard} from '../scripts/uno-alias.mjs'

test('minified output quotes strings with backticks too',()=>{
  for(const text of ['{kind:`uno`}','{uno:`UNO`}','{"kind":"uno"}',"{uno:'UNO'}",'className:`game-card uno`','className:`cover uno`']){
    assert.notDeepEqual(findPublicUnoLeaks(text),[],text)
  }
  assert.deepEqual(findPublicUnoLeaks('e===`uno`||{kind:`memory`}'),[])
})

test('only the disabled stand-ins and the flag may enter a public bundle',async()=>{
  for(const id of ['app/uno/Art.tsx','app/uno/uno.css','lib/uno/cards.ts','lib/uno/clientBridge.ts?v=1']){
    assert.ok(isPrivateUnoModule(path.resolve(id)),id)
  }
  for(const id of ['app/uno/uiBridge.disabled.tsx','lib/uno/clientBridge.disabled.ts','lib/uno/enabled.ts','lib/uno/exclusion.ts','lib/unofficial.ts','app/memory/Art.tsx']){
    assert.ok(!isPrivateUnoModule(path.resolve(id)),id)
  }
  // A direct import that bypasses the bridges fails the build.
  await assert.rejects(build({
    stdin:{contents:"import {UnoArt} from './app/uno/Art';console.log(UnoArt)",resolveDir:process.cwd(),loader:'ts'},
    bundle:true,write:false,logLevel:'silent',jsx:'automatic',plugins:[unoModuleGuard.esbuild]
  }),/must not be part of a public build/)
})

test('a public web build stays without UNO even when the flag is set',async()=>{
  const before=process.env.BANBIYORI_ENABLE_UNO
  process.env.BANBIYORI_ENABLE_UNO='1'
  try{
    const {config}=await loadConfigFromFile({command:'build',mode:'production'},path.resolve('vite.config.ts'))
    assert.equal(config.define.__BANBIYORI_ENABLE_UNO__,'false')
    const names=config.plugins.flat(5).map(p=>p?.name)
    assert.ok(names.includes('banbiyori-disable-uno'))
    assert.ok(names.includes(unoModuleGuard.vite.name))
  }finally{
    if(before===undefined)delete process.env.BANBIYORI_ENABLE_UNO
    else process.env.BANBIYORI_ENABLE_UNO=before
  }
})
