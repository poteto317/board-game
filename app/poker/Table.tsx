import {FastForward,History,House,LockKeyhole,UserRound} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {best,handName} from '../../lib/poker/hand'
import {bigSeat,smallSeat,stages,total,variants} from '../../lib/poker/model'
import type {View} from '../../lib/poker/view'
import {Card,Cards} from '../daifugo/Cards'
import {Notice} from '../Match'
import {usePlayer} from '../usePlayer'
import {Actions} from './Actions'
import {actionText,RoleButton} from './Guide'
import type {PokerProps} from './Setup'
import {Showdown} from './Showdown'

function Chip(){
  return <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle r="13" cx="14" cy="14" fill="#d67a30" stroke="#ffdd98"/>
    <circle r="11" cx="14" cy="14" strokeWidth="3.5" stroke="#fff1b9" strokeDasharray="4.32 4.32"/>
    <circle r="8" cx="14" cy="14" fill="#9e421d" stroke="#ffd283"/>
    <path d="M14 8L18.5 14L14 20L9.5 14Z" fill="#ffeab1"/>
  </svg>
}

function Seats({v,names}:{v:View;names:string[]}){
  return <div className="pk-seats" data-count={v.count}>
    {names.map((name,i)=>{
      const blind=i===bigSeat(v)?'BB':i===smallSeat(v)?'SB':''
      const status=v.folded[i]?'フォールド':v.stage==='draw'&&v.exchanged[i]?'交換済み':
        !v.stack[i]?'全額 '+v.paid[i]:v.turn===i?'手番':v.street[i]?v.street[i]+'点':v.acted[i]===0?'チェック':''
      return <div key={i} className="pk-seat" data-turn={v.turn===i} data-fold={v.folded[i]} data-you={v.seat===i}>
        <div><b title={name}>{v.seat===i&&name!=='あなた'&&<UserRound size={14} aria-label="あなた"/>}{name}</b>
          <span>{v.dealer===i&&<i>親</i>}{blind&&<i>{blind}</i>}</span></div>
        <div><strong aria-label={'残り'+v.stack[i]+'点'}>{v.stack[i].toLocaleString('ja-JP')}</strong>
          <small>{status}</small></div>
      </div>
    })}
  </div>
}

function Felt({v,names,used}:{v:View;names:string[];used:number[]}){
  const last=v.log.at(-1)
  return <section className="pk-felt" aria-label="卓">
    <Seats v={v} names={names}/>
    <div className="pk-center">
      <div className="pk-total"><Chip/>ポット <strong>{total(v.paid).toLocaleString('ja-JP')}</strong>点</div>
      <div className="pk-stage">
        <b>{v.variant==='draw'&&v.stage==='preflop'?'交換前':stages[v.stage]}</b>
        {!v.result&&v.stage!=='draw'&&<span>現在 {v.price}点</span>}
      </div>
    </div>
    {v.variant==='holdem'?<div className="pk-board" aria-label="場のカード">
      {['♠','♥','♦','♣','♠'].map((s,i)=>{
        const id=v.board[i]
        return id===undefined?<span key={i} className="pk-slot" aria-hidden="true">{s}</span>:
          <span key={'c'+id} data-best={used.includes(id)}><Card id={id}/></span>
      })}
    </div>:<div className="pk-draw-info">
      <div className="pk-backs" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i}/>)}</div>
      <span>{v.stage==='preflop'?'このベットのあと、1回交換できます':
        v.stage==='draw'?v.exchanged.filter(Boolean).length+'人が交換を完了':'交換後の5枚で勝負します'}</span>
    </div>}
    <p className="pk-last" aria-live="polite">{last&&<>{names[last.seat]}　{actionText(last)}</>}</p>
  </section>
}

