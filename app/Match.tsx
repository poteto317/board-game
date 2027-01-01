import {useMemo,useState} from 'react'
import {Field} from './Field'
import { GoBoard, GoTotals, GoButtons, ShogiBoard, ShogiDeclare, Koma } from './JapaneseBoards'
import { RotateCw, BookOpen, Flag, Undo2, Repeat2, Trophy, House, WifiOff, CircleAlert } from 'lucide-react'
import { Chessman } from './Pieces'
import { ladderOf } from '../lib/cpu/ladder'
import { strengthName } from '../lib/cpu/opponent'
import { Bot } from './Solo'
import { other, score, sideName, titles, type Position, type Side } from '../lib/game'
import type {useTable} from './useTable'
import {ResultLink} from './Results'
import {useHintsEnabled} from './Settings'
import {useHint} from './useHint'
import {HintButton,HintPanel} from './Hint'
import {Board,Diagram} from './ReviewBoard'
import {CoachCard,goAdvice,useCoach,useCoachAdvance} from './Coach'
import {hintPlaces} from '../lib/places'
import {usePlayer} from './usePlayer'
import {tagText} from '../lib/player/identity'
import {usePlaces} from './Places'

type Table=ReturnType<typeof useTable>
export function Notice({text}:{text:string}){
  if(!text)return null
  return <p role="alert" className="notice"><CircleAlert size={18}/>{text}</p>
}
function status(pos:Position,side?:Side,cpu=false){
  if(pos.outcome){
    const {winner}=pos.outcome
    if(winner===null)return '引き分け'
    if(side===undefined)return sideName(pos.kind,winner)+'の勝ち'
    return side===winner?'あなたの勝ち':cpu?'CPUの勝ち':'相手の勝ち'
  }
  if(pos.go?.review)return '地の確認'
  if(side===undefined)return sideName(pos.kind,pos.turn)+'の番'
  return pos.turn===side?'あなたの番':cpu?'CPUが考え中':'相手の番'
}
function instruction(pos:Position,side?:Side,cpu=false){
  const {kind,outcome,passed,check,turn}=pos
  if(outcome)return outcome.reason
  if(pos.go?.review){
    if(cpu)return '死に石やセキを確認し、結果を確定してください。'
    if(side!==undefined&&pos.go.review.agreed.includes(side))return '相手の同意で終局します。'
    if(side!==undefined&&pos.go.review.agreed.includes(other(side)))return '相手が同意しました。'
    return '死に石は石を、セキの地は空点をタップ。同じ場所を押すと戻せます。'
  }
  if(cpu&&pos.go?.passes)return turn===side?'CPUがパスしました。パスすると地を確認します。':'CPUもパスして地の確認に進みます。'
  if(cpu&&passed!==undefined)return side===passed?'置ける場所がないため、CPUが続けて打ちます。':'CPUは自動パス。続けて打てます。'
  if(pos.go?.passes)return sideName(kind,other(turn))+'がパスしました。続けてパスすると地を確認します。'
  if(pos.shogi&&check!==undefined)return '王手！ '+sideName(kind,turn)+'は玉を守ってください。'
  if(passed!==undefined)return sideName(kind,passed)+'は自動パス。'+sideName(kind,turn)+'が続けて打ちます。'
  if(check!==undefined)return 'チェック！ '+sideName(kind,turn)+'のキングが狙われています。'
  if(cpu&&turn!==side)return 'CPUの手を待っています。'
  if(side!==undefined&&turn!==side)return '相手の手を待っています。'
  if(pos.go)return pos.go.n>9?'交点を選び、もう一度タップして確定します。':'線の交点に打ちます。打たないときはパス。'
  if(pos.shogi)return '盤上の駒や持ち駒を選び、行き先をタップします。'
  return kind==='chess'?'駒を選び、移動先をタップします。':kind==='reversi'?'丸い印のあるマスに置けます。':'線の交点に石を置きます。'
}

