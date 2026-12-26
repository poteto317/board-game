self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const local=await caches.open(cache)
    // Drain each response immediately. Waiting for every response header
    // first can exhaust the browser's in-flight service worker requests.
    async function storeFile(url){
      const response=await fetch(url,{cache:'reload'})
      if(!response.ok)throw Error('Incomplete game cache')
      const dest=new URL(response.url)
      if(dest.origin!==location.origin)throw Error('Unexpected asset source')
      if(url==='/offline.html'){
        // Static hosts may redirect .html to its extensionless URL. Keep
        // the visitor's actual location when responding offline.
        if(!['/offline','/offline.html'].includes(dest.pathname))throw Error('Unexpected redirect')
        const shell=await response.text()
        if(!shell.includes('id="root"'))throw Error('Unexpected shell')
        return local.put(url,new Response(shell,{headers:{'Content-Type':'text/html; charset=utf-8'}}))
      }
      if(response.redirected)throw Error('Unexpected redirect')
      return local.put(url,response)
    }
    for(let i=0;i<files.length;i+=4)await Promise.all(files.slice(i,i+4).map(storeFile))
    await self.skipWaiting()
  })())
})
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys()
    await Promise.all(keys.filter(k=>k.startsWith('banbiyori-shell-')&&k!==cache).map(k=>caches.delete(k)))
    await self.clients.claim()
  })())
})
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url)
  if(url.origin!==location.origin||req.method!=='GET')return
  if(req.mode==='navigate'&&url.pathname==='/'){
    // Serve one self-contained application on every controlled navigation.
    // A cached server document may depend on unavailable framework chunks.
    event.respondWith(caches.open(cache).then(async local=>
      (await local.match('/offline.html'))||fetch(req)))
    return
  }
  if(files.includes(url.pathname)){
    event.respondWith(caches.open(cache).then(async local=>(await local.match(url.pathname))||fetch(req)))
  }
})