export function PokerTable({t}:PokerProps){
  const {pk}=t
  const {current:v,session,live,names,comment,shared,curtain,thinking,options}=pk
  const player=usePlayer()
  if(live&&!v&&live.game.outcome)return <main className="pk-table">
    <section className="pk-vote-wait pk-final">
      <h1>{variants[live.options.variant]}</h1>
      <h2>次のハンドに同意済み</h2>
      <p role="status">{t.offline?'再接続しています…':'ほかの人を待っています'} ・ {live.votes.length} / {live.options.people}人</p>
      <p>全員が同意したら、この席で自動的に始まります。画面を閉じたり再読み込みしたりすると、席を失います。</p>
      <button className="link" disabled={t.busy} onClick={t.home}><House size={17}/>ホームに戻る</button>
    </section>
  </main>
  if(!v||!options)return null
  const round=live?.round??session!.round
  const enabled=v.seat===v.turn&&!thinking&&!v.result&&!comment&&!curtain
  const stage=curtain?'curtain':comment?'note':v.result?'end':enabled?v.stage==='draw'?'draw':'bet':'wait'
  const all=v.board.concat(v.hand)
  const high=v.hand.length&&all.length>=5?best(all):null
  const used=high&&v.variant==='holdem'?high.cards:[]
  const sharedOnly=used.length&&used.every(c=>v.board.includes(c))
  const heading=v.seat<0?'':v.folded[v.seat]?'フォールド済み':
    high?handName(high)+(sharedOnly?'（場の5枚）':''):'手札'
  const waiting=thinking?'が考えています':v.stage==='draw'?'が交換中です':'の番です'
  return <main className="pk-table" data-stage={stage} data-round={round} data-ply={v.log.length}>
    <div className="pk-bar">
      <div><h1>{variants[v.variant]}</h1>
        <small>ハンド {round} ・ {live?live.invitation?'フレンド':'部屋 '+live.code:
          shared?'1台で交代':session?.mode==='coach'?'解説付き練習':'CPU '+levelNames[options.level]}{!live&&' ・ 10 / 20'}</small>
        {live&&<small className="pk-place"><b>あなたは{v.seat+1}番席</b><span>SB 10 / BB 20</span></small>}
      </div>
      <RoleButton open={()=>t.show('pk-roles')}/>
    </div>
    <Notice text={t.error}/>
    {live&&t.offline&&<p className="df-warning">再接続しています…</p>}
    {pk.failed&&<p className="df-warning" role="alert">結果を保存できませんでした。</p>}
    {pk.error&&<p className="df-warning" role="alert">{pk.error}<button onClick={pk.retry}>再試行</button></p>}
    {curtain?<section className="pk-curtain">
      <LockKeyhole size={35}/><h2>{names[v.turn]}の番です</h2>
      <p>手札を隠しています。<br/>端末を受け取ってから開いてください。</p>
      <button className="pk-gold" onClick={pk.openHand}>手札を見る</button>
    </section>:stage==='end'?
      <Showdown v={v} names={names} next={live?()=>t.submitPoker('next'):pk.advance}
        home={t.home} records={player&&(live||session?.mode==='cpu')?()=>t.show('results'):undefined}
        votes={live?.votes} people={options.people} busy={t.busy} offline={t.offline}/>:<>
      <Felt v={v} names={names} used={used}/>
      {comment?<div className="pk-comment">
        <b>{names[comment.seat]}の手 ・ {comment.action}</b>
        {comment.cards&&comment.cards.length>0&&<div><small>あなたが交換した札</small><Cards cards={comment.cards}/></div>}
        <p>{comment.reason}</p>
        {v.hand.length>0&&<div><small>あなたの手札</small><Cards cards={v.hand}/></div>}
        <button className="pk-gold" onClick={pk.go}>次の手へ</button>
      </div>:<>
        <div className="pk-turn" role="status" data-active={enabled}>
          {enabled?names[v.turn]+'の番です':names[v.turn]+waiting+'…'}
        </div>
        {(!shared||!thinking)&&<Actions key={[live?.table??session?.id,round,v.log.length,v.seat].join('-')}
          v={v} enabled={enabled} solo={!!session&&!shared} busy={t.busy||t.offline||!!t.panel}
          heading={heading} best={used} send={live?move=>t.submitPoker('move',move):pk.act}/>}
      </>}
    </>}
    <div className="pk-tools">
      <button className="link" onClick={()=>t.show('pk-log')}><History size={17}/>履歴</button>
      {session?.mode==='cpu'&&!v.result&&<button className="link" aria-pressed={pk.fast}
        onClick={()=>pk.speed(!pk.fast)}><FastForward size={17}/>早送り{pk.fast?' ON':''}</button>}
      {!v.result&&<button className="link" onClick={()=>t.show('pk-leave')} disabled={t.busy}><House size={17}/>ホーム</button>}
    </div>
  </main>
}
