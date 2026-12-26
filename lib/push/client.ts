import {activeBook} from '../player/book'
import {profileHeader} from '../player/identity'
import type {Preferences,PushCommand,PushStatus} from './types'

export type DeviceState={
  kind:'ready'|'denied'|'home'|'unsupported'
  manager?:PushManager;key?:string;sub?:PushSubscription;settings?:Preferences
}

const messages:Record<string,string>={
  unavailable:'通信できません。接続を確認して、もう一度お試しください。',
  unconfigured:'通知の準備ができていません。時間をおいて再度お試しください。',
  subscription:'このブラウザの配信先には対応していません。ほかのブラウザでお試しください。',
  changed_device:'この端末を登録できません。他の端末の登録状況を確認して、再度お試しください。',
  limited:'しばらく待ってから、もう一度お試しください。',
  expired:'この端末の通知登録が切れました。もう一度オンにしてください。',
  delivery:'通知を送れませんでした。接続を確認して、もう一度お試しください。',
  denied:'通知が許可されませんでした。端末の通知設定を確認してください。',
  closed:'通知の許可を見送りました。いつでもここでオンにできます。',
  registration:'この端末に通知を登録できませんでした。通信とブラウザの通知設定を確認してください。',
  timeout:'通知の準備に時間がかかっています。接続を確認して、もう一度お試しください。',
}
export class PushError extends Error{
  code:string
  constructor(code:string){super(messages[code]??messages.unavailable);this.code=code}
}

function supported(){
  return window.isSecureContext&&!window.Banbiyori&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window
}
export function needsHomeScreen(){
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1
  return apple&&!matchMedia('(display-mode: standalone)').matches&&!(navigator as Navigator&{standalone?:boolean}).standalone
}
export function canHaveSubscription(){
  return supported()&&Notification.permission==='granted'
}

export async function pushRequest(tag:string,op:PushCommand,sub?:PushSubscription,prefs?:Preferences):Promise<PushStatus>{
  const account=activeBook()
  if(!account||account.state.profile.tag!==tag||account.state.sync==='expired')throw new PushError('unavailable')
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),11000)
  try{
    const result=await fetch('/api/push',{method:'POST',headers:{'Content-Type':'application/json',[profileHeader]:tag},
      body:JSON.stringify({op,subscription:sub?.toJSON(),...prefs}),credentials:'same-origin',cache:'no-store',redirect:'error',
      keepalive:op==='remove',signal:controller.signal})
    if(result.status===401||result.status===403)account.close()
    const data:PushStatus=await result.json()
    if(!result.ok||!data.publicKey)throw new PushError(data.error??'unavailable')
    return data
  }finally{clearTimeout(timer)}
}

async function bounded<T>(operation:Promise<T>,ms=11000){
  let timer:number|undefined
  const limit=new Promise<never>((_,reject)=>{timer=window.setTimeout(()=>reject(new PushError('timeout')),ms)})
  try{return await Promise.race([operation,limit])}
  finally{clearTimeout(timer)}
}

async function existing(){
  const reg=await navigator.serviceWorker.getRegistration('/')
  return (await reg?.pushManager?.getSubscription())??undefined
}
async function dismiss(){
  const reg=await navigator.serviceWorker.getRegistration('/')
  const alerts=await reg?.getNotifications?.()
  for(const alert of alerts??[])if(alert.tag.startsWith('banbiyori-'))alert.close()
}

export async function disconnectPush(tag?:string){
  if(!supported())return
  const sub=await existing()
  if(!sub){await dismiss().catch(()=>{});return}
  const server=tag?pushRequest(tag,'remove',sub):undefined
  const [removed,unsubscribed]=await Promise.allSettled([server,sub.unsubscribe(),dismiss()])
  if(removed.status==='rejected'&&(unsubscribed.status==='rejected'||!unsubscribed.value))throw new PushError('unavailable')
}

export async function logoutPush(tag?:string){
  // Provider cancellation continues even if the session is already invalid.
  // A slow push service must not prevent logging out on a shared device.
  await bounded(disconnectPush(tag),2200).catch(()=>{})
}

// A subscription belongs to a browser profile. Never silently attach a
// previous player's notification address to a newly signed-in player.
export async function checkOwner(tag:string){
  if(!canHaveSubscription())return
  const sub=await existing()
  if(!sub)return
  const result=await pushRequest(tag,'status',sub)
  if(!result.settings&&activeBook()?.state.profile.tag===tag){
    await Promise.allSettled([sub.unsubscribe(),dismiss()])
  }
}

export async function readDevice(tag:string):Promise<DeviceState>{
  if(needsHomeScreen())return {kind:'home'}
  if(!supported())return {kind:'unsupported'}
  if(Notification.permission==='denied')return {kind:'denied'}
  const reg=await bounded(navigator.serviceWorker.ready)
  if(!reg.pushManager||!reg.showNotification)return {kind:'unsupported'}
  const manager=reg.pushManager
  const sub=canHaveSubscription()?(await bounded(manager.getSubscription()))??undefined:undefined
  const {publicKey:key,settings}=await pushRequest(tag,'status',sub)
  return {kind:'ready',manager,key,sub,settings}
}

export async function turnOn(tag:string,state:DeviceState,prefs:Preferences){
  // Call the permission prompt in the original click event, before network
  // requests. iOS requires a user gesture in the installed web application.
  const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission()
  if(permission!=='granted')throw new PushError(permission==='denied'?'denied':'closed')
  const manager=state.manager!
  const key=state.key!
  let sub=state.sub
  if(!state.settings&&sub){
    await sub.unsubscribe()
    sub=undefined
  }
  if(!sub){
    try{
      const raw=atob(key.replaceAll('-','+').replaceAll('_','/')+'=')
      sub=await bounded(manager.subscribe({userVisibleOnly:true,applicationServerKey:Uint8Array.from(raw,c=>c.charCodeAt(0))}),25000)
    }catch(error){
      if(error instanceof PushError)throw error
      throw new PushError(Notification.permission==='denied'?'denied':'registration')
    }
  }
  const saved=await pushRequest(tag,'save',sub,prefs)
  return {...state,sub,settings:saved.settings}
}
