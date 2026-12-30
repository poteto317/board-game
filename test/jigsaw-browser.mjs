import assert from 'node:assert/strict'
import {browser,device,bounds,button,tap,errors,has,wk} from './mahjong-browser-tools.mjs'
const pictures=['ウミガメの散歩','子猫の花屋さん','さくらの海岸線']
const shot=async(page,name)=>{
  if(has('jigshots'))await page.screenshot({animations:'disabled',path:'work/jigsaw-'+(wk?'wk-':'')+name+'.png'})
}
async function ready(page){
  await page.locator('.jig-mat').waitFor()
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('dialog img')].map(i=>i.decode())))
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('dialog')].flatMap(d=>d.getAnimations().map(a=>a.finished))))
}
async function place(page,how='click',right=true){
  const tile=page.locator('[data-piece]').first()
  const id=Number(await tile.getAttribute('data-piece'))
  const slot=page.locator('[data-slot="'+(right?id:(id+1)%9)+'"]')
  const before=await page.locator('[data-slot]:disabled').count()
  if(how==='drag'){
    await tile.dragTo(slot,{force:true})
  }else if(how==='key'){
    await tile.focus()
    await page.keyboard.press('Enter')
    await slot.focus()
    await page.keyboard.press('Space')
  }else{
    await tile[how]()
    await slot[how]()
  }
  if(right){
    await page.locator('[data-piece="'+id+'"]').waitFor({state:'detached'})
    if(await page.locator('.jig-mat').count())assert.equal(await page.locator('[data-slot]:disabled').count(),before+1)
  }else{
    assert.equal(await tile.getAttribute('aria-pressed'),'true')
    await tile[how]()
    assert.equal(await tile.getAttribute('aria-pressed'),'false')
    assert.equal(await page.locator('[data-slot]:disabled').count(),before)
  }
}
async function interrupt(p){
  const current=p.locator('[data-piece]').first()
  const other=p.locator('[data-piece]').nth(1)
  const drag=p.locator('.jig-drag')
  const center=async item=>{
    const b=await item.boundingBox()
    return [b.x+b.width/2,b.y+b.height/2]
  }
  // A key press while a pointer is held down must not remove its captured button.
  await current.click()
  const held=await current.getAttribute('data-piece')
  await p.mouse.move(...await center(current))
  await p.mouse.down()
  await p.locator('[data-slot="'+held+'"]').focus()
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('[data-slot]:disabled').count(),0,'no placement during pointer press')
  await p.keyboard.press('Escape')
  await p.mouse.up()
  if(await current.getAttribute('aria-pressed')==='true')await current.click()
  for(const event of ['Escape','blur','pointercancel','lostpointercapture','resize']){
    await p.mouse.move(...await center(current))
    await p.mouse.down()
    await p.mouse.move(...await center(p.locator('[data-slot]').nth(4)),{steps:3})
    await drag.waitFor()
    await other.dispatchEvent('pointerdown',{pointerId:99,isPrimary:false,button:0})
    await other.dispatchEvent('pointerup',{pointerId:99,isPrimary:false,button:0})
    await other.dispatchEvent('click',{detail:1})
    assert.equal(await current.getAttribute('aria-pressed'),'true')
    assert.equal(await other.getAttribute('aria-pressed'),'false')
    if(event==='Escape')await p.keyboard.press('Escape')
    else if(event==='blur'||event==='resize')await p.evaluate(name=>window.dispatchEvent(new Event(name)),event)
    else await current.evaluate((el,name)=>{
      const pointerId=Array.from({length:16},(_,i)=>i).find(id=>el.hasPointerCapture(id))
      if(pointerId===undefined)throw Error('missing capture')
      el.dispatchEvent(new PointerEvent(name,{pointerId,isPrimary:true,bubbles:true}))
    },event)
    await drag.waitFor({state:'detached'})
    await p.mouse.up()
    assert.equal(await p.locator('dialog').count(),1)
    assert.equal(await current.getAttribute('aria-pressed'),'false')
    assert.equal(await p.locator('[data-slot]:disabled').count(),0)
  }
  // Multiple mouse buttons share a pointer ID. Some platforms send no
  // pointerup for the first release; the buttons bitmask changes instead.
  for(const leftReleased of [true,false]){
    const id=await current.getAttribute('data-piece')
    await p.mouse.move(...await center(current))
    await p.mouse.down()
    await p.mouse.move(...await center(p.locator('[data-slot="'+id+'"]')),{steps:2})
    await drag.waitFor()
    await current.evaluate((el,leftReleased)=>{
      const pointerId=Array.from({length:16},(_,i)=>i).find(id=>el.hasPointerCapture(id))
      if(pointerId===undefined)throw Error('missing mouse capture')
      const r=document.querySelector('[data-slot="'+el.dataset.piece+'"]').getBoundingClientRect()
      const move=(type,button,buttons,x=r.x+r.width/2,y=r.y+r.height/2)=>el.dispatchEvent(new PointerEvent(type,{
        pointerId,isPrimary:true,pointerType:'mouse',bubbles:true,button,buttons,clientX:x,clientY:y
      }))
      move('pointermove',2,3,0,0)
      if(leftReleased){
        move('pointermove',0,2,0,0)
        move('pointermove',-1,2)
      }
      move('pointerup',2,0)
    },leftReleased)
    await p.mouse.up()
    await drag.waitFor({state:'detached'})
    assert.equal(await p.locator('[data-slot]:disabled').count(),0,'secondary button cannot place a piece')
  }
  await current.click({button:'right'})
  assert.equal(await current.getAttribute('aria-pressed'),'false')
  await current.dragTo(button(p,'見本'))
  assert.equal(await current.getAttribute('aria-pressed'),'true')
  await current.click()
  assert.equal(await current.getAttribute('aria-pressed'),'false')
}

