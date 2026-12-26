import type {PushSubscription} from '@block65/webcrypto-web-push'

export type PushConfig={
  vapid:{publicKey:string;privateKey:string;subject:string}
  storage:Uint8Array<ArrayBuffer>
}

export const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const decode=(value:string)=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0))

function validKey(value:unknown,bytes:number):value is string{
  if(typeof value!=='string'||value.length!==Math.ceil(bytes*4/3)||!/^[\w-]+$/.test(value))return false
  try{
    const data=decode(value)
    return data.length===bytes&&encode(data)===value&&(bytes!==65||data[0]===4)
  }catch{return false}
}

// One non-rotating VAPID pair per Site. The storage key is independent.
// Only the public key is ever returned to the browser.
export function pushConfig(value?:string):PushConfig|undefined{
  if(!value)return
  try{
    const {publicKey,privateKey,storageKey}=JSON.parse(value)
    if(!validKey(publicKey,65)||!validKey(privateKey,32)||!validKey(storageKey,32)||storageKey===privateKey)return
    return {vapid:{publicKey,privateKey,subject:'https://banbiyori.lankylyre128.chatgpt.site/'},storage:decode(storageKey)}
  }catch{return}
}

// Subscription URLs are supplied by clients. A valid URL alone must never
// turn this route into an arbitrary outbound HTTP client.
export function pushEndpoint(value:unknown):value is string{
  if(typeof value!=='string'||value.length>2048||!/^https:\/\/[a-z0-9.-]+\/[!-~]+$/.test(value))return false
  try{
    const url=new URL(value)
    if(url.href!==value||url.username||url.password||url.port||url.hash||value.includes('#'))return false
    const {hostname:host,pathname:path,search}=url
    if(/^(?:[a-z0-9-]+\.)*notify\.windows\.com$/.test(host))
      return /^\/w\/?$/i.test(path)&&!!url.searchParams.get('token')
    if(search||value.includes('?'))return false
    if(host==='fcm.googleapis.com')return /^\/(?:fcm\/send|wp)\/[\w:=-]{16,}$/.test(path)
    if(host==='updates.push.services.mozilla.com')return /^\/wpush\/v[12]\/[\w=-]{16,}$/.test(path)
    return /^[a-z0-9-]+\.push\.apple\.com$/.test(host)&&/^\/[\w=-]{16,}$/.test(path)
  }catch{return false}
}

export async function subscription(raw:unknown):Promise<PushSubscription|undefined>{
  const sub=raw as PushSubscription
  if(!sub||!pushEndpoint(sub.endpoint)||!validKey(sub.keys?.p256dh,65)||!validKey(sub.keys?.auth,16))return
  const {auth,p256dh}=sub.keys
  try{
    await crypto.subtle.importKey('raw',decode(p256dh),{name:'ECDH',namedCurve:'P-256'},false,[])
  }catch{return}
  return {endpoint:sub.endpoint,keys:{auth,p256dh},expirationTime:null}
}

const utf8=new TextEncoder()
export async function deviceId(sub:PushSubscription){
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode(sub.endpoint))))
}
type Identity={owner:string;id:string;revision:string}
async function cipher(config:PushConfig,device:Identity,iv:Uint8Array<ArrayBuffer>){
  const key=await crypto.subtle.importKey('raw',config.storage,'AES-GCM',false,['encrypt','decrypt'])
  const additionalData=utf8.encode([device.owner,device.id,device.revision].join('/'))
  return {key,params:{name:'AES-GCM',iv,additionalData}}
}
export async function seal(config:PushConfig,device:Identity,sub:PushSubscription){
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const {key,params}=await cipher(config,device,iv)
  const ciphertext=await crypto.subtle.encrypt(params,key,utf8.encode(JSON.stringify(sub)))
  return encode(iv)+'.'+encode(new Uint8Array(ciphertext))
}
export async function unseal(config:PushConfig,device:Identity&{address:string}):Promise<PushSubscription>{
  const [iv,body]=device.address.split('.')
  const {key,params}=await cipher(config,device,decode(iv))
  const plaintext=await crypto.subtle.decrypt(params,key,decode(body))
  const decoded:PushSubscription=JSON.parse(new TextDecoder().decode(plaintext))
  if(!pushEndpoint(decoded.endpoint)||await deviceId(decoded)!==device.id)throw Error('Invalid notification destination')
  return decoded
}
