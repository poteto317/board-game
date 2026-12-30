import {ChevronRight,Crown,FastForward,Flag,History,House,Lock,RotateCcw,RotateCw,SlidersHorizontal,Trophy,UserRound} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {face,suits} from '../../lib/daifugo/cards'
import {active,titleOf} from '../../lib/daifugo/ranks'
import {reversed,sequence,type Cleared} from '../../lib/daifugo/model'
import {cutName,presetTitle} from '../../lib/daifugo/rules'
import {latestClear,type View} from '../../lib/daifugo/view'
import {Notice} from '../Match'
import {usePlayer} from '../usePlayer'
import {Card,Cards} from './Cards'
import {Controls,playName} from './Controls'
import type {DfProps} from './Setup'

function seatState(v:View,i:number){
  if(v.winners.includes(i))return (v.winners.indexOf(i)+1)+'位'
  if(v.resigned.includes(i))return '投了'
  if(v.fallen===i)return '都落ち'
  if(v.losers.includes(i))return (v.count-v.losers.indexOf(i))+'位'
  return v.passed.includes(i)?'パス':i===v.turn?'手番':''
}
function ClearedPile({cut,names}:{cut:Cleared;names:string[]}){
  return <div className="df-cleared">
    <div className="df-pile">{cut.cards.map(id=><Card id={id} key={id}/>)}</div>
    <strong>{cutName(cut.rule)} ・ 流れた札（{names[cut.owner]}）</strong>
  </div>
}
function Felt({v,names,shared}:{v:View;names:string[];shared:boolean}){
  const {lock,pile,direction}=v
  const cut=latestClear(v)
  const last=v.log.at(-1)
  const marks=lock.suits??lock.required
  const alerts=[v.rev?'革命':v.custom?'特別な強さ':'',v.back?'11バック':'',v.frozen?'革命不可':'',
    marks?.length?marks.map(s=>suits[s]).join('')+(lock.suits?'縛り':'を含む'):'',
    lock.red!==undefined?'赤'+lock.red+'枚縛り':'',lock.gap?'数字 ＋'+lock.gap:'',lock.face?'絵札禁止':'',
    lock.sealed?'鉄壁':'',v.ace!==undefined?names[v.ace]+'が次の親':''].filter(Boolean)
  const sequenceLabel=sequence(v).filter(n=>n!==16||v.rules.includes('joker')).map(n=>n===16?'★':face(n)).join(' ')
  return <section className="df-felt" aria-label="場">
    <div className="df-seats">
      {names.map((name,i)=>{
        const status=seatState(v,i)
        return <div className="df-seat" key={i} data-turn={v.turn===i} data-done={!active(v,i)}>
          <div><b>{name}</b>{!shared&&i===v.seat&&name!=='あなた'&&<UserRound size={13} aria-label="あなた"/>}</div>
          <span>{active(v,i)&&<><i className="df-back"/>{v.counts[i]}枚</>}<strong>{status}</strong></span>
          {v.previous.length>0&&<small>{titleOf(v.count,v.previous.indexOf(i))}</small>}
        </div>
      })}
    </div>
    <div className="df-strength">
      <span>{direction===1?<RotateCw size={16}/>:<RotateCcw size={16}/>}{direction===1?'順回り':'逆回り'}</span>
      <span className={reversed(v)||v.custom?'flipped':''}>弱 <b>{sequenceLabel}</b> 強</span>
    </div>
    {alerts.length>0&&<div className="df-alerts">{alerts.map(x=><span key={x}>{x}</span>)}</div>}
    <div className="df-center" key={pile?.key??'free'}>
      {pile?<><div className="df-pile">{pile.cards.map(id=><Card id={id} key={id}/>)}</div>
        <small>{names[v.owner!]} ・ {playName(v,pile)}</small></>:
        cut?<><ClearedPile cut={cut} names={names}/>
          <small>場は空です{!v.waiting&&' ・ '+names[v.turn]+'から'}</small></>:
        <><Crown size={36} strokeWidth={1.35}/><b>{v.waiting==='exchange'?'札を交換中':names[v.turn]+'から'}</b></>}
    </div>
    <div className="df-last" aria-live="polite">{last?<>{names[last.seat]}　{last.text}</>:'全員に手札を配りました'}</div>
  </section>
}

