import {actorFor,authorize,privateReply,problem,readPayload} from '../player/access.ts'
import {styles,subjects} from './art.ts'
import {albumStore} from './store.ts'
import {generate,GenerationError} from './generate.ts'
import type {Design} from './album.ts'

type Command={op:'list'}|{op:'open'|'remove',id:string}|({op:'make',id:string}&Design)
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const maxBytes=512

async function command(request:Request):Promise<Command|undefined>{
  if(request.method!=='POST'||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))return
  const raw=await readPayload(request,true,maxBytes)
  if(!raw)return
  const value=JSON.parse(raw)
  if(!value||typeof value!=='object'||Array.isArray(value))return
  const {op,id,subject,style}=value,count=Object.keys(value).length
  if(op==='list'&&count===1)return {op}
  if(typeof id!=='string'||!uuid.test(id))return
  if((op==='open'||op==='remove')&&count===2)return {op,id}
  if(op==='make'&&count===4&&subjects.some(s=>s.id===subject)&&styles.some(s=>s.id===style))return {op,id,subject,style}
}

async function create(store:ReturnType<typeof albumStore>,input:Design&{id:string},key:string,send:typeof fetch){
  if(!key)return problem('unconfigured',503)
  const {id,style,subject}=input
  if(!await store.reserve({id,style,subject}))return problem('limit',429)
  try{
    const jpeg=await generate(key,{subject,style},send)
    if(!await store.finish(id,jpeg))return problem('unavailable',503)
    return privateReply({jpeg})
  }catch(error){
    await store.finish(id,null).catch(()=>{})
    if(error instanceof GenerationError)return problem(error.message,502)
    return problem('unavailable',503)
  }
}

export async function jigsawApi(request:Request,db:D1Database|undefined,user:{userId:string}|null,
  key?:string,send:typeof fetch=fetch):Promise<Response>{
  try{
    if(!db)return problem('unavailable',503)
    const member=await authorize(request,db,await actorFor(user))
    if(member instanceof Response)return member
    const input=await command(request)
    if(!input)return problem('invalid',400)
    const store=albumStore(db,member.owner),secret=key?.trim()??''
    switch(input.op){
      case 'list':return privateReply(await store.list(!!secret,Date.now()))
      case 'open':{
        const jpeg=await store.read(input.id)
        return jpeg?privateReply({jpeg}):problem('missing',404)
      }
      case 'remove':return await store.remove(input.id)?privateReply({ok:true}):problem('missing',404)
      case 'make':return await create(store,input,secret,send)
      default:return problem('invalid',400)
    }
  }catch(err){
    return err instanceof SyntaxError?problem('invalid',400):problem('unavailable',503)
  }finally{
    if(request.body&&!request.bodyUsed&&!request.body.locked)await readPayload(request,false,maxBytes).catch(()=>{})
  }
}
