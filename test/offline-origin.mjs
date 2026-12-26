import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {extname} from 'node:path'

// On this WebKit port, Playwright's offline emulation rejects navigations
// before consulting the service worker. Instead shut down an isolated
// origin after installation, including existing keep-alive connections.
export async function offlineOrigin(){
  const server=createServer(async(req,res)=>{
    const name=new URL(req.url,'http://127.0.0.1').pathname.slice(1)||'offline.html'
    if(!/^[a-z0-9-]+[.](?:html|js|png|webp|txt|svg|webmanifest)$/.test(name)){res.writeHead(404);res.end();return}
    try{
      const body=await readFile('dist/client/'+name)
      const mime={'.html':'text/html;charset=utf-8','.js':'application/javascript','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json','.txt':'text/plain'}
      res.writeHead(200,{'Content-Type':mime[extname(name)],'Cache-Control':'no-store'});res.end(body)
    }catch{res.writeHead(404);res.end()}
  })
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  return {
    url:'http://127.0.0.1:'+server.address().port+'/',
    async disconnect(){
      if(!server.listening)return
      await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
    }
  }
}
