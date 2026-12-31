self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    // A new service worker can reach a visitor before the matching page.
    // Never promote an old page into the new offline cache.
    const page=await fetchPage()
    const local=await caches.open(cache)
    await local.put('/offline.html',page)
    // Drain each response immediately. Waiting for every response header
    // first can exhaust the browser's in-flight service worker requests.
    async function fetchPage(){
      for(let n=0;n<3;n++){
        if(n)await new Promise(resolve=>setTimeout(resolve,n*750))
        const url='/offline.html'+(n?'?v='+bundleId+'-'+n:'')
        const response=await fetch(url,{cache:'reload'})
        if(!response.ok)continue
        const dest=new URL(response.url)
        if(dest.origin!==location.origin)throw Error('Unexpected asset source')
        // Static hosts may redirect .html to its extensionless URL. Keep
        // the visitor's actual location when responding offline.
        if(!['/offline','/offline.html'].includes(dest.pathname))throw Error('Unexpected redirect')
        const shell=await response.text()
        if(shell.includes('id="root"')&&shell.includes('data-bundle="'+bundleId+'"')){
          return new Response(shell,{headers:{'Content-Type':'text/html; charset=utf-8'}})
        }
      }
      throw Error('The current game page is not available yet')
    }
    async function storeFile(url){
      if(url==='/offline.html')return
      const response=await fetch(url,{cache:'reload'})
      if(!response.ok)throw Error('Incomplete game cache')
      if(response.redirected||new URL(response.url).origin!==location.origin)throw Error('Unexpected redirect')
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

// Only display predefined copy. Payloads never select a URL or perform
// an action such as adding a friend or occupying a seat.
self.addEventListener('push',event=>{
  let data
  try{data=event.data?.json()}catch{}
  const games={reversi:'リバーシ',chess:'チェス',go:'囲碁',gomoku:'五目並べ',shogi:'将棋',mahjong:'麻雀',daifugo:'大富豪',poker:'ポーカー',hockey:'エアホッケー',tag:'鬼ごっこ',speed:'スピード',billiards:'ビリヤード',bowling:'ボウリング',memory:'神経衰弱'}
  const game=Object.prototype.hasOwnProperty.call(games,data?.game)?games[data.game]:''
  const request=data?.type==='request',invite=data?.type==='invite',test=data?.type==='test'
  const kind=request?'request':invite?'invite':test?'test':'friends'
  const title=request?'フレンド申請が届きました':invite?(game?game+'の対戦に招待されました':'対戦の招待が届きました'):
    test?'ボードゲームのテスト通知':'ボードゲームに新着のお知らせ'
  const body=test?'この端末で通知を受け取れます。':'ボードゲームのフレンド一覧で確認できます。'
  event.waitUntil(self.registration.showNotification(title,{
    body,icon:'/icon-192.png',lang:'ja',tag:'banbiyori-'+kind,renotify:true,data:{kind}
  }))
})

// A tab's initial URL can outlive a switch to or from spectator mode.
// A frozen, closing or older tab must not prevent opening the inbox.
function canOpenFriends(client){
  return new Promise(resolve=>{
    const {port1,port2}=new MessageChannel()
    function finish(ready){
      clearTimeout(timer)
      port1.close()
      resolve(ready)
    }
    const timer=setTimeout(()=>finish(false),400)
    port1.onmessage=event=>finish(event.data===true)
    try{client.postMessage({type:'banbiyori-can-open-friends'},[port2])}
    catch{finish(false)}
  })
}

self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window'})
    const candidates=windows.filter(client=>{
      const url=new URL(client.url)
      return url.origin===location.origin&&url.pathname==='/'&&client.frameType!=='nested'
    })
    const ready=await Promise.all(candidates.map(canOpenFriends))
    for(const [i,game] of candidates.entries()){
      if(!ready[i])continue
      try{
        await game.focus()
        game.postMessage({type:'banbiyori-open-friends',test:event.notification.data?.kind==='test'})
        return
      }catch{/* A tab may have closed between matchAll and focus. */}
    }
    await self.clients.openWindow('/?account=1&friends=1')
  })())
})
