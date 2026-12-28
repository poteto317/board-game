import {useState,type ReactNode} from 'react'
import {Bell,Check,LoaderCircle,RefreshCw,Send,UserMinus,UserPlus,UsersRound} from 'lucide-react'
import type {Contact,FriendAction,FriendRoomAction} from '../lib/friends/types'
import {titles,type GameKind} from '../lib/game'
import {AddFriend,InviteGame,MyNumber,Person,gameLabel,type Props} from './FriendControls'
import {Modal} from './Modal'
import {SignIn} from './Player'
import {PushSettings} from './PushSettings'
import {Notice} from './Match'
import {Art} from './Pieces'

type View={page:'list'|'add'|'notifications'}|{page:'remove'|'invite';id:string}
const labels:Record<FriendAction,string>={
  accept:'フレンドになりました。',decline:'申請を見送りました。',withdraw:'申請を取り消しました。',remove:'フレンドを解除しました。'
}

function Group({title,rows,render}:{title:string;rows:Contact[];render:(item:Contact)=>ReactNode}){
  if(!rows.length)return null
  return <section className="friend-group" aria-label={title}>
    <h3>{title} <span>{rows.length}</span></h3>
    {rows.map(item=><article className={'friend-row '+(item.invite?.status??item.status)} key={item.id}>
      <Person player={item.player}/>
      {render(item)}
    </article>)}
  </section>
}

function FriendList({t,friends:f,show,done}:Props&{show:(view:View)=>void;done:(s:string)=>void}){
  async function change(c:Contact,op:FriendAction){
    const result=await f.action({op,id:c.id})
    if(result?.ok)done(labels[op])
  }
  async function reply(c:Contact,op:FriendRoomAction){
    if(!c.invite||f.busy)return
    await t.invited(op,c.invite.id)
    void f.refresh()
  }
  const regular=f.items.filter(i=>i.status==='friend'&&!i.invite)
  const active=f.items.filter(i=>i.invite&&i.invite.status!=='received')
  const selected=t.panel==='pk-friend'?'ポーカー':t.panel==='df-friend'?'大富豪':t.panel==='mj-friend'?'麻雀':t.panel==='chooseFriend'?titles[t.selected]+(t.selected==='go'?' '+t.goSize+'路':''):''
  const invitation=(item:Contact)=>{
    const i=item.invite!
    const waiting=i.status==='sent',incoming=i.status==='received'
    return <>
      <div className="friend-invitation">
        <Art kind={i.kind}/>
        <div><b>{gameLabel(i)}</b><small>{i.status==='playing'?'対戦中':new Date(i.expires).toLocaleString('ja-JP',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})+'まで'}</small></div>
      </div>
      <div className="friend-actions">
        {incoming?<><button className="primary accept-invite" disabled={f.busy} onClick={()=>reply(item,'acceptInvite')}>参加する</button>
          <button className="sub decline-invite" disabled={f.busy} onClick={()=>reply(item,'declineInvite')}>見送る</button></>:
          <><button className="primary resume-invite" disabled={f.busy} onClick={()=>reply(item,'openInvite')}>{waiting?'待機画面へ':'対戦に戻る'}</button>
            {waiting&&<button className="sub cancel-invite" disabled={f.busy} onClick={()=>reply(item,'cancelInvite')}>取り消す</button>}</>}
        {unfriend(item)}
      </div>
    </>
  }
  function unfriend(item:Contact){
    return <button className="icon unfriend" disabled={f.busy} title="フレンドを解除"
      aria-label={item.player.name+'さんとのフレンドを解除'} onClick={()=>show({page:'remove',id:item.id})}><UserMinus size={18}/></button>
  }
  return <>
    <MyNumber tag={f.profile!.tag}/>
    <div className="friend-tools">
      <button className="sub add-by-number" onClick={()=>show({page:'add'})} disabled={f.busy}><UserPlus size={19}/>識別番号で追加</button>
      <button className="sub push-open" onClick={()=>show({page:'notifications'})} disabled={f.busy}><Bell size={18}/>通知設定</button>
    </div>
    {selected&&<p className="friend-intro">{selected}に招待する相手を選んでください。</p>}
    {f.loading&&<p role="status" className="friend-loading"><LoaderCircle className="spin" size={18}/>フレンドを確認中…</p>}
    {!f.loading&&!f.offline&&!f.items.length&&<div className="friend-empty">
      <UsersRound size={34}/><h3>友だちと対戦しよう</h3>
      <p>相手の識別番号で申請を送り、承認されるとフレンドになります。次からは部屋番号なしで対戦できます。</p>
    </div>}
    <Group title="届いた対戦招待" rows={f.invites} render={invitation}/>
    <Group title="届いたフレンド申請" rows={f.requests} render={item=><div className="friend-actions">
      <button className="primary accept-request" disabled={f.busy} onClick={()=>change(item,'accept')}><Check size={17}/>承認する</button>
      <button className="sub decline-request" disabled={f.busy} onClick={()=>change(item,'decline')}>見送る</button>
    </div>}/>
    <Group title="招待中・対戦中" rows={active} render={invitation}/>
    <Group title="フレンド一覧" rows={regular} render={item=><div className="friend-actions">
      <button className="primary choose-game" disabled={f.busy} onClick={()=>show({page:'invite',id:item.id})}><Send size={17}/>対戦に招待</button>
      {unfriend(item)}
    </div>}/>
    <Group title="申請中" rows={f.items.filter(i=>i.status==='outgoing')} render={item=>
      <button className="sub cancel-request" disabled={f.busy} onClick={()=>change(item,'withdraw')}>申請を取り消す</button>}/>
    {f.items.length>0&&<small className="friend-footnote">招待はホームとこの一覧に届きます。画面を開いている間は自動で更新します。</small>}
  </>
}

