import {useState,type MouseEvent,type ReactNode} from 'react'
import {Bell,Check,CloudCheck,CloudOff,Fingerprint,IdCard,LoaderCircle,LogIn,LogOut,Pencil,RefreshCw,ShieldCheck,Smartphone,UserRound,UsersRound} from 'lucide-react'
import {GuestSession} from './Guest'
import {Modal} from './Modal'
import {canHaveSubscription,logoutPush} from '../lib/push/client'
import {nameFor,nameHelp,tagText,type Player} from '../lib/player/identity'
import {activeBook} from '../lib/player/book'
import {PlayerError,changeName} from '../lib/player/client'
import {PlayerLocked,usePlayer,usePlayerGate,useSessionGuard,beginExit,guestHome,logoutPath,loginPath} from './usePlayer'
import {roomKinds} from '../lib/roomKinds'
import {unoRecordHelpSuffix} from './uno/uiBridge'

function Portrait({profile}:{profile?:Player}){
  return <span aria-hidden="true" className={'player-portrait'+(profile?' personal':'')}>
    {profile?[...profile.name][0]:<UserRound size={26}/>}
  </span>
}

export function PlayerButton({show,busy}:{show:()=>void;busy:boolean}){
  const player=usePlayer()
  const sync=player?.sync
  return <button className={'player-button'+(player?' personal':'')} onClick={show} disabled={busy}
    aria-label={player?'アカウント　'+player.profile.name+' '+tagText(player.profile.tag):'ログイン・ゲスト設定'}>
    {player?<Portrait profile={player.profile}/>:<UserRound size={18}/>}
    <span className="player-label">{player?.profile.name??'ログイン'}</span>
    {player&&<i data-status={sync}/>}
  </button>
}

function Privacy(){
  return <p className="player-privacy"><ShieldCheck size={19}/>
    <span>対戦相手に見えるのはゲーム用の名前と識別番号です。ChatGPTの氏名やメールアドレスは表示しません。</span>
  </p>
}

export function SignIn({room,friends=false,notifications=false}:{room?:string;friends?:boolean;notifications?:boolean}){
  const [blocked,failed]=useState(false)
  if(window.Banbiyori?.openAccount)return <>
    <p>ログインすると、端末のブラウザでアカウント版を開きます。アプリに戻るとゲストで遊べます。</p>
    <button className="primary player-login" onClick={()=>{
      try{failed(!(friends&&window.Banbiyori?.openFriends?window.Banbiyori.openFriends():window.Banbiyori?.openAccount?.()))}catch{failed(true)}
    }}><LogIn size={20}/>ブラウザでログイン</button>
    {friends&&window.Banbiyori.openNotifications&&<button className="sub open-notifications" onClick={()=>{
      try{failed(!window.Banbiyori?.openNotifications?.())}catch{failed(true)}
    }}><Bell size={18}/>ブラウザで通知設定を開く</button>}
    {blocked&&<p role="alert">ブラウザを開けません。端末のブラウザからボードゲームを開いてログインしてください。</p>}
  </>
  return <a className="primary player-login" target="_top" href={loginPath(room,friends,notifications)}><LogIn size={20}/>ChatGPTでログイン</a>
}

function Exit(){
  const [asked,ask]=useState(false)
  const [leaving,wait]=useState(false)
  const player=usePlayer()
  const dirty=player?.sync==='retry'||player?.sync==='saving'
  async function exit(event:MouseEvent<HTMLAnchorElement>){
    if(!canHaveSubscription()){beginExit();return}
    event.preventDefault()
    if(leaving)return
    wait(true)
    await logoutPush(player?.profile.tag)
    beginExit()
    window.open(logoutPath,'_top')
  }
  if(dirty&&!asked)return <button className="sub player-exit" onClick={()=>ask(true)}><LogOut size={19}/>ログアウト</button>
  return <>
    {dirty&&<p role="alert">まだ保存できていない記録があります。今ログアウトすると未保存の変更は失われます。</p>}
    <a className="sub player-exit" target="_top" href={logoutPath} onClick={exit} aria-disabled={leaving}>
      <LogOut size={19}/>{leaving?'ログアウト中…':dirty?'未保存の変更を破棄してログアウト':'ログアウト'}
    </a>
    {dirty&&<button className="link" onClick={()=>ask(false)}>キャンセル</button>}
  </>
}

