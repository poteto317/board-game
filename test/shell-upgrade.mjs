import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'

const script=await readFile(new URL('../public/sw.js',import.meta.url),'utf8')
const page=await readFile(new URL('../public/offline.html',import.meta.url),'utf8')
const stale=page.replace(/ data-bundle="[a-f0-9]+"/,'')
const origin='https://example.test'

// Run the generated installer itself. A deployment can briefly serve
// the previous HTML under the same path as the newly published game.
function simulate(responses){
  const files=new Map(),requests=[]
  let install,activated=false
  runInNewContext(script,{
    URL,Response,location:{origin},
    setTimeout:resolve=>resolve(),
    self:{
      addEventListener:(event,fn)=>{if(event==='install')install=fn},
      skipWaiting:()=>{activated=true}
    },
    caches:{open:async()=>({put:(url,response)=>files.set(url,response)})},
    fetch:async url=>{
      if(!url.startsWith('/offline.html'))return {url:origin+url,ok:true}
      const html=responses[requests.length]
      requests.push(url)
      return {url:origin+'/offline',redirected:true,ok:true,text:async()=>html}
    }
  })
  let ready
  install({waitUntil:promise=>{ready=promise}})
  return {ready,files,requests,activated:()=>activated}
}

test('A delayed page is fetched again and stored only if its bundle matches the new worker',async()=>{
  assert.notEqual(stale,page)
  const hosted=page.replace('</body>','<script></script></body>')
  const update=simulate([stale,hosted])
  await update.ready
  assert.equal(update.requests.length,2)
  assert.notEqual(update.requests[0],update.requests[1])
  assert.equal(await update.files.get('/offline.html').text(),hosted)
  assert.equal(update.files.has('/review-v1.js'),true)
  assert.equal(update.activated(),true)
})

test('An unavailable edition does not replace the working offline game',async()=>{
  const update=simulate([stale,stale,stale])
  await assert.rejects(update.ready,/not available/)
  assert.equal(update.files.size,0)
  assert.equal(update.activated(),false)
})

test('オフライン版に麻雀の教材とライセンスが含まれる',async()=>{
  const notices=await readFile(new URL('../public/licenses.txt',import.meta.url),'utf8')
  const license=await readFile(new URL('../node_modules/@kobalab/majiang-core/LICENSE',import.meta.url),'utf8')
  assert.ok(page.includes('data-course')&&page.includes('seven-pairs')&&page.includes('mj-rack'))
  assert.ok(script.includes('/licenses.txt'))
  assert.ok(notices.includes('@kobalab/majiang-core'))
  // Git may check out tracked notices with CRLF on Windows.
  const lines=text=>text.replaceAll('\r\n','\n')
  assert.ok(lines(notices).includes(lines(license).trim()))
})
