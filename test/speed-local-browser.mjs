// node --experimental-strip-types test/speed-local-browser.mjs [webkit]
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright-core'
import {build} from 'esbuild'
import {mkdir} from 'node:fs/promises'

const app=await build({
  stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
    import {createRoot} from 'react-dom/client'
    import {useState} from 'react'
    import {Speed} from './app/speed/Speed'
    import {Field} from './app/speed/Field'
    import {position} from './test/speed-fixture.mjs'
    import {place} from './lib/speed/match'
    import './app/globals.css'
    window.effects=0
    const sound=window.sound={enabled:false,toggle(){this.enabled=!this.enabled},tap(){window.effects++}}
    function Table(){
      const [m,set]=useState(()=>position([5,9,13,17],[4,24,20,40],[0,8],[25]))
      const put=(s,p)=>{
        const error=place(m,s,p,0)
        if(!error)set(structuredClone(m))
        return error
      }
      return <div className="sp-desk"><Field board={m} seat={0} duo sound={sound} onPlay={put}/></div>
    }
    const root=createRoot(document.getElementById('root'))
    const noop=()=>{}
    root.render(location.hash==='#table'?<Table/>:<Speed initial="speed" sound={sound}
      create={noop} join={noop} invite={noop} busy={false} error="" close={noop} blocked={false}/>)
  `},bundle:true,jsx:'automatic',platform:'browser',minify:true,write:false,outfile:'app.js',
  define:{'process.env.NODE_ENV':'"production"'}
})
const file=ext=>app.outputFiles.find(f=>f.path.endsWith(ext)).text
const html='<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><style>'+file('.css')+'</style><div id="root"></div><script>'+file('.js').replaceAll('</script','<\\/script')+'</script></html>'
const wk=process.argv.includes('webkit')
const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})
  page.setDefaultTimeout(4800)
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('http://speed.test/**',r=>r.fulfill({body:html,contentType:'text/html'}))
  const rack=(s,i)=>page.locator('[data-seat="'+s+'"] [data-slot="'+i+'"]')
  const pile=(i,s=0)=>page.locator('[data-pile="'+i+'"] [data-for="'+s+'"]')
  const tops=()=>page.locator('[data-pile]').evaluateAll(els=>els.map(e=>Number(e.dataset.card)))
  const btn=name=>page.getByRole('button',{name,exact:true})
  const chosen=async el=>(await el.getAttribute('aria-pressed'))==='true'
  const point=async el=>{
    const b=await el.boundingBox()
    return {x:b.x+b.width/2,y:b.y+b.height/2}
  }
  async function at(fn,el){const {x,y}=await point(el);await fn(x,y)}
  const reload=async()=>{
    await page.goto('http://speed.test/fixture#table')
    await page.reload()
    await rack(0,0).waitFor()
  }
  await reload()
  const first=rack(0,0)
  await first.tap()
  assert.ok(await chosen(first))
  assert.deepEqual(await tops(),[0,8])
  await rack(0,1).tap()
  assert.ok(!(await chosen(first))&&await chosen(rack(0,1)))
  await rack(0,1).tap()
  assert.ok(!await chosen(rack(0,1)))
  await rack(0,3).click()
  await pile(1).click()
  assert.deepEqual(await tops(),[0,8])
  assert.match(await page.locator('[data-seat="0"]').innerText(),/数字|つなが/)
  assert.equal(await page.evaluate(()=>window.effects),0,'muted selection and misplaced card')
  await page.evaluate(()=>window.sound.toggle())
  await first.dragTo(pile(1))
  assert.deepEqual(await tops(),[0,5])
  assert.equal(await page.evaluate(()=>window.effects),1,'audible play')
  await reload()
  await first.focus()
  // Holding Enter while using an arrow must not pick the newly drawn
  // card in the same focused slot without a fresh press.
  await page.keyboard.down('Enter')
  await page.keyboard.press('ArrowLeft')
  assert.equal(await first.getAttribute('data-card'),'25')
  await page.keyboard.down('Enter')
  await page.keyboard.up('Enter')
  assert.ok(!await chosen(first),'held Enter must not select the replacement card')
  await reload()
  await first.focus()
  await page.keyboard.press('Enter')
  assert.ok(await chosen(first))
  await page.keyboard.press('Tab')
  await page.keyboard.press('ArrowLeft')
  assert.deepEqual(await tops(),[5,8])
  await reload()
  await page.keyboard.press('q')
  await page.keyboard.press('d')
  assert.deepEqual(await tops(),[0,4])
  await reload()
  const move=el=>at((x,y)=>page.mouse.move(x,y,{steps:5}),el)
  await move(first)
  await page.mouse.down()
  await page.mouse.move(2,2)
  await page.mouse.up()
  assert.deepEqual(await tops(),[0,8])
  for(const firstUp of ['left','right']){
    await move(first)
    await page.mouse.down()
    await move(pile(0))
    await page.mouse.down({button:'right'})
    await page.mouse.up({button:firstUp})
    await page.mouse.up({button:firstUp==='left'?'right':'left'})
    assert.deepEqual(await tops(),[0,8])
  }
  await move(first)
  await page.mouse.down()
  await move(pile(0))
  await first.dispatchEvent('pointercancel',{pointerId:1,pointerType:'mouse'})
  await page.mouse.up()
  assert.deepEqual(await tops(),[0,8])
  if(!wk){
    const session=await page.context().newCDPSession(page)
    const touch=async(type,els)=>session.send('Input.dispatchTouchEvent',{type,
      touchPoints:await Promise.all(els.map(async(el,id)=>({id,...await point(el)})))})
    await touch('touchStart',[first,rack(1,0)])
    await touch('touchMove',[pile(0),pile(1,1)])
    await touch('touchEnd',[])
    assert.deepEqual(await tops(),[5,4])
  }
  console.log('Manual selection, invalid drop, keyboard, pointer cancellation and touch OK')
  await page.goto('http://speed.test/')
  const shot=async name=>{
    if(!process.argv.includes('capture'))return
    await mkdir('work/speed-qa',{recursive:true})
    await page.screenshot({path:'work/speed-qa/'+name+'.png'})
  }
  await btn('チュートリアル').waitFor()
  await shot('menu')
  await btn('チュートリアル').click()
  for(let i=0;i<4;i++){
    await shot('learn'+i)
    const before=await tops()
    if(i>=2){
      await first.tap()
      await pile(1).tap()
      assert.deepEqual(await tops(),before)
      assert.ok(!await btn(i===3?'練習を終える':'次へ').isEnabled())
    }
    await first.tap()
    await pile(0).tap()
    if(i===3)await btn('練習を終える').click()
    else await btn('次へ').click()
  }
  await page.getByText('CPUと対戦',{exact:true}).click()
  assert.equal(await page.locator('.levels button').count(),3)
  await page.getByText('やさしい',{exact:true}).first().click()
  await btn('試合開始').click()
  await page.locator('.sp-count').waitFor()
  await shot('count')
  await btn('一時停止').click()
  await page.keyboard.press('1')
  assert.equal(await page.locator('.sp-field [aria-pressed=true]').count(),0)
  await btn('再開').click()
  await page.locator('.sp-count').waitFor({state:'hidden'})
  await page.waitForSelector('.sp-field [data-card]')
  await shot('cpu')
  await page.waitForTimeout(2500)
  assert.equal(await page.evaluate(()=>window.effects),0,'muted lesson and CPU')
  await btn('一時停止').click()
  const paused=await tops()
  await page.waitForTimeout(2150)
  assert.deepEqual(await tops(),paused)
  await btn('再開').click()
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))})
  await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))})
  await btn('再開').click()
  await btn('一時停止').click()
  await btn('対戦方法に戻る').click()
  await page.getByText('1台で遊ぶ',{exact:true}).click()
  await btn('試合開始').click()
  await first.waitFor()
  await shot('duo')
  const winner=await page.evaluate(async()=>{
    for(let n=0;n<650;n++){
      if(document.querySelector('.sp-end'))return document.querySelector('.sp-end').innerText
      const piles=Array.from(document.querySelectorAll('[data-pile]'))
      let found=false
      for(const el of document.querySelectorAll('[data-slot][data-card]:not(:disabled)')){
        const seat=Number(el.closest('[data-seat]').dataset.seat)
        const stuck=document.querySelector('.sp-field').dataset.stuck==='true'
        const target=piles.find((p,i)=>{
          const d=Math.abs(Math.floor(Number(el.dataset.card)/4)-Math.floor(Number(p.dataset.card)/4))
          return stuck?i===seat:d===1||d===12
        })
        if(!target)continue
        el.click()
        await new Promise(r=>requestAnimationFrame(r))
        target.querySelector('[data-for="'+seat+'"]').click()
        found=true
        break
      }
      await new Promise(r=>setTimeout(r,found?24:80))
    }
  })
  assert.match(winner,/勝ち|引き分け/)
  await shot('end')
  assert.equal(await page.evaluate(()=>window.effects),0,'muted game and re-deals')
  await btn('もう一度').click()
  assert.ok(await page.locator('.sp-count').isVisible())
  assert.deepEqual(errors,[])
  console.log('Lesson, pause, visibility, finish and replay OK')
}finally{await browser.close()}
