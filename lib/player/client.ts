import {isPlayer,profileHeader,type Identity,type Player,type Entry} from './identity.ts'

export class PlayerError extends Error{
  status:number
  constructor(status:number){
    super('Player request failed')
    this.status=status
  }
}

async function call<T>(tag?:string,data?:object,conflicts=false,limit=15000):Promise<T>{
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),limit)
  const body=data?JSON.stringify(data):undefined
  try{
    const res=await fetch('/api/player',{
      method:data?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',
      headers:tag?{'Content-Type':'application/json',[profileHeader]:tag}:{},
      body,signal:controller.signal,
      keepalive:!!body&&body.length<14000
    })
    if(!res.ok&&!(conflicts&&res.status===409))throw new PlayerError(res.status)
    return await res.json() as T
  }finally{clearTimeout(timeout)}
}

function checked(id:Identity){
  if(!id||typeof id.tag!=='string'||!/^[A-F0-9]{10}$/.test(id.tag)||
     (id.profile!==null&&(!isPlayer(id.profile)||id.profile.tag!==id.tag)))throw new PlayerError(502)
  return id
}
export async function who(){
  return checked(await call<Identity>())
}
export async function changeName(tag:string,name:string,op:'start'|'rename'){
  const current=checked(await call<Identity>(tag,{op,name}))
  if(current.tag!==tag||!current.profile)throw new PlayerError(403)
  return current.profile
}
export async function loadBook(profile:Player){
  const entries:Entry[]=[]
  let after:string|null=''
  while(after!==null){
    const page:{entries:Entry[];next:string|null}=await call(profile.tag,{op:'load',after})
    if(!Array.isArray(page.entries)||page.next!==null&&(typeof page.next!=='string'||page.next<=after))throw new PlayerError(502)
    entries.push(...page.entries)
    after=page.next
  }
  return entries
}
export async function sendEntries(tag:string,entries:Entry[],large=false){
  const out=await call<{saved:boolean[]}>(tag,{op:'save',entries},true,large?45000:undefined)
  if(!Array.isArray(out.saved)||out.saved.length!==entries.length)throw new PlayerError(502)
  return out.saved
}
export async function fetchHockeyFilm(tag:string,id:string){
  const {value}=await call<{value:string|null}>(tag,{op:'hockeyFilm',id},false,45000)
  if(value!==null&&typeof value!=='string')throw new PlayerError(502)
  return value
}
