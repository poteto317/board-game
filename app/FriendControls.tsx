import {useEffect,useState} from 'react'
import {Check,Copy,Search,Send,UserPlus,UsersRound} from 'lucide-react'
import {UnoFriendFields} from './uno/uiBridge'
import {isUnoGameKind} from '../lib/uno/clientBridge'
import type {Options as UnoOptions} from '../lib/uno/room'
import {PokerFields,initialOptions} from './poker/Setup'
import type {Options as PkOptions} from '../lib/poker/room'
import {SetupFields} from './daifugo/Setup'
import type {Options} from '../lib/daifugo/room'
import {formats,type Format} from '../lib/mahjong/model'
import {roomKinds,roomTitles,type RoomKind} from '../lib/roomKinds'
import {tagText,type Player} from '../lib/player/identity'
import {normalizeTag,type Contact,type Invitation} from '../lib/friends/types'
import {Sizes} from './Solo'
import {Art} from './Pieces'
import type {Table,Friends} from './useFriends'

export type Props={t:Table;friends:Friends}

export function FriendButton({t,friends}:{t:Table;friends:Friends}){
  const badge=friends.count
  return <button className="friends-open" aria-label={badge?'フレンド　新着'+badge+'件':'フレンド'}
    title="フレンド" onClick={()=>t.show('friends')} disabled={t.busy}>
    <UsersRound size={19}/><span>フレンド</span>{badge>0&&<b>{badge>99?'99+':badge}</b>}
  </button>
}

export const gameLabel=(i:Invitation)=>(roomTitles[i.kind]??'')+(i.size?' '+i.size+'路':'')
export function FriendNews({t,friends:f}:Props){
  const first=f.highlight
  if(!first||f.offline)return null
  const {invite,player}=first
  const waiting=invite?.status==='sent',playing=invite?.status==='playing'
  const title=invite?gameLabel(invite)+(playing?'・対戦中':waiting?'・参加待ち':'の招待'):'フレンド申請'
  async function resume(){
    if(!invite)return
    await t.invited('openInvite',invite.id)
    void f.refresh()
  }
  return <aside className="friend-news" aria-label="フレンドのお知らせ">
    {invite?<Art kind={invite.kind}/>:<UserPlus size={24}/>}
    <div aria-live="polite">
      <b>{title}{f.count>1&&<small>ほか{f.count-1}件</small>}</b>
      <span>{player.name} <bdi>{tagText(player.tag)}</bdi></span>
    </div>
    {waiting||playing?<button className="sub" onClick={resume} disabled={t.busy}>{waiting?'待機画面へ':'対戦に戻る'}</button>:
      <button className="sub" onClick={()=>t.show('friends')} disabled={t.busy}>確認する</button>}
  </aside>
}

export function Person({player}:{player:Player}){
  return <div className="friend-person">
    <span className="friend-avatar" aria-hidden="true">{[...player.name][0]}</span>
    <div><bdi><b>{player.name}</b></bdi><small>{tagText(player.tag)}</small></div>
  </div>
}

export function MyNumber({tag}:{tag:string}){
  const [state,setState]=useState<'copied'|'fallback'>()
  useEffect(()=>{
    if(state!=='copied')return
    const timer=window.setTimeout(()=>setState(undefined),2300)
    return ()=>window.clearTimeout(timer)
  },[state])
  const number=tagText(tag)
  async function copy(){
    try{await navigator.clipboard.writeText(number);setState('copied')}catch{setState('fallback')}
  }
  return <div className="my-number">
    <div><small>自分の識別番号</small><bdi>{number}</bdi></div>
    <button className="sub" aria-label="自分の識別番号をコピー" onClick={copy}>
      {state==='copied'?<Check size={17}/>:<Copy size={17}/>}
      <span role="status">{state==='copied'?'コピー済み':'コピー'}</span>
    </button>
    {state==='fallback'&&<small role="status">番号を長押しするか、選択してコピーしてください。</small>}
  </div>
}

