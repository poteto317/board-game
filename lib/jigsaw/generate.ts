import {promptFor} from './art.ts'
import {inspectImage} from './image.ts'
import type {Design} from './album.ts'

export class GenerationError extends Error{}

// Only the JPEG is stored in D1. The provider's JSON can be several times larger.
const maxEncoded=1800000
const maxSuccessBytes=8*1024*1024
const maxErrorBytes=1864000

async function payload(response:Response){
  const maxResponse=response.ok?maxSuccessBytes:maxErrorBytes
  const fail=new GenerationError('bad_image')
  if(!response.body||Number(response.headers.get('content-length'))>maxResponse)throw fail
  const reader=response.body.getReader(),text=new TextDecoder()
  let json='',count=0
  for(;;){
    const part=await reader.read()
    if(part.done)break
    count+=part.value.byteLength
    if(count>maxResponse){
      await reader.cancel()
      throw fail
    }
    json+=text.decode(part.value,{stream:true})
  }
  try{return JSON.parse(json+text.decode())}catch{throw fail}
}

function jpegFrom(body:unknown):string{
  const data=(body as {data?:unknown})?.data
  const jpeg=Array.isArray(data)&&data.length===1?data[0]?.b64_json:null
  if(typeof jpeg==='string'&&jpeg.length<=maxEncoded&&jpeg.length%4===0){
    try{
      const bytes=Uint8Array.from(atob(jpeg),c=>c.charCodeAt(0))
      const {width,height,mime}=inspectImage(bytes)
      if(width===1024&&height===1024&&mime==='image/jpeg')return jpeg
    }catch{/* Reject invalid base64 and invalid image headers alike. */}
  }
  throw new GenerationError('bad_image')
}

async function upstreamError(response:Response){
  const body=await payload(response).catch(()=>null)
  const code=body?.error?.code
  if(response.status===402||['credit_balance_exhausted','insufficient_quota','billing_hard_limit_reached'].includes(code))return 'credits'
  if(response.status===429)return 'limited'
  if([401,403,404].includes(response.status))return 'unconfigured'
  if(code==='moderation_blocked'||code==='content_policy_violation')return 'rejected'
  return 'provider'
}

export async function generate(key:string,design:Design,send:typeof fetch):Promise<string>{
  const controller=new AbortController()
  const timer=setTimeout(()=>controller.abort(),90000)
  try{
    const response=await send('https://api.openai.com/v1/images/generations',{
      // Workers accepts only follow or manual. Reject every redirect below
      // without sending credentials to another endpoint.
      method:'POST',redirect:'manual',signal:controller.signal,
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify({model:'gpt-image-2.6-flare',size:'1024x1024',quality:'medium',n:1,
        output_format:'jpeg',output_compression:88,moderation:'auto',prompt:promptFor(design.subject,design.style)})
    })
    if(response.status>=300&&response.status<400)throw new GenerationError('provider')
    if(!response.ok)throw new GenerationError(await upstreamError(response))
    return jpegFrom(await payload(response))
  }catch(err){
    if(controller.signal.aborted||err instanceof Error&&err.name==='TimeoutError')throw new GenerationError('timeout')
    if(err instanceof GenerationError)throw err
    throw new GenerationError('provider')
  }finally{clearTimeout(timer)}
}
