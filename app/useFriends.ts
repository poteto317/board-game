import {useCallback,useEffect,useRef,useState} from 'react'
import type {Contact,FriendCommand} from '../lib/friends/types'
import {activeBook} from '../lib/player/book'
import {profileHeader,type Player} from '../lib/player/identity'
import {friendPanel} from './friendPanel'
import {usePlayer} from './usePlayer'
import type {useTable} from './useTable'

const errors:Record<string,string>={
  number:'識別番号は英数字10文字です。自分の番号と同じ形式で入力してください。',
  self:'自分の識別番号です。相手の番号を入力してください。',
  unknown:'この番号のプレイヤーが見つかりません。相手の番号を確認してください。',
  stale:'申請かフレンドの状態が変わりました。一覧を確認してください。',
  duplicate:'申請済みか、すでにフレンドです。一覧を確認してください。申請が多い場合は整理してください。',
  limited:'しばらく待ってから、もう一度お試しください。',
}
const interrupted='通信できません。接続を確認して、もう一度お試しください。'
type Result={contacts?:Contact[];player?:Player;ok?:boolean;error?:string}
async function send(tag:string,command:FriendCommand):Promise<Result>{
  const book=activeBook()
  if(!book||book.state.profile.tag!==tag||book.state.sync==='expired')throw Error('ログインを確認してください。')
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),12000)
  try{
    const response=await fetch('/api/friends',{method:'POST',body:JSON.stringify(command),signal:controller.signal,
      headers:{'Content-Type':'application/json',[profileHeader]:tag},credentials:'same-origin',redirect:'error',cache:'no-store'})
    if(response.status===401||response.status===403){
      book.close()
      return {}
    }
    const data:Result=await response.json()
    if(!response.ok)return {error:errors[data.error??'']??interrupted}
    return data
  }finally{clearTimeout(timeout)}
}

export async function tagCandidates(tag:string,code:string,table:string){
  const data=await send(tag,{op:'tagCandidates',code,table})
  if(!data.contacts)throw Error(interrupted)
  return data.contacts
}

export type Friends=ReturnType<typeof useFriends>
export type Table=ReturnType<typeof useTable>

// Friend data stays in memory. Refresh the visible lobby, never an
// anonymous or background tab. Mutations invalidate older list requests.
export function useFriends(t:Table){
  const profile=usePlayer()?.profile
  const tag=profile?.tag
  const [contacts,setContacts]=useState<Contact[]>()
  const [offline,failed]=useState(false)
  const [pending,setPending]=useState(false)
  const [refreshing,loading]=useState(false)
  const sequence=useRef(0)
  const acting=useRef(false)
  const panel=friendPanel(t)
  const {open}=panel
  const enabled=!!tag&&!t.active&&(!t.panel||open)
  const invalidate=useCallback(()=>{sequence.current++},[])
  const refresh=useCallback(async()=>{
    if(!tag||document.hidden)return
    const serial=++sequence.current
    loading(true)
    try{
      const result=await send(tag,{op:'list'})
      if(serial!==sequence.current)return
      if(!result.contacts)throw Error()
      setContacts(result.contacts)
      failed(false)
    }catch{
      if(serial===sequence.current)failed(true)
    }finally{if(serial===sequence.current)loading(false)}
  },[tag])
  useEffect(()=>{
    if(!enabled)return
    let active=true,timer:number,round=0
    async function update(){
      if(!active||document.hidden)return
      const n=++round
      clearTimeout(timer)
      await refresh()
      if(active&&n===round)timer=window.setTimeout(update,open?4500:8000)
    }
    void Promise.resolve().then(update)
    window.addEventListener('online',update)
    document.addEventListener('visibilitychange',update)
    return ()=>{
      active=false
      invalidate()
      clearTimeout(timer)
      window.removeEventListener('online',update)
      document.removeEventListener('visibilitychange',update)
    }
  },[enabled,open,refresh,invalidate])

  async function action(command:FriendCommand){
    if(!tag||acting.current)return
    acting.current=true
    setPending(true)
    t.setError('')
    try{
      const data=await send(tag,command)
      if(command.op!=='find')await refresh()
      if(data.error){t.setError(data.error);return}
      return data
    }catch{
      t.setError(interrupted)
      if(command.op!=='find')void refresh()
    }finally{
      acting.current=false
      setPending(false)
    }
  }
  const items=contacts??[]
  const invites=items.filter(c=>c.invite?.status==='received')
  const requests=items.filter(c=>c.status==='incoming')
  const highlight=invites[0]??requests[0]??items.find(c=>c.invite?.status==='playing')??items.find(c=>c.invite?.status==='sent')
  return {panel,profile,items,invites,requests,highlight,count:invites.length+requests.length,refresh,action,refreshing,
    offline,loading:!contacts&&!offline,busy:pending||t.busy}
}