async function checkPixels(p){
  const board=p.locator('.jig-mat')
  const png=(await board.screenshot({animations:'disabled',scale:'css'})).toString('base64')
  const diff=await board.evaluate(async (el,data)=>{
    const photo=el.querySelector('img')
    const snap=new Image()
    snap.src='data:image/png;base64,'+data
    await snap.decode()
    const canvas=document.createElement('canvas')
    canvas.width=snap.width
    canvas.height=snap.height
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    function average(img,index){
      ctx.drawImage(img,0,0,snap.width,snap.height)
      const x=(index%3+.5)*snap.width/3,y=(Math.floor(index/3)+.5)*snap.height/3
      const pixels=ctx.getImageData(x-9,y-9,18,18).data
      const sum=[0,0,0,0]
      pixels.forEach((v,i)=>sum[i%4]+=v)
      return sum.slice(0,3).map(v=>v/(18*18))
    }
    return Array.from(el.querySelectorAll('[data-slot]:disabled')).map(slot=>{
      const index=Number(slot.dataset.slot)
      const a=average(photo,index),b=average(snap,index)
      return Math.max(...a.map((v,i)=>Math.abs(v-b[i])))
    })
  },png)
  assert.equal(diff.length,8)
  assert.ok(diff.every(v=>v<34),'placed images match the original '+diff)
}
async function verify(p,tag){
  await bounds(p,tag)
  const fits=await p.locator('.jigsaw-dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1)
  assert.ok(fits,tag+' dialog width')
}
async function landscape(){
  for(const [w,h,count] of [[844,390,25],[568,320,16]]){
    const p=await device(w,h)
    await tap(p,'ジグソーパズル')
    await tap(p,count+'ピース')
    await tap(p,'はじめる')
    await ready(p)
    await shot(p,'landscape-'+w)
    const scroll=await p.locator('.jig-playing').evaluate(d=>d.scrollHeight-d.clientHeight)
    assert.ok(scroll<=1,w+' landscape play needs '+scroll+'px of scrolling')
    for(let left=count;left>0;left--){
      if(left%4===0&&await p.locator('[aria-label="次のピース"]:enabled').count())await tap(p,'次のピース')
      await place(p,left%5===0?'drag':'click')
    }
    await p.locator('.jig-finished img').waitFor()
    await verify(p,'landscape-'+w)
    console.log(w,h,count,'landscape completion PASS')
    await p.context().close()
  }
}
try{
  if(has('conflict')){
    const p=await device(1366,890)
    await tap(p,'ジグソーパズル')
    await tap(p,'はじめる')
    await ready(p)
    await interrupt(p)
    console.log('Mixed keyboard and pointer PASS')
    await p.context().close()
  }else await landscape()
  for(const [w,h] of has('conflict')?[]:[[390,844],[320,568],[1366,890]]){
    const p=await device(w,h)
    const mobile=w<600
    const name=pictures[w===390?0:w===320?1:2]
    await button(p,'ジグソーパズル').scrollIntoViewIfNeeded()
    await shot(p,'home-'+w)
    await tap(p,'ジグソーパズル')
    const choices=p.locator('.jig-art')
    assert.equal(await choices.count(),3)
    await p.evaluate(()=>Promise.all([...document.querySelectorAll('.jig-art img')].map(i=>i.decode())))
    await p.evaluate(()=>Promise.all([...document.querySelectorAll('dialog')].flatMap(d=>d.getAnimations().map(a=>a.finished))))
    await shot(p,'choose-'+w)
    await verify(p,'choose-'+w)
    await tap(p,name)
    assert.equal(await button(p,name).getAttribute('aria-pressed'),'true')
    assert.equal(await button(p,'9ピース').getAttribute('aria-pressed'),'true')
    await tap(p,'はじめる')
    await ready(p)
    await verify(p,'play-'+w)
    assert.equal(await p.locator('[data-slot]').count(),9)
    assert.equal(await p.locator('[data-piece]').count(),9)
    const ref=button(p,'見本')
    const old=await ref.getAttribute('aria-pressed')
    await ref.click()
    assert.notEqual(await ref.getAttribute('aria-pressed'),old)
    await ref.click()
    await shot(p,'start-'+w)
    if(!mobile)await interrupt(p)
    await place(p,mobile?'tap':'click',false)
    await place(p,'key')
    await place(p,'drag')
    await shot(p,'play-'+w)
    await p.keyboard.press('Escape')
    await tap(p,'続ける')
    assert.equal(await p.locator('[data-slot]:disabled').count(),2)
    for(let i=2;i<8;i++)await place(p,mobile?'tap':'click')
    await checkPixels(p)
    await place(p,mobile?'tap':'click')
    await p.getByText('完成！',{exact:true}).waitFor()
    assert.equal(await p.locator('.jig-finished img').getAttribute('alt'),name)
    await shot(p,'done-'+w)
    await tap(p,'もう一度遊ぶ')
    await ready(p)
    assert.equal(await p.locator('[data-slot]:disabled').count(),0)
    await tap(p,'絵を選び直す')
    await tap(p,'絵を選ぶ')
    await tap(p,'36ピース')
    await tap(p,'はじめる')
    await ready(p)
    assert.equal(await p.locator('[data-slot]').count(),36)
    await verify(p,'36-'+w)
    const keys=async()=>p.locator('[data-piece]').evaluateAll(els=>els.map(e=>e.dataset.piece))
    const all=new Set(await keys())
    for(let j=0;j<3;j++){
      await tap(p,'次のピース')
      for(const k of await keys())all.add(k)
    }
    assert.equal(all.size,36)
    await place(p,mobile?'tap':'drag')
    await shot(p,'many-'+w)
    await tap(p,'閉じる')
    await tap(p,'パズルを終える')
    await p.locator('.jigsaw-dialog').waitFor({state:'detached'})
    await tap(p,'ジグソーパズル')
    assert.equal(await button(p,'9ピース').getAttribute('aria-pressed'),'true')
    await tap(p,'閉じる')
    if(w===390){
      await tap(p,'ヘルプ')
      const guide=await p.locator('dialog .guide').innerText()
      assert.ok(guide.includes((await p.locator('.covers .game-card').count())+'ゲーム'))
      assert.match(guide,/パズルの進み具合は保存しません/)
      await tap(p,'閉じる')
    }
    await tap(p,'リバーシ')
    await p.locator('dialog .cpu-entry').waitFor()
    await tap(p,'閉じる')
    assert.deepEqual(errors,[])
    console.log(w,h,name,'play, mistakes, completion, replay, 36-piece tray and exit PASS')
    await p.context().close()
  }
}finally{await browser.close()}