export function AddFriend({t,friends:f,done}:Props&{done:(s:string)=>void}){
  const [value,edit]=useState('')
  const [person,found]=useState<Player>()
  const number=normalizeTag(value)
  const known=number?f.items.find(c=>c.player.tag===number):undefined
  async function lookup(){
    if(f.busy)return
    if(!number){t.setError('識別番号を10文字の英数字で入力してください。');return}
    if(number===f.profile?.tag){t.setError('自分の番号です。相手の識別番号を入力してください。');return}
    found(undefined)
    const data=await f.action({op:'find',tag:number})
    if(data?.player)found(data.player)
  }
  async function send(){
    if(!person||number!==person.tag)return
    if((await f.action({op:'request',tag:number}))?.ok)done(person.name+'さんにフレンド申請を送りました。')
  }
  return <section className="friend-add">
    <form onSubmit={e=>{e.preventDefault();void lookup()}}>
      <label htmlFor="friend-tag">相手の識別番号</label>
      <div>
        <input id="friend-tag" value={value} maxLength={32} placeholder="#ABCDE-12345" autoCapitalize="characters"
          autoCorrect="off" spellCheck={false} autoComplete="off" enterKeyHint="search" disabled={f.busy}
          onChange={e=>{edit(e.target.value);found(undefined);t.setError('')}}/>
        <button className="primary" type="submit" disabled={!value.trim()||f.busy}><Search size={18}/>検索</button>
      </div>
      <small>「#」と「-」は省略できます。</small>
    </form>
    {known?<div className="friend-found"><Person player={known.player}/><p role="status">
      {known.status==='friend'?'すでにフレンドです。':known.status==='incoming'?'この人から申請が届いています。':'この人には申請済みです。'}
    </p></div>:person&&<div className="friend-found">
      <Person player={person}/>
      <p>相手にあなたのゲーム用の名前と識別番号が届きます。</p>
      <button className="primary request-friend" disabled={f.busy} onClick={send}><UserPlus size={18}/>フレンド申請を送る</button>
    </div>}
  </section>
}

export function InviteGame({t,friends:f,entry,choose,initial}:Props&{entry:Contact;choose:(kind:RoomKind,format?:Format,options?:Options|PkOptions|UnoOptions)=>void;initial?:RoomKind}){
  const [selected,select]=useState<RoomKind|undefined>(initial)
  const [format,setFormat]=useState<Format>('single')
  const [poker,configurePoker]=useState<PkOptions>({...initialOptions,people:2})
  const [uno,configureUno]=useState<UnoOptions>({count:2,people:2,level:'normal'})
  const [options,configure]=useState<Options>({people:2,count:4,level:'normal',rules:t.df.rules})
  return <div className="challenge">
    <Person player={entry.player}/>
    <b>対戦するゲームを選ぶ</b>
    <div className="friend-games" role="group" aria-label="対戦するゲーム">
      {roomKinds.map(kind=><button key={kind} className={'friend-game '+kind} aria-pressed={selected===kind}
        disabled={f.busy} onClick={()=>{t.setError('');select(kind)}}>
        <Art kind={kind}/><b>{roomTitles[kind]??''}</b>
        {selected===kind&&<Check size={18}/>}
      </button>)}
    </div>
    {selected==='mahjong'&&<div className="mj-form"><div className="mj-segment">{(Object.keys(formats) as Format[]).map(k=>
      <button key={k} aria-pressed={k===format} onClick={()=>setFormat(k)}>{formats[k]}</button>)}</div>
      <small>フレンドと2人で対戦します。残り2席はCPUです。</small></div>}
    {selected==='poker'&&<PokerFields disabled={f.busy} mode="friend" settings={poker} change={configurePoker}/>}
    <UnoFriendFields selected={selected} disabled={f.busy} settings={uno} change={configureUno}/>
    {selected==='daifugo'&&<SetupFields mode="friend" t={t} settings={options} change={configure}/>}
    {selected==='go'&&<Sizes t={t}/>}
    {selected==='tag'?<small>招待は10分間有効です。待機室でもフレンドを追加して、2〜4人で対戦できます。</small>:
      <small>招待は24時間有効です。{selected==='speed'||selected==='hockey'?'2人が準備完了を押すと試合が始まります。':'相手が参加すると対局が始まります。'}</small>}
    <button className="primary send-invite" disabled={!selected||f.busy} onClick={()=>selected&&choose(selected,format,isUnoGameKind(selected)?uno:selected==='poker'?poker:{...options,rules:t.df.rules})}>
      <Send size={18}/>{selected?(roomTitles[selected]??'')+(selected==='go'?' '+t.goSize+'路':'')+'に招待する':'ゲームを選んでください'}
    </button>
  </div>
}
