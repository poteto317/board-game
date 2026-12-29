import {chromium,webkit} from 'playwright-core'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

export const has=flag=>process.argv.includes(flag)
export const wk=has('webkit')
const file=process.argv.find(a=>a.endsWith('.html')&&!a.includes('://'))
export const url=file?pathToFileURL(file).href:process.argv.find(a=>/^https?:/.test(a))||'http://127.0.0.1:8820/'
export const remote=!file&&!['127.0.0.1','localhost'].includes(new URL(url).hostname)
export const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
export const errors=[]
// WebKit's offline emulation cancels even service-worker navigations. Stop
// the local origin itself so the browser can only use the installed cache.
async function offlineWebKit(page){
  const types={'.html':'text/html;charset=utf-8','.js':'application/javascript','.svg':'image/svg+xml',
    '.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json','.txt':'text/plain'}
  const server=createServer(async(req,res)=>{
    const file=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'offline.html'
    const type=types[extname(file)]
    if(/^[a-z0-9-]+[.][a-z]+$/.test(file)&&type)try{
      const body=await readFile('public/'+file)
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'});res.end(body)
      return
    }catch{}
    res.writeHead(404);res.end()
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  try{
    await page.goto('http://127.0.0.1:'+server.address().port+'/')
    await page.waitForFunction(()=>navigator.serviceWorker.controller)
  }finally{
    await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
  }
  await page.reload({waitUntil:'domcontentloaded'})
}
export const memberDevice=(width,height)=>device(width,height,true)
export async function device(width=390,height=844,member=false,engine=browser){
  const onWebKit=engine.browserType().name()==='webkit'
  const ctx=await engine.newContext({viewport:{width,height},isMobile:width<770,hasTouch:width<770,
    locale:'ja-JP',serviceWorkers:has('offline')?'allow':'block'})
  // Windows WebKit blocks file: navigation under its offline flag.
  // Deny actual network traffic while retaining local file access.
  if(file&&onWebKit)await ctx.route(/^https?:/,r=>r.abort())
  else if(file)await ctx.setOffline(true)
  const page=await ctx.newPage()
  if(member)await (await import('./member-book.mjs')).memberBook(page)
  if(file)page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Unexpected network request')})
  if(!remote&&has('shell'))await page.route(url+'**',r=>r.request().resourceType()==='document'?
    r.fulfill({path:'public/offline.html',contentType:'text/html;charset=utf-8'}):r.continue())
  if(onWebKit&&remote)await page.route(url+'**',async route=>route.fulfill({response:await route.fetch()}))
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultNavigationTimeout(50000)
  page.setDefaultTimeout(remote?22000:10500)
  if(onWebKit&&has('offline')&&!file&&!remote)await offlineWebKit(page)
  else{
    await page.goto(url,{waitUntil:'domcontentloaded'})
    if(has('offline')&&!file){
      await page.waitForFunction(()=>navigator.serviceWorker.controller)
      await ctx.setOffline(true)
      const response=await page.reload({waitUntil:'domcontentloaded'})
      assert.ok(response?.fromServiceWorker())
    }
  }
  await page.locator('.game-card').first().waitFor()
  if(member)assert.equal(await page.locator('.player-button.personal').count(),1)
  return page
}
export const button=(p,name)=>p.getByRole('button',{name,exact:true})
export const tap=async(p,name)=>button(p,name).first().click()
export async function bounds(p,tag){
  const tooWide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
  assert.ok(tooWide<2,tag+' has horizontal scroll '+tooWide)
  if(has('shots'))await p.screenshot({animations:'disabled',path:'work/mahjong-'+tag+'.png',fullPage:true})
  assert.deepEqual(errors,[])
}
export async function leave(p){
  await tap(p,'ボードゲーム ホーム')
  await p.locator('dialog').last().getByRole('button',{name:'戻る',exact:true}).click()
  await p.locator('.lobby').waitFor()
}
