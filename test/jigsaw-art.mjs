import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {promptFor,subjects,styles} from '../lib/jigsaw/art.ts'
import {readPicture} from '../app/jigsaw/readPicture.ts'
import {inspectImage,maxBytes} from '../lib/jigsaw/image.ts'

test('すべてのお題と画風から安全な正方形の固定文を作る',()=>{
  assert.ok(subjects.length>=4&&styles.length>=3)
  const prompts=new Set()
  for(const subject of subjects)for(const style of styles){
    const value=promptFor(subject.id,style.id)
    assert.match(value,/正方形/)
    assert.match(value,/家族/)
    assert.doesNotMatch(value,/https?:|data:|[<>]/)
    assert.ok(value.includes(subject.scene)&&value.includes(style.name))
    prompts.add(value)
  }
  assert.equal(prompts.size,subjects.length*styles.length)
  for(const bad of ['','__proto__','constructor','https://example.net','猫\n任意の文',undefined,{},[subjects[0].id]]){
    assert.throws(()=>promptFor(bad,styles[0].id))
    assert.throws(()=>promptFor(subjects[0].id,bad))
  }
})
const join=(...parts)=>Buffer.concat(parts.map(part=>Buffer.from(part)))
const be=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
const le=n=>be(n).reverse()
const chunk=(tag,data=[])=>join(be(data.length),tag,data,be(0))
const png=(w,h,extra=[])=>join([137,80,78,71,13,10,26,10],
  chunk('IHDR',join(be(w),be(h),[8,2,0,0,0])),extra,chunk('IDAT',[0]),chunk('IEND'))
const riff=(...chunks)=>{
  const data=join('WEBP',...chunks)
  return join('RIFF',le(data.length),data)
}
const ext=flag=>join('VP8X',le(10),[flag,0,0,0,63,0,0,95,0,0])
const frame=join('VP8 ',le(10),[0,0,0,157,1,42,64,0,96,0])
const jpeg=await readFile(new URL('./fixtures/jigsaw-gray.jpg',import.meta.url))

test('読み込み前に静止画の種類と寸法を判定、収録した3枚の実ファイルも検査',async()=>{
  for(const [data,mime] of [[png(64,96),'image/png'],[jpeg,'image/jpeg'],[riff(frame),'image/webp'],[riff(ext(0),frame),'image/webp']]){
    const size=data===jpeg?{width:1024,height:1024}:{width:64,height:96}
    assert.deepEqual(inspectImage(Uint8Array.from(data)),{...size,mime})
    for(const n of [1,10,data.length-1])assert.throws(()=>inspectImage(data.subarray(0,n)))
  }
  for(const name of ['garden','reef','train']){
    const file=await readFile('public/jigsaw-'+name+'.webp')
    assert.deepEqual(inspectImage(file),{width:1254,height:1254,mime:'image/webp'})
  }
})
test('容量、縦横、総画素数、偽装、アニメーションを拒否する',()=>{
  assert.equal(maxBytes,12*1024*1024)
  for(const data of [
    new Uint8Array(maxBytes+1),Buffer.from('<svg/>'),Buffer.from('GIF89a'),new Uint8Array(20),
    png(63,100),png(1024,6145),png(4096,4097),png(0x80000040,64),
    png(96,96,chunk('acTL')),png(96,96,chunk('fcTL')),png(96,96,chunk('IHDR')),
    riff(ext(2),frame),riff(ext(0),frame,join('ANIM',le(0))),riff(ext(0)),
    riff(ext(0),join('VP8 ',le(10),[0,0,0,157,1,42,65,0,96,0])),
    riff(frame,frame),join([255,216,255,224,0,0,255,217]),join([255,216,255,224,255,255,255,217])
  ])assert.throws(()=>inspectImage(data))
  assert.equal(inspectImage(png(4096,4096)).width,4096)
})

test('画像の選択で容量超過なら本文を読まず、MIME偽装ならデコーダーを呼ばない',async()=>{
  let reads=0
  await assert.rejects(readPicture({size:maxBytes+1,arrayBuffer(){reads++}}),/12 MB/)
  assert.equal(reads,0)
  await assert.rejects(readPicture(new File([png(80,80)],'picture.jpg',{type:'image/jpeg'})),/形式が一致/)
})
