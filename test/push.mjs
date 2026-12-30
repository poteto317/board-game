import test from 'node:test'
import assert from 'node:assert/strict'
import {generateKeyPairSync,randomBytes} from 'node:crypto'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {playerApi} from '../lib/player/api.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomApi} from '../lib/rooms.ts'
import {pushApi} from '../lib/push/api.ts'
import {pushConfig,pushEndpoint,subscription,unseal} from '../lib/push/config.ts'
import {targets} from '../lib/push/devices.ts'
import {deliver,notifications} from '../lib/push/send.ts'
import {roomKinds} from '../lib/roomKinds.ts'
import {isUnoEnabled} from '../lib/uno/enabled.ts'

const base='https://game.example'
const token=n=>randomBytes(n).toString('base64url')
function pair(){
  const {x,y,d}=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'})
  return {publicKey:Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url'),privateKey:d}
}
const device=()=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+token(64),keys:{auth:token(16),p256dh:pair().publicKey},expirationTime:null})
const both={requests:true,invites:true}
async function fixture(t){
  const db=storage()
  t.after(()=>db.close())
  const config={...pair(),storageKey:token(32)}
  const secret=JSON.stringify(config)
  const [a,b,c]=await Promise.all([1,2,3].map(async n=>{
    const user={userId:'push-fixture-'+n}
    return {...await actorFor(user),user}
  }))
  async function send(actor,body,api='push',extra={},notify){
    const headers={origin:base,'content-type':'application/json',...extra}
    if(actor&&!Object.hasOwn(extra,profileHeader))headers[profileHeader]=actor.tag
    const req=new Request(base+'/api/'+api,{method:'POST',headers,body:JSON.stringify(body)})
    const res=api==='player'?await playerApi(req,db,actor?.user):
      api==='room'?await roomApi(req,db,actor,notify):
      api==='friends'?await friendsApi(req,db,actor?.user,notify):
      await pushApi(req,db,actor?.user,api==='no-key'?undefined:secret)
    assert.match(res.headers.get('cache-control'),/no-store/)
    const text=await res.text()
    for(const key of [config.privateKey,config.storageKey,body.subscription?.endpoint,body.subscription?.keys?.auth])
      if(key&&key.length>18)assert.ok(!text.includes(key))
    return {...JSON.parse(text),http:res.status}
  }
  for(const actor of [a,b,c])assert.equal((await send(actor,{op:'start',name:'すずめ'},'player')).http,200)
  const save=(owner,sub,options=both)=>send(owner,{op:'save',subscription:sub,...options})
  const read=(actor,sub)=>send(actor,{op:'status',subscription:sub})
  const remove=(owner,sub)=>send(owner,{op:'remove',subscription:sub})
  return {db,a,b,c,send,save,read,remove,config,secret}
}

test('Only recognised browser providers, supported key formats and bounded inputs',async()=>{
  const sample=device()
  for(const url of [sample.endpoint,'https://updates.push.services.mozilla.com/wpush/v2/'+token(62),
    'https://web.push.apple.com/'+token(82),'https://wns2-db5p.notify.windows.com/w/?token='+token(60)]){
    assert.ok(pushEndpoint(url))
    assert.ok(await subscription({...sample,endpoint:url}))
  }
  for(const url of [undefined,null,base+'/',sample.endpoint+'#a',sample.endpoint+'?next=x',sample.endpoint.replace('https:','http:'),
    sample.endpoint.replace('googleapis.com','googleapis.com.invalid'),sample.endpoint.replace('fcm.googleapis.com','127.0.0.1'),
    'https://web.push.apple.com.example.org/'+token(26),'https://fcm.googleapis.com:8443/fcm/send/'+token(22),
    'https://fcm.googleapis.com@site.example/'+token(18),'https://fcm.googleapis.com/not-a-push/'+token(30),
    'https://fcm.googleapis.com/fcm/send/'+token(2050)])assert.equal(pushEndpoint(url),false)
  for(const keys of [null,{}, {...sample.keys,auth:token(15)}, {...sample.keys,p256dh:'x'.repeat(87)}])
    assert.equal(await subscription({...sample,keys}),undefined)
})

test('Missing identity, wrong owner header, cross-origin data and missing configuration are rejected',async t=>{
  const {a,b,send,read,config}=await fixture(t)
  const body={op:'status'}
  assert.equal((await send(null,body)).http,401)
  assert.equal((await send(a,body,'push',{origin:'https://example.invalid'})).http,403)
  assert.equal((await send(a,body,'push',{[profileHeader]:b.tag})).http,403)
  assert.equal((await send(a,body,'no-key')).http,503)
  assert.equal((await send(a,{...body,owner:b.owner})).http,400)
  assert.equal((await send(a,{...body,subscription:'a'.repeat(5000)})).http,400)
  assert.deepEqual(await read(a),{publicKey:config.publicKey,http:200})
  assert.equal(pushConfig('invalid'),undefined)
})

