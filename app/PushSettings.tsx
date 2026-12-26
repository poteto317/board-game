import {useEffect,useRef,useState} from 'react'
import {Bell,BellOff,BellRing,Check,LoaderCircle,RefreshCw,Send,Share,UserPlus} from 'lucide-react'
import type {Preferences} from '../lib/push/types'
import {PushError,disconnectPush,pushRequest,readDevice,turnOn,type DeviceState} from '../lib/push/client'

const defaults={requests:true,invites:true}
const topics=[
  {id:'requests',title:'フレンド申請',icon:UserPlus},
  {id:'invites',title:'対戦の招待',icon:Send},
] as const

export function PushSettings({tag}:{tag:string}){
  const [device,setDevice]=useState<DeviceState>()
  const [draft,edit]=useState(defaults)
  const [pending,setPending]=useState(false)
  const [message,say]=useState('')
  const [error,warn]=useState('')
  const [generation,reload]=useState(0)
  const busy=useRef(false)
  const enabled=!!device?.settings

  useEffect(()=>{
    let alive=true,seq=0
    async function check(){
      if(!alive||busy.current||document.hidden)return
      const id=++seq
      try{
        const next=await readDevice(tag)
        if(!alive||busy.current||id!==seq)return
        setDevice(next)
        if(next.settings)edit(next.settings)
        warn('')
      }catch(e){
        if(alive&&id===seq&&!busy.current)warn(e instanceof PushError?e.message:'通知設定を読み込めません。接続を確認してください。')
      }
    }
    void Promise.resolve().then(check)
    document.addEventListener('visibilitychange',check)
    window.addEventListener('online',check)
    return ()=>{
      alive=false
      document.removeEventListener('visibilitychange',check)
      window.removeEventListener('online',check)
    }
  },[tag,generation])

  function retry(){warn('');say('');setDevice(undefined);reload(n=>n+1)}
  async function change(op:'save'|'test'|'remove',prefs:Preferences=draft){
    if(!device||busy.current)return
    busy.current=true
    setPending(true);say('');warn('')
    try{
      if(op==='remove'){
        await disconnectPush(tag)
        setDevice({...device,sub:undefined,settings:undefined})
        edit(prefs)
        say('この端末の通知をオフにしました。')
      }else if(op==='test'){
        await pushRequest(tag,'test',device.sub)
        say('テスト通知を送信しました。届かない場合は、端末の通知設定や集中モードを確認してください。')
      }else{
        const updated=await turnOn(tag,device,prefs)
        setDevice(updated);edit(prefs)
        say(enabled?'受け取る通知を変更しました。':'この端末の通知をオンにしました。')
      }
    }catch(e){
      if(e instanceof PushError&&e.code==='denied')setDevice({kind:'denied'})
      if(e instanceof PushError&&e.code==='expired')setDevice({...device,sub:undefined,settings:undefined})
      warn(e instanceof PushError?e.message:'通信できません。接続を確認して、もう一度お試しください。')
    }finally{busy.current=false;setPending(false)}
  }
  function toggle(key:keyof Preferences){
    const prefs={...draft,[key]:!draft[key]}
    if(!enabled){edit(prefs);say('');warn('');return}
    void change(prefs.requests||prefs.invites?'save':'remove',prefs)
  }
  const blocked=device?.kind==='denied'
  const home=device?.kind==='home'
  return <section className="push-settings" aria-busy={pending}>
    <div className={'push-status'+(enabled?' enabled':'')}>
      <span>{enabled?<BellRing/>:blocked?<BellOff/>:home?<Share/>:<Bell/>}</span>
      <div><small>この端末の通知</small>
        <h3>{enabled?'オン':home?'ホーム画面に追加':blocked?'通知が許可されていません':
          device?.kind==='unsupported'?'このブラウザは未対応':device?'オフ':error?'確認できません':'確認中…'}</h3></div>
    </div>
    {home?<div className="push-help">
      <p>iPhone・iPadでは、ホーム画面に追加したボードゲームから通知を設定できます。</p>
      <ol><li>Safariの共有メニューで「ホーム画面に追加」を選びます。</li>
        <li>「Webアプリとして開く」が表示されたらオンにして追加します。</li>
        <li>ホーム画面からボードゲームを開き、ログイン後に「フレンド」→「通知設定」を開きます。</li></ol>
      <small>iOS・iPadOS 16.4以降に対応しています。</small>
    </div>:blocked?<p>サイトの設定で通知を許可してください。スマホでは、端末の設定でもブラウザやボードゲームの通知がオンになっているか確認してください。</p>:
      device?.kind==='unsupported'?<p>通知に対応したブラウザでボードゲームを開いてください。アプリ内ブラウザでは使えない場合があります。</p>:
      device?.kind==='ready'?<>
        <p>ボードゲームを閉じていても届きます。通知をタップするとフレンド一覧を開けます。</p>
        <div className="push-topics" role="group" aria-label="受け取る通知">
          {topics.map(({id,title,icon:Icon})=><button key={id} role="switch" aria-checked={draft[id]} disabled={pending}
            className={'push-topic '+id} onClick={()=>toggle(id)}>
            <Icon size={19}/>{title}<span aria-hidden="true"><i>{draft[id]&&<Check size={14}/>}</i></span>
          </button>)}
        </div>
        <small>通知に相手の名前や識別番号は表示しません。ログアウトすると、この端末の通知はオフになります。</small>
        {enabled?<button className="sub push-test" onClick={()=>change('test')} disabled={pending}>
          <BellRing size={19}/>テスト通知を送る</button>:<>
          {!draft.requests&&!draft.invites&&<small role="status">受け取りたい通知を選んでください。</small>}
          <button className="primary push-enable" disabled={pending||!draft.requests&&!draft.invites} onClick={()=>change('save')}>
            <Bell size={19}/>通知をオンにする</button>
        </>}
      </>:null}
    {pending&&<span role="status" className="friend-loading"><LoaderCircle size={18} className="spin"/>処理中…</span>}
    {error&&<p role="alert" className="push-error">{error}</p>}
    {message&&<p role="status" className="push-saved">{message}</p>}
    {(blocked||error)&&<button className="sub push-retry" disabled={pending} onClick={retry}><RefreshCw size={17}/>設定を再確認</button>}
    {enabled&&<button className="link push-disable" disabled={pending} onClick={()=>change('remove')}><BellOff size={17}/>この端末の通知をオフにする</button>}
  </section>
}