function NameForm({profile,submit,cancel}:{profile?:Player;submit:(name:string)=>Promise<void>;cancel?:()=>void}){
  const [value,edit]=useState(profile?.name??'')
  const [saving,wait]=useState(false)
  const [error,report]=useState('')
  const name=nameFor(value)
  async function save(){
    if(!name||saving)return
    wait(true)
    try{await submit(name)}
    catch(e){
      if(e instanceof PlayerError&&(e.status===401||e.status===403)){
        activeBook()?.close()
        report('ログインを確認できません。もう一度ログインしてください。')
      }else if(e instanceof PlayerError&&e.status===409)report('プロフィールは作成済みです。ページを再読み込みしてください。')
      else report('名前を保存できません。通信を確認して、もう一度お試しください。')
    }finally{wait(false)}
  }
  return <form className="player-name" onSubmit={e=>{e.preventDefault();void save()}}>
    <label htmlFor="player-name">ゲームで使う名前</label>
    <input id="player-name" value={value} type="text" name="nickname" autoComplete="off" placeholder="例　こはく" maxLength={24}
      aria-describedby="player-advice" aria-invalid={!!value&&!name} disabled={saving} onChange={e=>{edit(e.target.value);report('')}}/>
    <small id="player-advice">{value&&!name?nameHelp:'12文字まで。あとから変更できます。'}</small>
    {error&&<p role="alert">{error}</p>}
    <div className="row">
      {cancel&&<button type="button" className="sub" disabled={saving} onClick={cancel}>キャンセル</button>}
      <button className="primary player-submit" type="submit" disabled={!name||saving||name===profile?.name}>
        {saving?<LoaderCircle size={18} className="spin"/>:<Check size={18}/>}{profile?'保存する':'この名前で始める'}
      </button>
    </div>
  </form>
}

function SyncInfo(){
  const p=usePlayer()
  if(!p)return null
  const {sync}=p
  return <div className={'player-sync '+sync} role="status">
    {sync==='conflict'?<><RefreshCw size={20}/><span>別の画面で更新された記録があります。古い内容は上書きしていません。</span>
      <button onClick={()=>location.reload()}>読み直す</button></>:
      sync==='retry'?<><CloudOff size={20}/><span>保存待ちです。画面を閉じずに接続を確認してください。</span>
        <button onClick={()=>void activeBook()?.flush()}>再試行</button></>:
      sync==='saving'?<><LoaderCircle size={20} className="spin"/>アカウントに保存中</>:
      <><CloudCheck size={20}/>アカウントに保存済み</>}
  </div>
}

const recordHelp=`${roomKinds.length}種類の対戦ゲームの成績を保存します。${unoRecordHelpSuffix}ボウリングはCPU戦とオンライン対戦の勝敗と得点を保存します。ビリヤードはCPU戦とオンライン対戦の勝敗と落とした球の数を保存します。神経衰弱はCPU戦とオンライン対戦の勝敗と獲得した組数を保存します。スピードはCPU戦とオンライン対戦の勝敗と残り枚数を保存します。鬼ごっこは勝敗、キャラ、マップ、人数とタッチ数を保存します。エアホッケーは最後まで遊んだCPU戦とオンライン対戦の得点とリプレイを保存します。`

