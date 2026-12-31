import type {UnoSnapshot} from '../lib/uno/room'
import type {BowlingSnapshot} from '../lib/bowling/room'
import type {BilliardsSnapshot} from '../lib/billiards/room'
import type {MemorySnapshot} from '../lib/memory/room'
import type {Snapshot} from '../lib/rooms'
import type {PokerSnapshot} from '../lib/poker/room'
import type {DaifugoSnapshot} from '../lib/daifugo/room'
import type {MahjongSnapshot} from '../lib/mahjong/room'
import type {SpeedSnapshot} from '../lib/speed/view'
import type {TagSnapshot} from '../lib/tag/room'
import type {HockeySnapshot} from '../lib/hockey/room'
import {activeBook} from '../lib/player/book.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {unoRequestFlag} from '../lib/uno/clientBridge.ts'

export type LiveUno=UnoSnapshot&{token:string}
export type LiveBowling=BowlingSnapshot&{token:string}
export type LiveBilliards=BilliardsSnapshot&{token:string}
export type LiveMemory=MemorySnapshot&{token:string}
type State=Snapshot|UnoSnapshot|BowlingSnapshot|BilliardsSnapshot|MemorySnapshot|PokerSnapshot|DaifugoSnapshot|MahjongSnapshot|HockeySnapshot|TagSnapshot|SpeedSnapshot
export type LiveSpeed=SpeedSnapshot&{token:string}
export type LiveTag=TagSnapshot&{token:string}
export type Connection=State&{token:string}
export type LiveHockey=HockeySnapshot&{token:string}

export class RoomError extends Error{
  code:string
  constructor(code:string,message:string){super(message);this.code=code}
}
export async function request(op:string,ticket:string,fields:Record<string,unknown>,limit=11500):Promise<Connection>{
  const data=await playerRequest<State>(op,ticket,fields,limit)
  if(!['cancel','cancelInvite','declineInvite'].includes(op)&&!data.game&&!(op==='tag'&&'closed' in data&&data.closed===true))
    throw new RoomError('network','通信できません。接続を確認してもう一度お試しください。')
  return {...data,token:ticket}
}

// Only requests made on behalf of a seated player use the active profile.
export async function playerRequest<T>(op:string,ticket:string,fields:Record<string,unknown>,limit:number,signal?:AbortSignal):Promise<T>{
  const controller = new AbortController()
  const abort=()=>controller.abort()
  const timeout=setTimeout(abort,limit)
  signal?.addEventListener('abort',abort,{once:true})
  try{
    const player=activeBook()
    const headers=new Headers({'Content-Type':'application/json'})
    if(player)headers.set(profileHeader,player.state.profile.tag)
    const res=await fetch('/api/room',{method:'POST',cache:'no-store',signal:controller.signal,headers,
      body:JSON.stringify({...fields,op,token:player?undefined:ticket,edition:2,mj:1,df:1,pk:1,hk:1,tg:1,sp:1,mm:1,bl:1,bw:1,...unoRequestFlag})})
    const data=await res.json() as T & {error:string;message:string}
    if(player&&[401,403].includes(res.status)&&['changed','signed_out','no_profile'].includes(data.error)){
      player.close()
      throw new RoomError('session','ログインを確認してください。')
    }
    if(!res.ok)throw new RoomError(data.error,data.message||'通信できませんでした。')
    return data
  }catch(e){
    if(e instanceof RoomError)throw e
    throw new RoomError('network','通信できません。接続を確認してもう一度お試しください。')
  }finally{clearTimeout(timeout);signal?.removeEventListener('abort',abort)}
}
