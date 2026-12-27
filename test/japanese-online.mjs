import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const base=process.argv[2]||'http://127.0.0.1:8820/'
const hosted=base.startsWith('https:')
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[]
async function seat(width){
  const p=await browser.newPage({viewport:{width,height:866},locale:'ja-JP',hasTouch:true,isMobile:true})
  p.setDefaultTimeout(hosted?25000:13000)
  p.on('pageerror',e=>errors.push(e.message))
  return p
}
const [a,b]=await Promise.all([seat(414),seat(378)])
const sides=[a,b]
const shot=(p,label)=>p.screenshot({path:'work/'+(hosted?'online-':'room-')+label+'.png',fullPage:true})
const wait=(p,label)=>p.getByText(label,{exact:true}).first().waitFor()
const both=label=>Promise.all(sides.map(p=>wait(p,label)))
const sync=ply=>both(ply+'手')
const point=(p,i)=>p.locator('.cell.enabled[data-idx="'+i+'"]').click()
async function pair(kind,size=9){
  await a.goto(base,{waitUntil:'domcontentloaded'})
  await a.waitForFunction(()=>!!window.banbiyoriBack)
  await a.locator('.game-card.'+kind).click()
  if(kind==='go')await a.getByRole('button',{name:size+'路',exact:true}).click()
  await a.locator('.mode.online').click()
  await a.locator('.invitation .qr').waitFor()
  const room=await a.locator('.room-code b').innerText()
  const invite=a.url()
  assert(!invite.includes('token'))
  assert.equal(new URL(invite).searchParams.get('room'),room)
  if(kind==='go'){
    await b.goto(base,{waitUntil:'domcontentloaded'})
    await b.locator('input[name=code]').fill(room)
    await b.locator('.join-form button').click()
  }else{
    await b.goto(invite,{waitUntil:'domcontentloaded'})
    await b.locator('dialog .join-form button').click()
  }
  await Promise.all([wait(a,'あなたの番'),wait(b,'相手の番')])
  assert.equal(await b.locator('.cell.enabled').count(),0)
  assert.equal(await b.locator('.cell').count(),size*size)
}
async function again(){
  await a.locator('.match-actions .primary').click()
  await wait(b,'相手が再戦を希望しています。')
  await b.locator('.match-actions .primary').click()
  await Promise.all([wait(b,'あなたの番'),wait(a,'相手の番')])
  await sync(0)
}
async function shogi(){
  await pair('shogi')
  assert.equal(await b.locator('.cell').first().getAttribute('data-idx'),'80')
  const moves=[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],['g',13]]
  for(const [k,[from,to,promote]] of moves.entries()){
    const p=sides[k%2]
    await wait(p,'あなたの番')
    if(typeof from==='string')await p.locator('.tray.mine [data-drop='+from+']').click()
    else await point(p,from)
    await point(p,to)
    if(promote)await p.getByRole('button',{name:'成る',exact:true}).click()
    await sync(k+1)
    if(k===2){
      await b.locator('.brand').click()
      await b.locator('dialog .primary').click()
      await b.locator('.resumes button').click()
      await wait(b,'3手')
      assert.equal(await b.locator('[data-idx="16"] .koma.red').count(),1)
      await shot(b,'guest-shogi')
    }
  }
  await both('詰み')
  await Promise.all([wait(a,'あなたの勝ち'),wait(b,'相手の勝ち')])
  await shot(a,'mate')
  await again()
  assert.equal(await a.locator('.cell').first().getAttribute('data-idx'),'80')
  console.log('shogi: promotion, capture, hand drop, checkmate, resume, rotated rematch PASS')
}
async function go(){
  await pair('go')
  for(const [k,i] of [1,0,9,79,2,71,10,78,19,69].entries()){
    await point(sides[k%2],i)
    await sync(k+1)
  }
  await both('取石 1')
  await a.locator('.pass').click();await sync(11)
  await b.locator('.pass').click();await both('地の確認')
  await point(b,69)
  await a.locator('.dead-mark').first().waitFor()
  assert.equal(await a.locator('.dead-mark').count(),3)
  await a.locator('.consent').click()
  await wait(a,'相手の確認を待っています')
  await wait(b,'相手が同意しました。')
  await point(b,69)
  await a.locator('.dead-mark').first().waitFor({state:'detached'})
  assert.equal(await a.locator('.consent').isEnabled(),true)
  await a.locator('.resume-play').click()
  await wait(b,'あなたの番')
  await b.locator('.pass').click();await sync(13)
  await a.locator('.pass').click();await both('地の確認')
  await shot(a,'review')
  await b.locator('.consent').click()
  await wait(a,'相手が同意しました。')
  await a.locator('.consent').click()
  await both('5目半勝ち')
  await Promise.all([wait(a,'相手の勝ち'),wait(b,'あなたの勝ち')])
  await shot(b,'end')
  await again()
  console.log('go: capture, 2 passes, dead group, revision of consent, resume, scoring, rematch PASS')
  await pair('go',13)
  await point(a,84)
  await a.locator('.confirm-point button').click()
  await sync(1)
  await b.locator('.match-actions .row .sub:first-child').click()
  await b.locator('dialog .danger').click()
  await both('投了')
  await again()
  assert.equal(await b.locator('.cell').count(),169)
  console.log('go 13: choice, confirmation and persistence after rematch PASS')
}
try{
  const test=process.argv[3]
  if(!test||test==='shogi')await shogi()
  if(!test||test==='go')await go()
  assert.deepEqual(errors,[])
}catch(e){
  for(const [i,p] of sides.entries()){
    console.log('state',i,(await p.locator('body').innerText({timeout:800}).catch(()=>'-')).slice(0,260))
    await shot(p,'fail-'+i).catch(()=>{})
  }
  console.log(errors)
  throw e
}finally{await browser.close()}