export function Match({t,pos}:{t:Table;pos:Position}){
  const player=usePlayer()
  const {live,local,busy,offline}=t
  const {kind,turn,outcome}=pos
  const [flipped,setFlipped]=useState(false)
  const cpu=local?.cpu,side=live?.side??cpu?.human
  const waiting=side!==undefined&&side!==turn&&!pos.go?.review
  const card=useCoach(local,pos)
  const {advance,guard}=useCoachAdvance(t.advanceCoach)
  const shown=card?.board??pos
  const disabled=busy||!!waiting||!!outcome||!!card
  const canHint=useHintsEnabled()&&!!cpu&&!live&&!outcome&&!card&&!pos.go?.review
  const hintEnabled=canHint&&!disabled&&!t.thinking&&!t.cpuFailed&&!t.panel
  const hint=useHint(pos,hintEnabled)
  const advice=hint.current?.result
  const reverse=(kind==='shogi'||kind==='chess')&&side===1
  const guide=usePlaces(useMemo(()=>hintPlaces(pos,advice),[pos,advice]))
  const overlay=advice&&advice.move.to>=0&&<Diagram pos={pos} reverse={reverse} guide={guide}
    marks={{view:'better',move:advice.move,better:advice.move}}/>
  const boardKey=[kind,live?.round,pos.ply,Number(!!outcome),live?.version].join('/')
  const scores=score(shown)
  const voted=live?.rematch.includes(live.side)
  const sides:Side[]=side!==undefined?[side,other(side)]:[0,1]
  const isDone=!!outcome
  return <main onClickCapture={local?.coach?guard:undefined} data-hint-control={advice?.move.control} className={'match '+kind+(pos.go?.review?' counting':'')+(cpu?' solo':'')+(local?.coach?' coached':'')+(card?' explaining':'')}>
    <section className="match-heading">
      <div><h1>{titles[kind]}{pos.go&&<small> {pos.go.n}路</small>}</h1><span className="match-mode">{live?live.invitation?'フレンド対戦':'部屋 '+live.code:cpu?<><Bot level={cpu.level}/>{(local?.coach?'解説付き練習・':local?.practice?'練習・':'CPU・')+strengthName(kind,cpu)}</>:'1台で対戦'}</span></div>
      <div className="board-tools">
        {kind==='shogi'&&local&&!cpu&&<button className="icon" aria-label="盤を反転" title="盤を反転" onClick={()=>setFlipped(!flipped)}><RotateCw size={19}/></button>}
        <button className="link" onClick={()=>t.show('rules')}><BookOpen size={18}/>遊び方</button>
      </div>
    </section>
    <div className="game-layout">
      <aside className="game-info">
        {live&&(live.opponent||player)&&<div className="match-opponent">
          <span>対戦相手</span>
          <b>{live.opponent?.name??'ゲスト'}</b>
          {live.opponent&&<span>{tagText(live.opponent.tag)}</span>}
        </div>}
        <div className="seats">
          {sides.map(s=>{
            const light=sideName(kind,s)==='白'
            return <div key={s} className={'seat '+((shown.outcome?shown.outcome.winner:card?card.step.actor:turn)===s?'active':'')}>
              {kind==='shogi'?<Koma piece={s?'wk':'bk'}/>:kind==='chess'?<Chessman piece={light?'wk':'bk'}/>:<span className={'stone '+(light?'w':'b')}/>}
              <span>{side!==undefined?s===side?'あなた':cpu?'CPU':'相手':s?'後手':'先手'}{(kind!=='shogi'||side!==undefined)&&<small>{sideName(kind,s)}</small>}</span>
              {shown.go&&<span className="go-captures">取石 {shown.go.captures[s]}</span>}
              {kind==='reversi'&&<b>{scores[s]}</b>}
            </div>
          })}
        </div>
        {card&&!outcome?<div className="coach-view" role="status">
          {card.label}
        </div>:<div className="state" role="status">
          <div className={'turn-row'+(canHint?' has-hint':'')}>
            <h2>{outcome&&outcome.winner!==null&&<Trophy size={24}/>} {t.cpuFailed?'CPUの対戦を中断':status(pos,side,!!cpu)}{t.thinking&&!t.cpuFailed&&<i className="waiting-dots" aria-hidden="true"><i/><i/><i/></i>}</h2>
            <span>{pos.ply}手</span>
            {canHint&&<HintButton hint={hint} enabled={hintEnabled}/>}
          </div>
          {hint.current?<HintPanel hint={hint} pos={pos} reverse={reverse} guide={guide}/>:
            <p>{t.cpuFailed?'再試行または一手戻すことができます。':!outcome&&goAdvice(local)||instruction(pos,side,!!cpu)}</p>}
        </div>}
        {card&&<CoachCard card={card} advance={advance}/>}
        {shown.go?.review&&<GoTotals pos={shown}/>}
      </aside>
      {card?<Board pos={shown} reverse={reverse} guide={card.guide} marks={card.step.move.to<0?undefined:card.example?{
        view:'reply',move:card.note.move,reply:card.step.move
      }:{
        view:'better',move:card.step.move,better:card.step.move
      }}/>:
       kind==='go'?<GoBoard overlay={overlay} key={boardKey} t={t} pos={pos} disabled={disabled}/>:
       kind==='shogi'?<ShogiBoard overlay={overlay} hintDrop={advice?.move.drop} key={boardKey} t={t} pos={pos} disabled={disabled} reverse={side!==undefined?side===1:flipped}/>:
      <Field overlay={overlay} key={[kind,live?.round,Number(isDone)].join('/')} pos={pos} disabled={busy||!!waiting||isDone} reverse={kind==='chess'&&side===1} move={t.move}/>}
      <div className="match-actions">
        {offline&&<p className="sync"><WifiOff size={18}/>再接続しています…</p>}
        {t.panel===null&&<Notice text={t.error}/>}
        {t.cpuFailed&&<button className="primary" onClick={t.retryCpu}>もう一度試す</button>}
        {!outcome&&!card&&pos.go&&<GoButtons t={t} pos={pos}/>}
        {!outcome&&!card&&pos.shogi&&<ShogiDeclare t={t} pos={pos}/>}
        {outcome&&<ResultLink key={local?.id??live?.finished?.id} t={t}/>}
        {outcome&&live&&!voted&&live.rematch.length>0&&<p>相手が再戦を希望しています。</p>}
        {outcome&&<button className="primary" disabled={busy||voted} onClick={()=>live?t.submit('rematch'):t.replay()}>
          <Repeat2 size={20}/>{voted?'相手の返事を待っています':live?'先後を交代して再戦':local?.coach?'もう一度練習する':local?.practice?'同じ局面から再戦':'もう一度遊ぶ'}
        </button>}
        {cpu&&outcome&&<button className="sub change-level" onClick={()=>{
          if(local?.coach){t.home();t.open(kind,true);t.openCoachSetup(ladderOf(kind)?local.cpu:undefined,pos.go?.n);return}
          if(local?.practice){t.show('practice');return}
          t.home();if(pos.go)t.setGoSize(pos.go.n);t.open(kind,true)
        }}>強さ・手番を変更</button>}
        <div className="row">
          {local&&!outcome&&<button className="sub" onClick={t.undo} disabled={!local.history.length}><Undo2 size={19}/>一手戻す</button>}
          {!outcome&&<button className="sub" disabled={busy} onClick={()=>t.show('resign')}><Flag size={18}/>投了</button>}
          <button className="sub" disabled={busy} onClick={()=>outcome?t.home():t.show('leave')}><House size={18}/>ホーム</button>
        </div>
      </div>
    </div>
  </main>
}
