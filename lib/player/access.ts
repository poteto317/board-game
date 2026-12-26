import {isPlayer,profileHeader,type Player} from './identity.ts'

export type Actor={owner:string;tag:string}
export type Member=Actor&{profile:Player}
export const problem=(code:string,status:number)=>privateReply({error:code},status)
export function privateReply(body:unknown,status=200){
  return Response.json(body,{status,headers:{
    'Cache-Control':'private, no-store',
    'X-Content-Type-Options':'nosniff',
    'Vary':'Cookie, Origin, '+profileHeader,
  }})
}
export function allowedOrigin(request:Request){
  const source=request.headers.get('sec-fetch-site')
  if(source&&source!=='same-origin')return false
  const origin=request.headers.get('origin')
  if(origin&&origin!==new URL(request.url).origin)return false
  return request.method==='GET'||!!origin
}

async function identifier(value:string){
  const data=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
  return Array.from(new Uint8Array(data),b=>b.toString(16).padStart(2,'0')).join('')
}

// Accept identity only from the Sites server helper. Do not persist raw
// user IDs, contact details, or ChatGPT display names.
export async function actorFor(user:{userId:string}|null):Promise<Actor|null>{
  if(!user?.userId)return null
  const owner=await identifier('banbiyori/private/v1/'+user.userId)
  const tag=(await identifier('banbiyori/public/v1/'+user.userId)).slice(0,10).toUpperCase()
  return {owner,tag}
}

export async function readCard(db:D1Database,actor:Actor):Promise<Player|null>{
  const profile=await db.prepare('SELECT name, tag FROM players WHERE owner=?').bind(actor.owner).first<Player>()
  if(!profile)return null
  if(!isPlayer(profile)||profile.tag!==actor.tag)throw Error('Unexpected player')
  return profile
}

export async function authorize(request:Request,db:D1Database,actor:Actor|null):Promise<Member|Response>{
  if(!actor)return problem('signed_out',401)
  if(!allowedOrigin(request)||request.headers.get(profileHeader)!==actor.tag)return problem('changed',403)
  const profile=await readCard(db,actor)
  return profile?{...actor,profile}:problem('no_profile',403)
}

export async function readPayload(request:Request,keep:boolean,maxRequest:number){
  if(!request.body)return
  if(Number(request.headers.get('content-length'))>maxRequest){
    await request.body.cancel()
    return
  }
  const reader=request.body.getReader(),decode=keep?new TextDecoder():null
  let size=0,body=''
  for(;;){
    const chunk=await reader.read()
    if(chunk.done)break
    size+=chunk.value.length
    if(size>maxRequest){await reader.cancel();return}
    if(decode)body+=decode.decode(chunk.value,{stream:true})
  }
  if(decode)return body+decode.decode()
}
