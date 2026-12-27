import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {browser,button,tap,device,bounds,errors,has,wk} from './mahjong-browser-tools.mjs'

const reef=await readFile('public/jigsaw-reef.webp')
const input={name:'private-jigsaw-image.webp',mimeType:'image/webp',buffer:reef}
const local='保存した絵'
const shots=async(p,name)=>{
  if(has('jigshots'))await p.screenshot({animations:'disabled',path:'work/jigsaw-'+(wk?'wk-':'')+name+'.png'})
}
try{
  const p=await device(320,568)
  const requests=[]
  p.on('request',r=>{
    if(/^https?:/.test(r.url())&&(!['GET','HEAD'].includes(r.method())||/private-jigsaw|chatgpt\.com|data:image|%2Fwebp/i.test(r.url())))requests.push(r.method())
  })
  await tap(p,'ジグソーパズル')
  const file=p.locator('input[type=file]')
  await tap(p,'ChatGPTで絵を作る')
  const writer=p.locator('.jig-writer')
  assert.equal(await writer.locator('input,textarea:not([readonly]),[contenteditable]').count(),0)
  assert.equal(await writer.locator('[aria-pressed]').count(),9)
  const external=writer.getByRole('link',{name:'ChatGPTを開く',exact:true})
  assert.equal(await external.getAttribute('href'),'https://chatgpt.com/')
  assert.equal(await external.getAttribute('target'),'_blank')
  assert.ok((await external.getAttribute('rel')).includes('noreferrer'))
  await tap(p,'山の鉄道')
  await tap(p,'切り絵')
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async()=>{throw Error('denied')}
  }}))
  await tap(p,'指示をコピー')
  const fallback=writer.locator('textarea[readonly]')
  const prompt=await fallback.inputValue()
  assert.match(prompt,/汽車/)
  assert.match(prompt,/切り絵/)
  await tap(p,'花と子猫')
  assert.equal(await fallback.count(),0)
  await p.evaluate(()=>{navigator.clipboard.writeText=async t=>{window.savedPrompt=t}})
  await tap(p,'指示をコピー')
  await writer.getByText(/コピーしました/).waitFor()
  assert.match(await p.evaluate(()=>window.savedPrompt),/子猫/)
  const visible=async loc=>{
    const b=await loc.boundingBox()
    assert.ok(b.y>=0&&b.y+b.height<=568,'notice is visible')
  }
  await visible(writer.getByRole('status'))
  await bounds(p,'prompt')
  await shots(p,'writer')
  await writer.getByRole('button',{name:'閉じる'}).click()
  assert.equal(await file.getAttribute('accept'),'image/png,image/jpeg,image/webp')
  assert.equal(await file.getAttribute('multiple'),null)
  const picker=p.waitForEvent('filechooser')
  await tap(p,'保存した絵を選ぶ')
  await (await picker).setFiles(input)
  const custom=button(p,local)
  await custom.waitFor()
  const src=await custom.locator('img').getAttribute('src')
  assert.ok(src.startsWith('data:image/jpeg;base64,'))
  assert.equal(await custom.getAttribute('aria-pressed'),'true')
  const verify=async()=>{
    assert.equal(await custom.getAttribute('aria-pressed'),'true')
    assert.ok(await custom.locator('img').getAttribute('src')===src)
    assert.equal(await file.evaluate(el=>el.files.length),0)
  }
  await bounds(p,'custom')
  await shots(p,'extra')
  await file.setInputFiles([])
  await file.dispatchEvent('cancel',{bubbles:true,cancelable:false})
  assert.equal(await custom.count(),1,'file cancellation keeps the puzzle open')
  await verify()
  const notice=p.locator('.jig-import [role=alert]')
  for(const bad of [
    {...input,buffer:Buffer.from('<svg/>')},
    {...input,mimeType:'image/png'},
    {...input,buffer:Buffer.alloc(12*1024*1024+1)},
    {...input,buffer:Buffer.from('524946461600000057454250565038200a0000000000009d012a40006000','hex')}
  ]){
    await file.setInputFiles(bad)
    await p.locator('.jig-import[aria-busy=false]').waitFor()
    assert.equal(await notice.count(),1,'invalid '+bad.mimeType+' '+(bad.buffer.length>10000000?'too big':bad.buffer.length===30?'broken payload':'type'))
    await visible(notice)
    await verify()
  }
  await tap(p,'はじめる')
  await p.locator('.jig-mat img').evaluate(img=>img.decode())
  assert.ok(await p.locator('.jig-mat img').getAttribute('src')===src)
  await tap(p,'絵を選び直す')
  await tap(p,'絵を選ぶ')
  await verify()
  const square=await p.evaluate(async()=>{
    const c=document.createElement('canvas')
    c.width=160
    c.height=80
    const ctx=c.getContext('2d')
    ctx.fillStyle='red'
    ctx.fillRect(0,0,160,80)
    ctx.fillStyle='lime'
    ctx.fillRect(40,0,80,80)
    return c.toDataURL('image/png').split(',')[1]
  })
  const cropped={name:'private-jigsaw.png',mimeType:'image/png',buffer:Buffer.from(square,'base64')}
  await p.evaluate(()=>{
    const original=File.prototype.arrayBuffer
    File.prototype.arrayBuffer=async function(){
      if(this.type==='image/webp')await new Promise(done=>{window.completeRead=done})
      return original.call(this)
    }
  })
  await file.setInputFiles(input)
  await p.waitForFunction(()=>!!window.completeRead)
  await file.setInputFiles(cropped)
  await p.waitForFunction(()=>document.querySelector('.jig-personal img')?.naturalWidth===80)
  const pixels=async()=>custom.locator('img').evaluate(async img=>{
    await img.decode()
    const c=document.createElement('canvas')
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0)
    return [img.naturalWidth,img.naturalHeight,ctx.getImageData(0,20,1,1).data[1]]
  })
  assert.deepEqual(await pixels(),[80,80,255])
  await p.evaluate(()=>window.completeRead())
  await tap(p,'9ピース')
  assert.deepEqual(await pixels(),[80,80,255])
  const jpeg=await custom.locator('img').getAttribute('src')
  await file.setInputFiles({name:'private-jigsaw.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg.split(',')[1],'base64')})
  await p.locator('.jig-import[aria-busy=false]').waitFor()
  assert.equal(await notice.count(),0)
  assert.deepEqual(await pixels(),[80,80,255])
  await file.setInputFiles(input)
  await tap(p,'閉じる')
  await p.evaluate(()=>window.completeRead())
  await tap(p,'ジグソーパズル')
  assert.equal(await custom.count(),0)
  assert.equal(await button(p,'ウミガメの散歩').getAttribute('aria-pressed'),'true')
  assert.ok(await p.evaluate(()=>![JSON.stringify(localStorage),JSON.stringify(sessionStorage)].some(s=>/private-jigsaw|data:image\/jpeg/.test(s))))
  assert.deepEqual(requests,[])
  assert.deepEqual(errors,[])
  console.log('Fixed prompts, clipboard fallback, file validation, local crop, no upload, stale results and teardown PASS')
}finally{await browser.close()}
