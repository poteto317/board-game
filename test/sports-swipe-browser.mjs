import assert from 'node:assert/strict'
import {fixture,button,wk} from './speed-browser-tools.mjs'

const f=await fixture()
const games=[
  {name:'billiards',surface:'.bl-table',ball:'.bl-ball[data-ball="0"]',result:'.bl-play .mm-score',button:'打つ'},
  {name:'bowling',surface:'.bw-lane',ball:'.bw-ball',result:'.bw-play .bw-card',button:'投げる'}
]

async function open(game,width=390,height=844,shared=false){
  const p=await f.device(null,width,height)
  await p.locator('.game-card.'+game.name).click()
  await p.locator('.modes.'+game.name).getByText(shared?'1台で遊ぶ':'ひとりで遊ぶ',{exact:true}).click()
  if(shared&&game.name==='bowling'){
    await button(p,'2人').click()
    await button(p,'ゲーム開始').click()
  }
  const rect=await p.locator(game.ball).boundingBox()
  const x=rect.x+rect.width/2,y=rect.y+rect.height/2
  const score=()=>p.locator(game.result).innerText()
  const power=()=>p.getByRole('slider',{name:'強さ'}).inputValue()
  const surface=p.locator(game.surface)
  const send=async(type,props={})=>surface.dispatchEvent(type,{pointerType:'mouse',pointerId:1,isPrimary:true,button:0,...props})
  return {p,x,y,score,power,surface,send,fire:button(p,game.button)}
}

async function desktop(game){
  const {p,x,y,score,power,fire,surface,send}=await open(game,1280,720)
  const before=await score(),level=await power()
  const move=d=>game.name==='billiards'?p.mouse.move(x+d,y):p.mouse.move(x,y-d)
  const press=async()=>{
    await move(0)
    await p.mouse.down()
    assert.ok(await fire.isDisabled())
    await p.keyboard.press('Enter')
    await move(105)
    await p.locator('.mm-status').filter({hasText:'離す'}).waitFor({timeout:2500})
    assert.notEqual(await power(),level)
  }
  async function release(){
    await p.mouse.up()
    // Blur, resize and capture loss can commit their canceled preview on
    // the next render. Compare values only after the controls are restored.
    await p.locator('dialog.mm-game .primary:enabled').waitFor({timeout:2500})
    assert.equal(await score(),before)
    assert.equal(await power(),level)
  }
  await press()
  await send('pointercancel',{pointerId:73})
  await send('pointerup',{pointerId:73,clientX:x+100,clientY:y-100})
  assert.ok(await fire.isDisabled())
  await move(0)
  await release()

  for(const cancel of [
    ()=>p.keyboard.press('Escape'),
    ()=>p.evaluate(()=>window.dispatchEvent(new Event('blur'))),
    ()=>p.evaluate(()=>window.dispatchEvent(new Event('resize'))),
    ()=>send('pointercancel'),
    ()=>surface.evaluate(svg=>svg.releasePointerCapture(1)).then(()=>move(115)),
    ()=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange'))),
    async()=>{
      await p.locator('dialog.mm-game [aria-label="遊び方"]').evaluate(el=>el.click())
      await button(p,'戻る').evaluate(el=>el.click())
    }
  ]){
    await press()
    await cancel()
    await move(160)
    await release()
  }
  for(const primaryFirst of [true,false]){
    await press()
    await p.mouse.down({button:'right'})
    if(primaryFirst)await p.mouse.up()
    await p.mouse.up({button:'right'})
    if(!primaryFirst)await p.mouse.up()
    await p.locator('dialog.mm-game .primary:enabled').waitFor({timeout:2500})
    assert.equal(await score(),before)
    assert.equal(await power(),level)
  }
  await press()
  await move(205)
  await p.mouse.up()
  assert.notEqual(await score(),before)
  await p.close()
}

// Chrome may still send a click for a press that crossed a disabled period.
// A swipe must never lend that press to the next shot, in either input order.
async function overlappingButton(game,mouseFirst,cancel=false){
  const {p,x,y,score,fire}=await open(game,390,844,true)
  const session=await p.context().newCDPSession(p)
  const send=(type,dy)=>session.send('Input.dispatchTouchEvent',{
    type,touchPoints:dy===undefined?[]:[{id:1,x,y:y-dy}]
  })
  const box=await fire.boundingBox()
  const press=async()=>{
    await p.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await p.mouse.down()
  }
  const initial=await score()
  if(mouseFirst)await press()
  await send('touchStart',0)
  await send('touchMove',53)
  await p.locator('.shot-status.ready').waitFor()
  assert.ok(await fire.isDisabled())
  if(!mouseFirst)await press()
  await send(cancel?'touchCancel':'touchEnd')
  await p.locator('dialog.mm-game .primary:enabled').waitFor()
  const afterSwipe=await score()
  if(cancel)assert.equal(afterSwipe,initial)
  else assert.notEqual(afterSwipe,initial)
  const ball=()=>p.locator(game.ball).getAttribute('transform')
  const position=await ball()
  await p.mouse.up()
  const order=cancel?'canceled swipe':mouseFirst?'mouse first':'touch first'
  assert.equal(await score(),afterSwipe,game.name+' extra turn: '+order)
  assert.equal(await ball(),position,game.name+' extra shot: '+order)
  // A short, fast swipe must not swallow the next intentional button tap.
  await fire.tap()
  assert.notDeepEqual([await score(),await ball()],[afterSwipe,position],game.name+' missing tap: '+order)
  await p.close()
}

