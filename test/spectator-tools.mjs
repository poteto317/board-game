import assert from 'node:assert/strict'
import {storage} from './room-db.mjs'
import {actorFor} from '../lib/player/access.ts'
import {profileHeader} from '../lib/player/identity.ts'
import {playerApi} from '../lib/player/api.ts'
import {friendsApi} from '../lib/friends/api.ts'
import {roomApi} from '../lib/rooms.ts'

const root='https://board.example'
const editions={edition:2,mj:1,df:1,pk:1,hk:1,tg:1,sp:1,mm:1,bl:1,bw:1}
export const address=r=>({code:r.code,table:r.table??r.watchId,generation:r.generation})
export const vote=({room,round,stamp},decision)=>({room,round,stamp,decision})
export const table=r=>({code:r.code,table:r.table,version:r.version})
export const createFields=kind=>({kind,...({
  tag:{key:'a'.repeat(32)},speed:{key:'b'.repeat(32)},
  poker:{count:4,people:2,level:'normal',variant:'holdem'},
  daifugo:{count:4,people:2,level:'normal',rules:['cut']}
})[kind]})

export function setup(t,db=storage()){
  t?.after(()=>db.close())
  async function send(who,op,fields={},route='room',extraHeaders={}){
    const guest=typeof who==='number',headers={origin:root,'content-type':'application/json',...extraHeaders}
    if(who&&!guest)headers[profileHeader]=who.tag
    const auth=guest?{token:String(who+1).repeat(48)}:{}
    const body=JSON.stringify({...route==='room'&&who!==null?editions:{},op,...auth,...fields})
    const req=new Request(root+'/api/'+route,{method:'POST',headers,body})
    const res=route==='player'?await playerApi(req,db,who.user):
      route==='friends'?await friendsApi(req,db,who.user):await roomApi(req,db,guest?null:who)
    assert.match(res.headers.get('cache-control'),/no-store/)
    return {...await res.json(),status:res.status}
  }
  const row=r=>db.prepare('SELECT * FROM rooms WHERE code=?').bind(r.code).first()
  const state=async r=>JSON.parse((await row(r)).state)
  async function create(kind='reversi',more={},who=0){
    const room=await send(who,'create',{...createFields(kind),...more})
    assert.equal(room.status,200,kind)
    return room
  }
  async function join(r,who=1){
    const seat=await send(who,'join',{code:r.code})
    assert.equal(seat.status,200,r.game.kind)
    return seat
  }
  const control=(who,r,change={})=>send(who,'audience',{...address(r),...change})
  const change=async(who,r,decision,at)=>control(who,r,vote(at??await control(who,r),decision))
  const watch=access=>send(null,'watch',{access})
  async function friends(){
    const [a,b,c]=await Promise.all([1,2,3].map(async n=>{
      const user={userId:'audience-'+n},actor={user,...await actorFor(user)}
      assert.equal((await send(actor,'start',{name:'プレイヤー'+n},'player')).status,200)
      return actor
    }))
    await send(a,'request',{tag:b.tag},'friends')
    const id=(await send(b,'list',{},'friends')).contacts[0].id
    assert.equal((await send(b,'accept',{id},'friends')).status,200)
    return {a,b,c,id}
  }
  return {db,send,row,state,create,join,control,change,watch,friends}
}
