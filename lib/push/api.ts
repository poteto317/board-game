import {actorFor,authorize,privateReply,problem,readPayload} from '../player/access.ts'
import {withinLimit} from '../friends/store.ts'
import {pushConfig,subscription} from './config.ts'
import {findDevice,forget,preferences,register} from './devices.ts'
import {deliver} from './send.ts'

const maxBytes=4096
export async function pushApi(request:Request,db:D1Database|undefined,user:{userId:string}|null,secret?:string){
  try{
    if(!db)return problem('unavailable',503)
    const actor=await authorize(request,db,await actorFor(user))
    if(actor instanceof Response)return actor
    if(request.method!=='POST'||!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))return problem('invalid',400)
    const raw=await readPayload(request,true,maxBytes)
    if(!raw)return problem('invalid',400)
    const data=JSON.parse(raw)
    if(!data||typeof data!=='object'||Array.isArray(data)||
      Object.keys(data).some(k=>!['op','subscription','requests','invites'].includes(k)))return problem('invalid',400)
    const {op,requests,invites}=data
    const config=pushConfig(secret)
    if(!config)return problem('unconfigured',503)
    const {publicKey}=config.vapid
    if(op==='status'&&data.subscription==null)return privateReply({publicKey})
    const sub=await subscription(data.subscription)
    if(!sub)return problem('subscription',400)
    const device=await findDevice(db,config,actor.owner,sub)
    if(op==='status')return privateReply({publicKey,settings:device?preferences(device):undefined})
    if(op==='remove'){
      if(device&&!await forget(db,device))return problem('changed_device',409)
      return privateReply({publicKey})
    }
    if(op==='save'){
      if(typeof requests!=='boolean'||typeof invites!=='boolean'||!requests&&!invites)return problem('invalid',400)
      if(!await withinLimit(db,actor.tag,'push-save',24))return problem('limited',429)
      if(!await register(db,config,actor.owner,sub,{requests,invites},device))return problem('changed_device',409)
      return privateReply({publicKey,settings:{requests,invites}})
    }
    if(op==='test'){
      if(!device)return problem('expired',410)
      if(!await withinLimit(db,actor.tag,'push-test',4))return problem('limited',429)
      const result=await deliver(db,config,device,{type:'test'})
      if(result==='expired')return problem('expired',410)
      if(result!=='sent')return problem('delivery',502)
      return privateReply({publicKey,sent:true})
    }
    return problem('invalid',400)
  }catch(e){
    return e instanceof SyntaxError?problem('invalid',400):problem('unavailable',503)
  }finally{
    if(request.body&&!request.bodyUsed&&!request.body.locked)await readPayload(request,false,maxBytes).catch(()=>{})
  }
}
