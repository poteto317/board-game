import {chromium,webkit} from 'playwright-core'
import {build} from 'esbuild'
import {storage} from './room-db.mjs'
import {playerApi} from '../lib/player/api.ts'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomApi} from '../lib/rooms.ts'
import {readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {resolveDisabledUnoBridge,unoModuleGuard} from '../scripts/uno-alias.mjs'

export const origin='https://board.example'
export const wk=process.argv.includes('webkit')
export const button=(p,name)=>p.getByRole('button',{name,exact:true})
export const speed=p=>p.locator('.game-card.speed')
export const choice=(p,name)=>p.locator('.modes.speed').getByText(name,{exact:true})
export const tops=p=>p.locator('[data-pile]').evaluateAll(els=>els.map(el=>Number(el.dataset.card)))
export const screenshot=(p,name)=>process.argv.includes('capture')?p.screenshot({path:'work/speed-qa/'+name+'.png'}):Promise.resolve()

async function buildApp(includeUno=false){
  const uno=includeUno===true
  const plugins=uno?[]:[{
    name:'banbiyori-disable-uno',
    setup(b){
      b.onResolve({filter:/.*/},args=>{
        const mapped=resolveDisabledUnoBridge(args.path,args.importer)
        return mapped?{path:mapped}:null
      })
    }
  },unoModuleGuard.esbuild]
  const app=await build({
    stdin:{loader:'tsx',resolveDir:process.cwd(),contents:`
      import {createRoot} from 'react-dom/client'
      import BoardApp from './app/BoardApp'
      import './app/globals.css'
      createRoot(document.getElementById('root')).render(<BoardApp/>)
    `},bundle:true,jsx:'automatic',platform:'browser',minify:true,write:false,outfile:'app.js',
    define:{'process.env.NODE_ENV':'"production"','__BANBIYORI_ENABLE_UNO__':JSON.stringify(uno)},
    plugins
  })
  const file=ext=>app.outputFiles.find(f=>f.path.endsWith(ext)).text
  return '<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1"><meta charset="utf-8"><style>'+file('.css')+'</style><div id="root"></div><script>'+file('.js').replaceAll('</script','<\\/script')+'</script></html>'
}

// Windows Chrome can stay alive indefinitely after its last context closes.
// Own just this ephemeral browser, with a loopback-only random endpoint, so
// we can finish cleanup even if Chrome ignores the normal shutdown request.
export async function testBrowser(){
  if(wk||process.platform!=='win32'){
    const browser=wk?await webkit.launch():await chromium.launch({channel:'chrome'})
    return {browser,stop:()=>browser.close()}
  }
  const server=await chromium.launchServer({channel:'chrome',host:'127.0.0.1',port:0})
  try{
    const browser=await chromium.connect(server.wsEndpoint())
    async function stop(){
      let timer,killTimer
      try{
        const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(false),12000);timer.unref?.()})
        const done=browser.close().then(()=>server.close()).then(()=>true,()=>false)
        if(!await Promise.race([done,timeout])){
          const killTimeout=new Promise(resolve=>{killTimer=setTimeout(()=>resolve(false),5000);killTimer.unref?.()})
          if(!await Promise.race([server.kill().then(()=>true,()=>false),killTimeout])){
            const proc=server.process()
            if(proc?.pid){
              try{execFileSync('taskkill',['/PID',String(proc.pid),'/T','/F'],{stdio:'ignore',timeout:5000,windowsHide:true})}catch{}
              try{process.kill(proc.pid,'SIGKILL')}catch{}
            }
            for(const s of proc?.stdio??[])s?.destroy?.()
            proc?.unref?.()
          }
        }
      }finally{clearTimeout(timer);clearTimeout(killTimer)}
    }
    return {browser,stop}
  }catch(e){
    await server.kill()
    throw e
  }
}

export async function fixture({includeUno=false}={}){
  const html=await buildApp(includeUno),db=storage(),errors=[]
  const {browser,stop}=await testBrowser()
  const post=async(actor,where,data)=>{
    const req=new Request(origin+'/api/'+where,{method:'POST',headers:{
      origin,'content-type':'application/json',[profileHeader]:actor.tag
    },body:JSON.stringify(data)})
    const res=where==='player'?await playerApi(req,db,actor.user):await friendsApi(req,db,actor.user)
    assert.equal(res.status,200)
    return res.json()
  }
  async function friends(){
    const actors=[]
    for(const key of ['a','b']){
      const user={userId:'speed-qa-'+key,email:'test-'+key+'@example.invalid'}
      const actor={user,...await actorFor(user)}
      await post(actor,'player',{op:'start',name:key==='a'?'つばめ':'かもめ'})
      actors.push(actor)
    }
    const [a,b]=actors
    await post(a,'friends',{op:'request',tag:b.tag})
    const {contacts:[{id}]}=await post(b,'friends',{op:'list'})
    await post(b,'friends',{op:'accept',id})
    return actors
  }

  // Browser requests hit the real handlers and migration SQL with isolated
  // synthetic identities. There are no public test routes or login bypasses.
  async function device(actor=null,width=390,height=844,options={}){
    const p=await browser.newPage({viewport:{width,height},hasTouch:width<900,
      reducedMotion:options.motion?'no-preference':'reduce',serviceWorkers:'block'})
    p.on('pageerror',e=>errors.push(e.message))
    p.setDefaultTimeout(15000)
    await p.addInitScript(member=>{
      if(member)localStorage.setItem('banbiyori-player-mode','on')
      Object.defineProperty(navigator,'share',{value:async data=>{window.shared=data.url}})
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.shared=text}}})
    },!!actor)
    await p.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url()),path=u.pathname
      if(u.origin!==origin)return route.abort()
      if(r.resourceType()==='document')return route.fulfill({body:html,contentType:'text/html'})
      if(/^\/[\w-]+\.(svg|webp|png)$/.test(path)){
        const data=await readFile('public'+path).catch(()=>null)
        if(data)return route.fulfill({body:data,contentType:'image/'+(path.endsWith('svg')?'svg+xml':path.split('.').at(-1))})
      }
      if(!['/api/player','/api/friends','/api/room'].includes(path))return route.fulfill({status:404})
      const req=new Request(r.url(),{method:r.method(),headers:{...r.headers(),origin},body:r.postData()??undefined})
      const data=JSON.parse(r.postData()||'{}')
      if(data.op==='save'&&data.entries?.some(e=>e.key.startsWith('banbiyori-speed-'))&&await options.rejectSave?.(p))
        return route.fulfill({status:503,json:{error:'unavailable'}})
      const res=path==='/api/room'?await roomApi(req,db,actor):
        path==='/api/friends'?await friendsApi(req,db,actor?.user):await playerApi(req,db,actor?.user)
      if(options.after&&await options.after(data,res)==='drop')return route.abort()
      return route.fulfill({status:res.status,contentType:'application/json',body:await res.text()})
    })
    await p.goto(origin)
    await p.locator(options.entry??'.game-card').first().waitFor()
    return p
  }
  async function close(){
    if(process.argv.includes('capture'))console.log('Closing',browser.contexts().length,'contexts')
    try{await stop()}finally{db.close()}
    if(process.argv.includes('capture'))console.log('Closed test browser')
    assert.deepEqual(errors,[])
  }
  return {device,friends,close,db}
}