async function buttonAlternatives(game){
  const {p,score,fire}=await open(game)
  for(const activate of [()=>fire.tap(),()=>fire.press('Space'),()=>fire.evaluate(el=>el.click()),()=>fire.click()]){
    const before=await score()
    await activate()
    assert.notEqual(await score(),before)
  }
  await p.close()
}

async function touch(game){
  const {p,x,y,score,power,fire}=await open(game)
  const before=await score(),level=await power()
  const scroll=await p.evaluate(()=>window.scrollY)
  const session=await p.context().newCDPSession(p)
  const point=(yOffset,id=1)=>({id,x,y:y-yOffset})
  const send=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
  await send('touchStart',point(0))
  await send('touchMove',point(78))
  await p.locator('.mm-status').filter({hasText:'離す'}).waitFor()
  const weak=Number(await power())
  // A separate mouse on a touch device must not cancel the finger's swipe.
  // Another button on a mouse-owned gesture is covered in desktop().
  await p.mouse.move(x+30,y-80)
  await p.mouse.click(x+30,y-80,{button:'right'})
  assert.ok(await fire.isDisabled(),'the finger keeps its gesture across an unrelated right click')
  assert.equal(Number(await power()),weak)
  await send('touchCancel')
  await p.locator('dialog.mm-game .primary:enabled').waitFor()
  assert.equal(await score(),before)
  assert.equal(await power(),level)

  assert.equal(await p.evaluate(()=>window.scrollY),scroll)
  // A rotation invalidates the original screen-to-table transform. Do not
  // apply an old touchend to the rotated surface or the next turn.
  await send('touchStart',point(0))
  await send('touchMove',point(110))
  await p.locator('.shot-status.ready').waitFor()
  await p.setViewportSize({width:844,height:390})
  await p.locator('dialog.mm-game .primary:enabled').waitFor()
  await send('touchEnd')
  await p.setViewportSize({width:390,height:844})
  await p.waitForFunction(()=>document.querySelector('dialog.mm-game').clientWidth===390)
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
  assert.equal(await score(),before)
  assert.equal(await power(),level)
  // Rotation itself can reflow the lobby behind the dialog. Check scrolling
  // across the strokes made in the restored viewport.
  const restoredScroll=await p.evaluate(()=>window.scrollY)
  await send('touchStart',point(0))
  await send('touchMove',point(135))
  await send('touchStart',point(135),point(270,2))
  await send('touchEnd',point(270,2))
  assert.equal(await score(),before)
  assert.ok(await fire.isDisabled())
  assert.ok(Number(await power())>weak)
  await send('touchEnd')
  assert.notEqual(await score(),before)
  // Continue from empty space, away from the ball. Finish all ten frames
  // using only native touch events, including extra throws in the tenth.
  if(game.name==='bowling'){
    const summary=p.locator('.mm-summary')
    for(let n=1;n<21&&!await summary.count();n++){
      await send('touchStart',point(70))
      await send('touchMove',point(238))
      await send('touchEnd')
    }
    await summary.getByRole('heading').filter({hasText:/^\d+点$/}).waitFor()
    assert.notEqual(await summary.locator('.bw-total td').last().innerText(),'')
  }else{
    const first=await score()
    await send('touchStart',point(90))
    await send('touchMove',point(185))
    await send('touchEnd')
    assert.notEqual(await score(),first)
    assert.match(await score(),/打数\s+2/)
  }
  assert.equal(await p.evaluate(()=>window.scrollY),restoredScroll)
  await p.close()
}

try{
  for(const game of games){
    await desktop(game)
    await buttonAlternatives(game)
    if(!wk){
      for(const mouseFirst of [false,true])await overlappingButton(game,mouseFirst)
      await overlappingButton(game,true,true)
      await touch(game)
    }
    console.log(game.name+' swipe input: ok'+(wk?' (webkit)':''))
  }
}finally{await f.close()}