export function FriendDialog({t,friends:f}:Props){
  const [view,select]=useState<View>({page:t.panel==='notifications'?'notifications':'list'})
  const [message,notice]=useState('')
  const current='id' in view?f.items.find(c=>c.id===view.id):undefined
  const choosing=t.panel==='chooseFriend'||t.panel==='mj-friend'||t.panel==='df-friend'||t.panel==='pk-friend'
  const title=view.page==='notifications'?'通知設定':view.page==='add'?'フレンドを追加':view.page==='remove'?'フレンドを解除':
    view.page==='invite'||choosing?'フレンドを招待':'フレンド'
  const close=()=>{if(!f.busy)t.show(null)}
  function show(next:View){
    t.setError('')
    notice('')
    select(next)
  }
  function done(s:string){
    show({page:'list'})
    notice(s)
  }
  async function remove(){
    if(!current)return
    if((await f.action({op:'remove',id:current.id}))?.ok)done(labels.remove)
  }
  async function choose(kind:GameKind,format?:import('../lib/mahjong/model').Format,options?:import('../lib/daifugo/room').Options|import('../lib/poker/room').Options){
    if(!current||f.busy)return
    await t.invite(current.id,kind,kind==='daifugo'||kind==='poker'?options:kind==='mahjong'?{people:2,level:'normal',format:format??'single'}:undefined)
    void f.refresh()
  }
  return <Modal className="friends-dialog" title={title} key={view.page} close={close} icon={view.page==='notifications'?<Bell size={22}/>:<UsersRound size={23}/>}
    action={f.profile&&view.page==='list'?<button className="icon refresh-friends" aria-label="フレンド一覧を更新" disabled={f.busy||f.refreshing}
      onClick={()=>{notice('');t.setError('');void f.refresh()}}><RefreshCw size={18}/></button>:undefined}>
    <div className="friends-body">
      {!f.profile?<div className="friends-login">
        <div className="friend-empty"><UsersRound size={38}/><h3>部屋番号なしで友だちと対戦</h3>
          <p>ログインすると識別番号でフレンドを追加できます。申請や対戦の招待は、通知設定をオンにするとゲームを閉じていても届きます。</p></div>
        <SignIn friends/>
        <button className="link guest-stay" onClick={close}>ゲストのまま遊ぶ</button>
      </div>:<>
        {f.offline&&<div className="friend-retry" role="alert">一覧を更新できません。接続を確認してください。
          <button className="link" disabled={f.busy||f.refreshing} onClick={()=>void f.refresh()}>再試行</button></div>}
        {message&&<div className="friend-success" role="status"><Check size={18}/>{message}</div>}
        {view.page==='list'&&<FriendList t={t} friends={f} show={show} done={done}/>}
        {view.page==='notifications'&&<PushSettings tag={f.profile.tag}/>}
        {view.page==='add'&&<><MyNumber tag={f.profile.tag}/><AddFriend t={t} friends={f} done={done}/></>}
        {view.page==='invite'&&(current?.status==='friend'&&!current.invite?
          <InviteGame t={t} friends={f} entry={current} choose={choose} initial={t.panel==='pk-friend'?'poker':t.panel==='df-friend'?'daifugo':t.panel==='mj-friend'?'mahjong':choosing?t.selected:undefined}/>:
          <p>相手の状態が変わりました。一覧を確認してください。</p>)}
        {view.page==='remove'&&(current?<><Person player={current.player}/>
          <p>この人とのフレンド登録を解除しますか？ 参加前の招待は取り消されます。始まった対局や成績は残ります。</p>
          <button className="danger remove-friend" disabled={f.busy} onClick={remove}>解除する</button></>:<p>フレンド登録は解除されました。</p>)}
        <Notice text={t.error}/>
        {view.page!=='list'&&<button className="link back-friends" disabled={f.busy} onClick={()=>show({page:'list'})}>一覧に戻る</button>}
      </>}
    </div>
  </Modal>
}
