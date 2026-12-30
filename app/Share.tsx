import {useState,useEffect} from 'react'
import {Check,Copy,Share2,LoaderCircle,House,Download} from 'lucide-react'
import QRCode from 'qrcode'
import {variants} from '../lib/poker/model'
import {roomTitles} from '../lib/roomKinds'
import {unoRoomIsUno} from '../lib/uno/clientBridge'
import {Notice} from './Match'
import type {useTable} from './useTable'

interface InstallEvent extends Event {
  prompt():Promise<void>
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>
}
declare global{
  interface Window{
    Banbiyori?:{shareInvite:(code:string)=>void;openAccount?:()=>boolean;openFriends?:()=>boolean;openNotifications?:()=>boolean;openChatGPT?:()=>boolean;openJigsaw?:()=>boolean}
    banbiyoriBack?:()=>boolean
  }
}
function Matrix({url,label}:{url:string;label:string}){
  const [src,setSrc]=useState('')
  useEffect(()=>{
    let active=true
    if(url)QRCode.toDataURL(url,{margin:4,width:440,errorCorrectionLevel:'M',color:{dark:'#19162c',light:'#ffffff'}})
      .then(data=>{if(active)setSrc(data)}).catch(()=>{})
    return ()=>{active=false}
  },[url])
  return src?<img className="qr" alt={label} src={src} width="204" height="204"/>:null
}

export function useDevice(){
  const [event,setEvent]=useState<InstallEvent|null>(null)
  const [installed,setInstalled]=useState(()=>typeof window!=='undefined'&&(
    !!window.Banbiyori||matchMedia('(display-mode: standalone)').matches||
    !!(navigator as Navigator&{standalone?:boolean}).standalone
  ))
  useEffect(()=>{
    const native=!!window.Banbiyori
    const capture=(e:Event)=>{e.preventDefault();setEvent(e as InstallEvent)}
    const done=()=>{setInstalled(true);setEvent(null)}
    window.addEventListener('beforeinstallprompt',capture)
    window.addEventListener('appinstalled',done)
    if(!native&&'serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{})
    return ()=>{window.removeEventListener('beforeinstallprompt',capture);window.removeEventListener('appinstalled',done)}
  },[])
  async function install(){
    if(!event)return
    setEvent(null)
    try{await event.prompt();await event.userChoice}catch{}
  }
  return {installed,install:event?install:undefined}
}

export function Install({install}:{install?:()=>void}){
  return <div className="install-guide">
    {install&&<button className="primary" onClick={install}><Download size={20}/>この端末にインストール</button>}
    <div className="scan"><Matrix url={location.origin+'/'} label="ボードゲームを開くQRコード"/><p>スマホのカメラで読み取って、このページを開けます。</p></div>
    <h3>iPhone・iPad</h3><p>Safariで「共有」から「ホーム画面に追加」を選び、「Webアプリとして開く」をオンにして追加します。</p>
    <h3>Android</h3><p>Chromeのメニューで「ホーム画面に追加」を選び、「インストール」をタップします。</p>
    <small>ホーム画面から開くと、CPU対戦や1台での対戦はオフラインでも遊べます。</small>
  </div>
}

export function Waiting({t}:{t:ReturnType<typeof useTable>}){
  const live=t.online!
  const title=(roomTitles[live.game.kind]??'')+('pk' in live?'・'+variants[live.options.variant]:'')+('go' in live.game&&live.game.go?' '+live.game.go.n+'路':'')
  return <main className="waiting">
    <div className="wait-heading"><h1>{title}</h1><button className="link" disabled={t.busy} onClick={t.home}><House size={19}/>ホーム</button></div>
    <RoomLinks code={live.code} title={title} status={
      <div className="wait-status" role="status"><LoaderCircle className="spin" size={19}/>{t.offline?'再接続しています…':'相手の参加を待っています'}{'names' in live&&'（'+live.names.length+'/'+('df' in live||'pk' in live||unoRoomIsUno(live)?live.options.people:live.people)+'人）'}</div>
    }/>
    <Notice text={t.error}/>
    {t.df.live&&<button className="link" onClick={()=>t.show('df-rules')}>ローカルルールを確認</button>}
    {(!('table' in live)||live.seat===0)&&<button className="link cancel-room" disabled={t.busy} onClick={t.cancelWaiting}>部屋を閉じる</button>}
  </main>
}

export function RoomLinks({code,title,status}:{code:string;title:string;status?:React.ReactNode}){
  const url=location.origin+'/?room='+code
  const [copied,setCopied]=useState('')
  const [fallback,setFallback]=useState(false)
  async function copy(value:string,key:string){
    try{
      await navigator.clipboard.writeText(value)
      setCopied(key);setTimeout(()=>setCopied(''),2000)
    }catch{setFallback(true)}
  }
  async function share(){
    if(window.Banbiyori){window.Banbiyori.shareInvite(code);return}
    if(navigator.share)try{
      await navigator.share({title:'ボードゲーム',text:title+'で対戦しよう！ 部屋番号 '+code,url})
      return
    }catch(e){if((e as Error)?.name==='AbortError')return}
    await copy(url,'link')
  }
  const canShare=!!window.Banbiyori||typeof navigator.share==='function'
  return <div className="invitation">
      <section>
        {status}
        <p>部屋番号</p>
        <button className="room-code" onClick={()=>copy(code,'number')} aria-label={'部屋番号 '+code+' をコピー'}><b>{code}</b>{copied==='number'?<Check/>:<Copy/>}</button>
        <button className="primary" onClick={share}>{copied==='link'?<><Check size={19}/>リンクをコピーしました</>:canShare?<><Share2 size={19}/>招待リンクを共有</>:<><Copy size={19}/>招待リンクをコピー</>}</button>
        {fallback&&<input aria-label="招待URL" readOnly value={url} onFocus={e=>e.target.select()}/>}
      </section>
      <section>
        <Matrix url={url} label={'部屋 '+code+' への招待QRコード'}/>
        <p>カメラで読み取って参加<br/><strong>インストール・登録不要</strong></p>
      </section>
    </div>
}