function End({t}:DfProps){
  const {df}=t
  const v=df.current!,live=df.live,people=df.options!.people
  const player=usePlayer()
  const voted=live?.votes.includes(v.seat)
  return <section className="df-end">
    <Crown size={44}/><h2>{df.shared?'ゲーム終了':titleOf(v.count,v.order!.indexOf(v.seat))+'・'+(v.order!.indexOf(v.seat)+1)+'位'}</h2>
    <ol className="df-standings">
      {v.order!.map((seat,i)=><li key={seat} data-you={!df.shared&&v.seat===seat}>
        <b>{i+1}位</b><span>{df.names[seat]}</span>
        <small>{v.fallen===seat?'都落ち':v.resigned.includes(seat)?'投了':v.losers.includes(seat)?'失格':''}</small>
        <strong>{titleOf(v.count,i)}</strong>
      </li>)}
    </ol>
    {v.resigned.length?<p>投了があったため、この卓は終了です。</p>:
      <><p>{live?'参加者全員の同意で、':'今の順位を引き継いで、'}同じルールでもう1ゲーム。{live&&'（'+live.votes.length+'/'+people+'人）'}</p>
        <button className="primary" disabled={t.busy||voted||t.offline} onClick={()=>live?t.submitDaifugo('next'):df.advance()}>
          {voted?'ほかの人を待っています':'次のゲーム'}<ChevronRight size={18}/></button></>}
    <div className="row">{player&&(live||df.session?.mode==='cpu')&&<button className="link" onClick={()=>t.show('results')}><Trophy size={17}/>対戦成績</button>}
      <button className="link" onClick={t.home} disabled={t.busy}><House size={17}/>ホームに戻る</button></div>
  </section>
}

export function DaifugoTable({t}:DfProps){
  const {df}=t
  const {current:v,session,live,names,comment,shared,thinking,options}=df
  if(!v||!options)return null
  const round=live?.round??session!.round
  const enabled=v.seat===v.turn&&!thinking&&!v.order&&!comment&&!df.curtain
  const cut=latestClear(v)
  const stage=df.curtain?'curtain':comment?'note':v.order?'end':enabled?v.ask?'ask':'play':'wait'
  const canSpeed=!shared&&session?.mode==='cpu'&&!v.order
  return <main className="df-table" data-ply={v.ply} data-stage={stage} data-round={round}>
    <div className="df-bar">
      <div><h1>大富豪</h1><small>第{round}ゲーム ・ {live?live.invitation?'フレンド':'部屋 '+live.code:
        shared?'1台で交代':session?.mode==='coach'?'解説付き練習':'CPU '+levelNames[options.level]}</small></div>
      <button className="df-tag" aria-label={'ローカルルール '+options.rules.length+'件'} onClick={()=>t.show('df-rules')}>
        <SlidersHorizontal size={17}/>{presetTitle(options.rules)}・{options.rules.length}</button>
    </div>
    <Notice text={t.error}/>
    {live&&t.offline&&<p className="df-warning">再接続しています…</p>}
    {df.failed&&<p className="df-warning">設定または結果をアカウントに保存できませんでした。</p>}
    {df.error&&<p className="df-warning" role="alert">{df.error} <button onClick={df.retry}>再試行</button></p>}
    {df.curtain?<section className="df-curtain">
      {cut&&<ClearedPile cut={cut} names={names}/>}
      <Lock size={36}/><h2>{names[v.turn]}の番です</h2><p>次の人に端末を渡してください。<br/>ほかの人に見えないように開きましょう。</p>
      <button className="primary" onClick={df.openHand}>手札を見る</button>
    </section>:stage==='end'?<End t={t}/>:<>
      <Felt v={v} names={names} shared={!!shared}/>
      {comment?<div className="df-commentary">
        <b>{names[comment.seat]}の手</b><p>{comment.reason}</p>
        {comment.target!==undefined&&<b>{names[comment.target]}</b>}
        {comment.cards&&<Cards cards={comment.cards}/>}
        <button className="primary" onClick={df.go}>次の手へ<ChevronRight size={18}/></button>
      </div>:shared&&thinking?<p className="df-wait">CPUが考えています…</p>:
        <Controls key={[live?.table??session?.id,round,v.ply,v.seat].join('-')} v={v} names={names} enabled={enabled}
          busy={t.busy||t.offline||!!t.panel} solo={!!session&&!shared}
          send={move=>live?t.submitDaifugo('move',move):df.act(move)}/>}
    </>}
    <div className="df-tools">
      <button className="link" disabled={!v.log.length} onClick={()=>t.show('df-log')}><History size={17}/>直近の手</button>
      {canSpeed&&<button aria-pressed={df.fast} onClick={()=>df.speed(!df.fast)} className="link"><FastForward size={17}/>早送り{df.fast?' ON':''}</button>}
      {enabled&&<button className="link" disabled={t.busy||t.offline} onClick={()=>t.show('df-resign')}><Flag size={16}/>投了</button>}
      <button className="link" disabled={t.busy} onClick={()=>v.order?t.home():t.show('df-leave')}><House size={17}/>ホーム</button>
    </div>
  </main>
}