test('Settings belong to the authenticated profile and specific device, never appear in guest records',async t=>{
  const {db,a,b,read,save,remove,config}=await fixture(t)
  const first=device(),second=device()
  assert.equal((await save(b,first,{requests:1,invites:true})).http,400)
  assert.equal((await save(b,first,{requests:false,invites:false})).http,400)
  assert.equal((await save(b,first)).http,200)
  assert.deepEqual((await read(b,first)).settings,both)
  assert.equal((await read(a,first)).settings,undefined)
  assert.equal((await save(a,first)).http,409)
  await remove(a,first)
  const wrong={...first,keys:device().keys}
  assert.equal((await read(b,wrong)).settings,undefined)
  assert.equal((await save(b,wrong)).http,409)
  await remove(b,wrong)
  const entry=await db.prepare('SELECT * FROM push_devices').first()
  for(const part of [first.endpoint,first.keys.auth,first.keys.p256dh,config.privateKey])assert.ok(!JSON.stringify(entry).includes(part))
  assert.equal((await db.prepare('SELECT COUNT(*) AS count FROM player_records').first()).count,0)
  assert.deepEqual((await read(b,first)).settings,both)
  await save(b,second,{requests:false,invites:true})
  await save(b,first,{requests:true,invites:false})
  assert.equal((await targets(db,b.tag,'request')).length,1)
  assert.equal((await targets(db,b.tag,'invite')).length,1)
  assert.equal((await remove(b,second)).http,200)
  assert.equal((await targets(db,b.tag,'invite')).length,0)
  assert.equal((await targets(db,b.tag,'request')).length,1)
  assert.deepEqual(await read(b,second),{http:200,publicKey:config.publicKey})
})

test('Only committed requests and private invitations dispatch, every game and no duplicates',async t=>{
  const {a,b,c,send}=await fixture(t)
  const calls=[]
  function push(...args){calls.push(args)}
  const req=()=>send(a,{op:'request',tag:b.tag},'friends',{},push)
  await send(a,{op:'find',tag:b.tag},'friends',{},push)
  await send(a,{op:'request',tag:a.tag},'friends',{},push)
  assert.equal(calls.length,0)
  await req();await req()
  assert.deepEqual(calls,[[b.tag,a.tag,{type:'request'}]])
  const id=(await send(b,{op:'list'},'friends',{},push)).contacts[0].id
  await send(c,{op:'accept',id},'friends',{},push)
  await send(b,{op:'accept',id},'friends',{},push)
  const invite=(actor,kind)=>send(actor,{op:'invite',friendId:id,kind,edition:2,mj:1,df:1,pk:1,hk:1,tg:1,sp:1,mm:1,bl:1,bw:1,un:1,
    ...kind==='tag'||kind==='speed'?{key:randomBytes(16).toString('hex')}:{},
    ...kind==='poker'?{count:4,people:2,level:'normal',variant:'holdem'}:kind==='daifugo'?{count:4,people:2,level:'normal',rules:['cut']}:kind==='uno'?{count:2,people:2,level:'normal'}:{} },'room',{},push)
  await invite(c,'chess')
  await send(a,{op:'create',kind:'chess',edition:2},'room',{},push)
  assert.equal(calls.length,1)
  // Alternate hosts so both directions (including duplicate requests)
  // are covered within the per-sender invitation budget.
  for(const [i,game] of roomKinds.entries()){
    const [from,to]=i%2?[b,a]:[a,b]
    const first=await invite(from,game)
    assert.equal(first.http,200)
    assert.deepEqual(calls.at(-1),[to.tag,from.tag,{type:'invite',game}])
    assert.equal((await invite(from,game)).error,'alreadyInvited')
    const inviteId=game==='tag'?first.pending[0].id:first.invitation.id
    assert.equal((await send(to,{op:'declineInvite',inviteId,mj:1,df:1,pk:1,hk:1,tg:1,sp:1,mm:1,bl:1,bw:1,un:1},'room',{},push)).http,200)
  }
  assert.equal(calls.length,roomKinds.length+1)
  if(!isUnoEnabled()){
    const blocked=await invite(a,'uno')
    assert.equal(blocked.http,400)
    assert.equal(blocked.error,'invalid')
    assert.equal(calls.length,roomKinds.length+1)
  }
  const failed=async()=>{throw Error('Provider unavailable')}
  assert.equal((await send(b,{op:'invite',kind:'go',friendId:id,edition:2},'room',{},failed)).http,200)
  assert.equal((await send(b,{op:'request',tag:c.tag},'friends',{},failed)).http,200)
})

