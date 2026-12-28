import {profileHeader} from '../player/identity.ts'
import {albumSize,playerLimit,type Album,type Design,type Entry} from './album.ts'

const messages={
  unconfigured:'現在、絵の生成は休止中です。保存済みの絵はマイアルバムから開けます。',
  credits:'画像生成のクレジットを使い切りました。マイアルバムの絵で遊べます。',
  signed_out:'ログインし直してください。',changed:'ログイン状態が変わりました。ページを開き直してください。',
  no_profile:'ホームでゲーム用の名前を登録してください。',
  invalid:'もう一度お題と画風を選んでください。',
  limited:'画像生成が混み合っています。少し待ってからお試しください。',
  limit:'生成できる回数や空きが変わりました。最新の状態を確認してください。',
  missing:'絵が見つかりません。アルバムを開き直してください。',
  rejected:'この組み合わせでは生成できませんでした。別のお題を選んでください。',
  bad_image:'絵を読み込めませんでした。マイアルバムを確認してください。',
  timeout:'時間がかかっています。作り直す前にマイアルバムを確認してください。',
  provider:'画像生成サービスに接続できませんでした。少し待ってマイアルバムを確認してください。'
}
export class AlbumError extends Error{}
export class AlbumSessionError extends AlbumError{}
export function timeoutMessage(generating:boolean){
  return generating?messages.timeout:'通信に時間がかかっています。接続を確認し、アルバムを開き直してください。'
}
export function messageFor(error:unknown){
  return error instanceof AlbumError?error.message:'通信に失敗しました。接続を確認し、マイアルバムを開き直してください。'
}

async function image(data:{jpeg?:unknown}){
  if(typeof data.jpeg!=='string'||data.jpeg.length>1800000)throw new AlbumError(messages.bad_image)
  const img=new Image()
  img.src='data:image/jpeg;base64,'+data.jpeg
  await img.decode().catch(()=>{throw new AlbumError(messages.bad_image)})
  if(img.naturalWidth!==1024||img.naturalHeight!==1024)throw new AlbumError(messages.bad_image)
  return img.src
}

export function albumClient(tag:string,signal:AbortSignal){
  async function call(body:{op:string,id?:string}){
    const response=await fetch('/api/jigsaw',{
      method:'POST',body:JSON.stringify(body),credentials:'same-origin',redirect:'error',
      cache:'no-store',headers:{'Content-Type':'application/json',[profileHeader]:tag},signal
    })
    if(response.status===401||response.status===403)throw new AlbumSessionError(messages.changed)
    const data=await response.json() as Record<string,unknown>
    if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid response')
    if(!response.ok){
      if(typeof data.error==='string'&&Object.hasOwn(messages,data.error))throw new AlbumError(messages[data.error as keyof typeof messages])
      throw Error('Album unavailable')
    }
    return data
  }
  async function list():Promise<Album>{
    const {pictures,left,busy,enabled}=await call({op:'list'})
    if(!Array.isArray(pictures)||pictures.length>albumSize||
      pictures.some((p:Entry)=>!p||typeof p.id!=='string'||!Number.isSafeInteger(p.created)||
        typeof p.subject!=='string'||typeof p.style!=='string')||
      typeof left!=='number'||!Number.isInteger(left)||left<0||left>playerLimit||
      typeof busy!=='boolean'||typeof enabled!=='boolean')throw Error('Invalid album')
    return {pictures,left,busy,enabled}
  }
  async function make(design:Design){
    const entry={...design,id:crypto.randomUUID(),created:Date.now()}
    const src=await image(await call({op:'make',id:entry.id,...design}))
    return {entry,src}
  }
  async function open(id:string){return image(await call({op:'open',id}))}
  async function remove(id:string){
    if((await call({op:'remove',id})).ok!==true)throw Error('Not removed')
  }
  return {list,open,make,remove}
}
