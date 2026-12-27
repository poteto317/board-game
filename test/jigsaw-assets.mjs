import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
const source=file=>readFile(new URL('../'+file,import.meta.url),'utf8')
const pictures=['jigsaw-reef.webp','jigsaw-garden.webp','jigsaw-train.webp']
const activity=await source('android/src/jp/banbiyori/game/MainActivity.java')

test('3枚の絵はWebのオフラインキャッシュとAndroidアプリの両方に入る',async()=>{
  const worker=await source('public/sw.js')
  const assets=JSON.parse(worker.match(/,files=(\[.+?\]);/)[1])
  const shell=await source('scripts/shell.mjs')
  const home=await source('public/offline.html')
  const android=await source('android/build.ps1')
  for(const name of pictures){
    assert.ok(assets.includes('/'+name),name+' is missing from the offline cache')
    assert.ok(shell.includes("'/"+name+"'"))
    assert.ok(home.includes('/'+name))
    assert.ok(android.includes("'"+name+"'"))
    assert.ok(activity.includes('case "'+name+'"'))
  }
})

test('Androidは標準の選択画面と固定の外部リンクだけを追加し、ファイルアクセスを広げない',async()=>{
  const manifest=await source('android/AndroidManifest.xml')
  assert.ok(Number(manifest.match(/android:versionCode="(\d+)"/)?.[1])>=25)
  assert.doesNotMatch(manifest,/READ_MEDIA|STORAGE/)
  for(const term of ['setAllowFileAccess(false)','setAllowContentAccess(false)','onShowFileChooser','ACTION_OPEN_DOCUMENT',
    'CATEGORY_OPENABLE','FLAG_GRANT_READ_URI_PERMISSION','"content".equals','openChatGPT()','"https://chatgpt.com/"']){
    assert.ok(activity.includes(term),term)
  }
  assert.doesNotMatch(activity,/ACTION_CREATE_DOCUMENT|takePersistableUriPermission/)
})

test('PC用の生成処理もパズル3枚とローカル画像に対応する',async()=>{
  const pc=await source('scripts/standalone.mjs')
  for(const name of pictures)assert.ok(pc.includes(name))
  assert.ok(pc.includes('img-src data: blob:'))
  assert.ok(pc.includes('standaloneFile'),'standaloneFile must use the release version')
  const {standaloneFile}=await import('../scripts/standalone.mjs')
  const manifest=await source('android/AndroidManifest.xml')
  const version=manifest.match(/android:versionName="([^"]+)"/)[1]
  assert.equal(standaloneFile(manifest),'outputs/board-game-'+version.replaceAll('.','-')+'.html')
  assert.equal(standaloneFile('<manifest android:versionName="2.4.16">'),'outputs/board-game-2-4-16.html')
  assert.throws(()=>standaloneFile('<manifest/>'))
  assert.throws(()=>standaloneFile('<manifest android:versionName="../test">'))
})

test('ヘルプには7ゲームとパズルの入口・進捗の扱いを案内する',async()=>{
  const guide=(await source('app/Guide.tsx')).split('export function Help()')[1]
  for(const text of ['7ゲーム','ホームの「ジグソーパズル」','パズルの進み具合は保存しません']){
    assert.ok(guide.includes(text),'Missing help for '+text)
  }
})