test('Encrypted sends target only opted-in devices, tolerate failures and expire stale addresses',async t=>{
  const {db,a,b,c,secret,save,read}=await fixture(t)
  const first=device(),second=device(),third=device(),fourth=device()
  await save(a,first)
  await save(b,second,{requests:false,invites:true})
  await save(b,third)
  await save(c,fourth)
  const sent=[],work=[]
  const push=notifications(db,secret,task=>work.push(task),async (endpoint,init)=>{
    sent.push({endpoint,init})
    return new Response(null,{status:endpoint===second.endpoint?410:201})
  })
  push(b.tag,a.tag,{type:'request'})
  await Promise.all(work)
  assert.equal(sent.length,1)
  assert.equal(sent[0].endpoint,third.endpoint)
  const {headers,body,method,redirect,credentials}=sent[0].init
  assert.equal(redirect,'manual')
  assert.equal(method,'POST')
  assert.equal(credentials,'omit')
  assert.equal(headers['Content-Encoding'],'aes128gcm')
  assert.match(headers.Authorization,/^vapid t=.+, k=/)
  assert.equal(body.length,4096)
  assert.equal(Buffer.from(body).includes('request'),false)
  push(b.tag,a.tag,{type:'invite',game:'go'})
  await Promise.all(work)
  assert.equal(sent.length,3)
  assert.deepEqual(sent.slice(1).map(x=>x.endpoint).sort(),[second.endpoint,third.endpoint].sort())
  assert.equal((await read(b,second)).settings,undefined)
  assert.deepEqual((await read(b,third)).settings,both)
  assert.deepEqual((await read(a,first)).settings,both)
})

test('Redirects are never followed and a retry checks for cancellation first',async t=>{
  const {db,a,secret,save,send,read}=await fixture(t)
  const sub=device()
  await save(a,sub)
  const [row]=await targets(db,a.tag,'request')
  const config=pushConfig(secret)
  const calls=[]
  const redirect=await deliver(db,config,row,{type:'request'},async(url,init)=>{
    calls.push([url,init.redirect])
    return new Response(null,{status:307,headers:{Location:'https://example.invalid/'}})
  })
  assert.equal(redirect,'failed')
  assert.deepEqual(calls,[[sub.endpoint,'manual']])
  assert.deepEqual((await read(a,sub)).settings,both)
  const cancelled=await deliver(db,config,row,{type:'request'},async(url,init)=>{
    calls.push([url,init.redirect])
    await send(a,{op:'remove',subscription:sub})
    return new Response(null,{status:429,headers:{'Retry-After':'1'}})
  })
  assert.equal(cancelled,'expired')
  assert.equal(calls.length,2)
  assert.equal((await read(a,sub)).settings,undefined)
})

test('A stale 410 cannot remove a renewed subscription, and ciphertext is bound to its owner',async t=>{
  const {db,a,b,secret,save,read}=await fixture(t)
  const sub=device()
  await save(a,sub)
  const [deviceRow]=await targets(db,a.tag,'request')
  const config=pushConfig(secret)
  await assert.rejects(unseal(config,{...deviceRow,owner:b.owner}))
  const status=await deliver(db,config,deviceRow,{type:'invite',game:'go'},async()=>{
    await save(a,sub,{requests:true,invites:false})
    return new Response(null,{status:410})
  })
  assert.equal(status,'expired')
  assert.deepEqual((await read(a,sub)).settings,{requests:true,invites:false})
})

test('A self-test cannot send to arbitrary devices, change text, or ignore send limits',async t=>{
  const {a,b,send,save}=await fixture(t)
  const sub=device()
  const body={op:'test',subscription:sub}
  await save(a,sub)
  const fake=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:201}))
  assert.equal((await send(b,body)).http,410)
  assert.equal((await send(a,{...body,payload:'arbitrary'})).http,400)
  assert.equal(fake.mock.calls.length,0)
  for(let i=0;i<4;i++)assert.equal((await send(a,body)).sent,true)
  assert.equal(fake.mock.calls.length,4)
  for(const {arguments:[endpoint,init]} of fake.mock.calls){
    assert.equal(endpoint,sub.endpoint)
    assert.equal(init.headers.TTL,'60')
  }
  // A minute boundary can reset the limit once during the test.
  let blocked=false
  for(let i=0;i<5;i++)if((await send(a,body)).http===429){blocked=true;break}
  assert.ok(blocked)
})