export function PlayerDialog({close}:{close:()=>void}){
  const player=usePlayer()
  const [editing,toggle]=useState(false)
  const [updated,saved]=useState(false)
  const p=player?.profile
  async function rename(name:string){
    const profile=await changeName(p!.tag,name,'rename')
    activeBook()!.rename(profile)
    toggle(false)
    saved(true)
  }
  return <Modal className="player-dialog" title={p?'アカウント':'ログイン'} close={close} icon={<IdCard size={23}/>}>
    <div className="player-body">
      <div className="player-card">
        <Portrait profile={p}/>
        <div><h3>{p?.name??'ゲストでプレイ中'}</h3>
          <span>{p?tagText(p.tag):'対局・練習の記録は残りません'}</span></div>
        {p&&!editing&&<button className="icon" aria-label="名前を変更" onClick={()=>{toggle(true);saved(false)}}><Pencil size={18}/></button>}
      </div>
      {p?<>{editing&&<NameForm profile={p} submit={rename} cancel={()=>toggle(false)}/>}
        {updated&&<small role="status" className="player-updated">名前を変更しました。次に入る部屋から反映されます。</small>}
        <SyncInfo/>
        <p>{recordHelp}対応ゲームの棋譜、練習記録、中断した対局も、同じアカウントで別の端末から開けます。</p>
        <Privacy/>
        <button className="link player-refresh" disabled={player.sync==='saving'||player.sync==='retry'} onClick={()=>location.reload()}>
          <RefreshCw size={17}/>最新の記録を読み込む
        </button>
        <Exit/>
      </>:<>
        <div className="player-benefit"><CloudCheck size={21}/><div><strong>自分の記録で、どの端末でも</strong>
          <p>{recordHelp}対応ゲームでは棋譜、練習の進み具合、中断した対局も保存します。</p></div></div>
        <div className="player-benefit"><UsersRound size={21}/><div><strong>対戦相手に名前を表示</strong>
          <p>ゲーム用の名前と識別番号で、同じ名前の人も見分けられます。</p></div></div>
        <div className="player-benefit"><Smartphone size={21}/><div><strong>ゲストは記録を残さずプレイ</strong>
          <p>ゲストの対局や練習は保存されず、後からログインしても引き継げません。</p></div></div>
        <SignIn/>
        <button className="link guest-stay" onClick={close}>ゲストのまま遊ぶ</button>
      </>}
    </div>
  </Modal>
}

function Page({children}:{children:ReactNode}){
  return <main className="player-screen"><section className="player-body">
    <div className="player-title"><Fingerprint size={25}/>ボードゲーム</div>
    {children}
  </section></main>
}

function Guard({children}:{children:ReactNode}){
  const player=usePlayer()
  const {locked,retry}=useSessionGuard()
  return <>
    <PlayerLocked.Provider value={!!locked}>{children}</PlayerLocked.Provider>
    {!locked&&(player?.sync==='retry'||player?.sync==='conflict')&&<aside className="player-warning"><SyncInfo/></aside>}
    {locked&&<Modal className="player-guard" title="ログインを確認" close={()=>{}}>
      {locked==='checking'?<p role="status">アカウントを確認中…</p>:<div className="player-body">
        <p>記録を保護するため画面を隠しています。ネットに接続してから再試行してください。</p>
        <button className="primary" onClick={retry}>再試行</button><Exit/>
      </div>}
    </Modal>}
  </>
}

export function PlayerGate({children}:{children:ReactNode}){
  const {state,start}=usePlayerGate()
  if(state.page==='guest')return <GuestSession>{children}</GuestSession>
  if(state.page==='active')return <Guard>{children}</Guard>
  if(state.page==='boot')return <Page><p className="player-loading" role="status"><LoaderCircle className="spin" size={22}/>盤を準備中…</p></Page>
  if(state.page==='setup')return <Page>
    <h1>名前を決めよう</h1>
    <Privacy/>
    <NameForm submit={name=>start(state.tag,name)}/>
    <p>これからの記録はアカウントに保存します。ゲストで遊んだ内容は引き継ぎません。</p>
    <Exit/>
  </Page>
  const offline=state.page==='unavailable'
  const params=new URL(location.href).searchParams
  return <Page>
    <h1>{offline?'記録を開けません':state.page==='login'?'ログインが必要です':'ログインが終了しました'}</h1>
    <p>{offline?'接続を確認して、もう一度お試しください。ゲストで遊んでもログアウトはされません。共有端末では再接続後にログアウトしてください。':'自分の記録を開くには、ChatGPTでログインしてください。'}</p>
    {offline?<button className="primary" onClick={()=>location.reload()}>再試行</button>:<SignIn
      room={params.get('room')??undefined} friends={params.get('friends')==='1'} notifications={params.get('notifications')==='1'}/>}
    <button onClick={guestHome} className="sub player-guest">ゲストで遊ぶ</button>
    {offline&&<Exit/>}
  </Page>
}
