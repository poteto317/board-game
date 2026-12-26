import {encryptNotification,vapidHeaders,type PushSubscription} from '@block65/webcrypto-web-push'
import {withinLimit} from '../friends/store.ts'
import {pushConfig,unseal,type PushConfig} from './config.ts'
import {forget,targets,type Device} from './devices.ts'
import type {Alert,Notify} from './types.ts'

type Transport=(url:string,init:RequestInit)=>Promise<Response>
const authCache=new Map<string,{until:number;authorization:string}>()

// VAPID tokens are scoped to a provider origin and our public key. Reuse
// them for two hours within a worker. Payload encryption stays per message.
async function authorization(sub:PushSubscription,config:PushConfig){
  const origin=new URL(sub.endpoint).origin
  const key=config.vapid.publicKey+' '+origin
  const cached=authCache.get(key)
  if(cached&&cached.until>Date.now())return cached.authorization
  const {headers}=await vapidHeaders(sub,config.vapid)
  if(authCache.size>=24)authCache.clear()
  authCache.set(key,{authorization:headers.authorization,until:Date.now()+7200000})
  return headers.authorization
}

export async function deliver(db:D1Database,config:PushConfig,device:Device,alert:Alert,transport:Transport=fetch){
  let stage='device'
  try{
    const sub=await unseal(config,device)
    // Only predefined event types and game kinds. No IDs, names, room
    // numbers or callback URLs ever go into the lock-screen message.
    const message=alert.type==='invite'?{type:'invite',game:alert.game}:{type:alert.type}
    stage='encryption'
    const [body,auth]=await Promise.all([
      encryptNotification(sub,new TextEncoder().encode(JSON.stringify(message))),
      authorization(sub,config),
    ])
    const headers={
      'Content-Type':'application/octet-stream','Content-Encoding':'aes128gcm',
      Authorization:auth,TTL:alert.type==='test'?'60':'86390',Urgency:'high',
      Topic:crypto.randomUUID().replaceAll('-','')
    }
    // The deployed Workers compatibility date only supports manual/follow.
    // Never follow a redirect with the signed authorization header.
    const send=()=>transport(sub.endpoint,{
      method:'POST',headers,body,redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(6500)
    })
    stage='transport'
    let response=await send()
    await response.body?.cancel().catch(()=>{})
    // Never retry an ambiguous network failure or a rejected subscription.
    // A provider can ask us to try again after a short, explicit delay.
    if((response.status===429||response.status===503)&&alert.type!=='test'){
      const after=response.headers.get('Retry-After')
      if(after&&/^[0-5]$/.test(after)){
        await new Promise(resolve=>setTimeout(resolve,Math.max(1,Number(after))*1000))
        const subscribed=await db.prepare('SELECT 1 FROM push_devices WHERE id=? AND revision=?').bind(device.id,device.revision).first()
        if(!subscribed)return 'expired'
        response=await send()
        await response.body?.cancel().catch(()=>{})
      }
    }
    if(response.status===404||response.status===410){
      await forget(db,device)
      return 'expired'
    }
    if(!response.ok)console.warn('Web Push declined',response.status)
    return response.ok?'sent':'failed'
  }catch(error){
    // Never log request URLs, VAPID headers, user identifiers or response bodies.
    console.warn('Web Push unavailable',stage,error instanceof Error?error.name:'failed')
    return 'failed'
  }
}

export function notifications(db:D1Database|undefined,secret:string|undefined,background:(task:Promise<unknown>)=>void,transport?:Transport):Notify{
  return (recipient,sender,alert)=>{
    const config=pushConfig(secret)
    if(!config||!db||recipient===sender)return
    const task=targets(db,recipient,alert.type).then(async devices=>{
      if(!devices.length)return
      if(!await withinLimit(db,recipient,'notice/'+alert.type+'/'+sender,alert.type==='request'?2:6))return
      await Promise.allSettled(devices.map(device=>deliver(db,config,device,alert,transport)))
    }).catch(()=>{})
    try{background(task)}catch{return task}
  }
}
