import { useState, useMemo, useRef, type KeyboardEvent } from 'react'
import { GoBoard, GoTotals, GoButtons, ShogiBoard, ShogiDeclare, Koma } from './JapaneseBoards'
import { RotateCw, BookOpen, Flag, Undo2, Repeat2, Trophy, House, WifiOff, CircleAlert } from 'lucide-react'
import { Chessman, pieceNames } from './Pieces'
import { levelNames } from '../lib/cpu/level'
import { Bot } from './Solo'
import { other, score, promotionNeeded, sideName, legal, titles, size, square, type Position, type Side, type Action } from '../lib/game'
import type {useTable} from './useTable'
import {Modal} from './Modal'
import {ResultLink} from './Results'

type Table=ReturnType<typeof useTable>
export function Notice({text}:{text:string}){
  if(!text)return null
  return <p role="alert" className="notice"><CircleAlert size={18}/>{text}</p>
}
function Field({pos,disabled,reverse,move}:{pos:Position;disabled:boolean;reverse:boolean;move:(action:Action)=>void}){
  const [from,setFrom]=useState<number>()
  const [pending,setPending]=useState<Action>()
  const [focus,setFocus]=useState(-1)
  const grid=useRef<HTMLDivElement>(null)
  const {cells,kind,last}=pos
  const n=size(kind),chess=kind==='chess',go=kind==='gomoku'
  const choices=useMemo(()=>new Set(legal(pos,from)),[pos,from])
  const mine=pos.turn===0?'w':'b'
  const display=(i:number)=>reverse?cells.length-1-i:i
  const canClick=(i:number)=>!disabled&&!pos.outcome&&(choices.has(i)||chess&&cells[i][0]===mine)
  function tap(i:number){
    if(disabled||pos.outcome)return
    if(chess&&cells[i][0]===mine){setFrom(from===i?undefined:i);return}
    if(!choices.has(i)){setFrom(undefined);return}
    if(chess&&from!==undefined){
      const action={from,to:i}
      if(promotionNeeded(pos,from,i)){setPending(action);return}
      move(action)
    }else move({to:i})
    setFrom(undefined)
  }
  function navigate(e:KeyboardEvent,i:number){
    if(e.key==='Escape'){setFrom(undefined);return}
    const k=display(i), x=k%n, y=Math.floor(k/n)
    const target:Record<string,number>={ArrowLeft:x>0?k-1:k,ArrowRight:x<n-1?k+1:k,ArrowUp:y>0?k-n:k,ArrowDown:y<n-1?k+n:k}
    if(target[e.key]===undefined)return
    e.preventDefault()
    const next=display(target[e.key])
    setFocus(next)
    grid.current?.querySelector<HTMLButtonElement>('[data-idx="'+next+'"]')?.focus()
  }
  const first=focus===-1?(go?112:chess?(reverse?12:52):legal(pos)[0]??0):focus
  return <div className={'board-frame '+kind}>
    <div ref={grid} aria-label={titles[kind]+'の盤面'} role="group" className="grid">
      {cells.map((_,j)=>{
        const i=display(j), v=cells[i], x=i%n, y=Math.floor(i/n)
        const active=canClick(i)
        const isLast=last?.to===i
        const hint=!go&&!disabled&&choices.has(i)
        const star=go&&((x===7&&y===7)||([3,11].includes(x)&&[3,11].includes(y)))
        const label=(go?String.fromCharCode(65+x)+(15-y):square(i))+' '+(v?(v[0]==='b'?'黒':'白')+(chess?pieceNames[v[1]]:'石'):'空き')+(hint?' 候補':'')
        const flags=['cell',(x+y)%2?'odd':'',isLast?'last':'',last?.from===i?'depart':'',i===from?'chosen':'',active?'enabled':'',star?'star':'',pos.check===i?'check':'',pos.line?.includes(i)?'winning':'',hint?v?'capture':'hint':''].join(' ')
        return <button type="button" className={flags} data-idx={i} key={j} aria-label={label} tabIndex={first===i?0:-1} aria-disabled={!active} onKeyDown={e=>navigate(e,i)} onFocus={()=>setFocus(i)} onClick={()=>tap(i)}>
          {v&&(chess?<Chessman piece={v}/>:<span key={v} className={'stone '+v+(pos.flips?.includes(i)?' turned':'')}/>)}
          {chess&&j%8===0&&<small className="rank">{8-y}</small>}
          {chess&&j>=56&&<small className="file">{'abcdefgh'[x]}</small>}
        </button>
      })}
    </div>
    {pending&&<Modal title="昇格する駒を選ぶ" close={()=>setPending(undefined)}>
      <div className="promote">{['q','r','b','n'].map(p=><button key={p} type="button" onClick={()=>{move({...pending,promotion:p});setPending(undefined);setFrom(undefined)}}><Chessman piece={mine+p}/>{pieceNames[p]}</button>)}</div>
    </Modal>}
  </div>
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
  const {live,local,busy,offline}=t
  const {kind,turn,outcome}=pos
  const [flipped,setFlipped]=useState(false)
  const cpu=local?.cpu,side=live?.side??cpu?.human
  const waiting=side!==undefined&&side!==turn&&!pos.go?.review
  const disabled=busy||!!waiting||!!outcome
  const boardKey=[kind,live?.round,pos.ply,Number(!!outcome),live?.version].join('/')
  const scores=score(pos)
  const voted=live?.rematch.includes(live.side)
  const sides:Side[]=side!==undefined?[side,other(side)]:[0,1]
  const isDone=!!outcome
  return <main className={'match '+kind+(pos.go?.review?' counting':'')+(cpu?' solo':'')}>
    <section className="match-heading">
      <div><h1>{titles[kind]}{pos.go&&<small> {pos.go.n}路</small>}</h1><span className="match-mode">{live?'部屋 '+live.code:cpu?<><Bot level={cpu.level}/>{'CPU・'+levelNames[cpu.level]}</>:'1台で対戦'}</span></div>
      <div className="board-tools">
        {kind==='shogi'&&local&&!cpu&&<button className="icon" aria-label="盤を反転" title="盤を反転" onClick={()=>setFlipped(!flipped)}><RotateCw size={19}/></button>}
        <button className="link" onClick={()=>t.show('rules')}><BookOpen size={18}/>遊び方</button>
      </div>
    </section>
    <div className="game-layout">
      <aside className="game-info">
        <div className="seats">
          {sides.map(s=>{
            const light=sideName(kind,s)==='白'
            return <div key={s} className={'seat '+((outcome?outcome.winner:turn)===s?'active':'')}>
              {kind==='shogi'?<Koma piece={s?'wk':'bk'}/>:kind==='chess'?<Chessman piece={light?'wk':'bk'}/>:<span className={'stone '+(light?'w':'b')}/>}
              <span>{side!==undefined?s===side?'あなた':cpu?'CPU':'相手':s?'後手':'先手'}{(kind!=='shogi'||side!==undefined)&&<small>{sideName(kind,s)}</small>}</span>
              {pos.go&&<span className="go-captures">取石 {pos.go.captures[s]}</span>}
              {kind==='reversi'&&<b>{scores[s]}</b>}
            </div>
          })}
        </div>
        <div className="state" role="status">
          <div className="turn-row">
            <h2>{outcome&&outcome.winner!==null&&<Trophy size={24}/>} {t.cpuFailed?'CPUの対戦を中断':status(pos,side,!!cpu)}{t.thinking&&!t.cpuFailed&&<i className="waiting-dots" aria-hidden="true"><i/><i/><i/></i>}</h2>
            <span>{pos.ply}手</span>
          </div>
          <p>{t.cpuFailed?'再試行または一手戻すことができます。':instruction(pos,side,!!cpu)}</p>
        </div>
        {pos.go?.review&&<GoTotals pos={pos}/>}
      </aside>
      {kind==='go'?<GoBoard key={boardKey} t={t} pos={pos} disabled={disabled}/>:
       kind==='shogi'?<ShogiBoard key={boardKey} t={t} pos={pos} disabled={disabled} reverse={side!==undefined?side===1:flipped}/>:
      <Field key={[kind,live?.round,Number(isDone)].join('/')} pos={pos} disabled={busy||!!waiting||isDone} reverse={kind==='chess'&&side===1} move={t.move}/>}
      <div className="match-actions">
        {offline&&<p className="sync"><WifiOff size={18}/>再接続しています…</p>}
        {t.panel===null&&<Notice text={t.error}/>}
        {t.cpuFailed&&<button className="primary" onClick={t.retryCpu}>もう一度試す</button>}
        {!outcome&&pos.go&&<GoButtons t={t} pos={pos}/>}
        {!outcome&&pos.shogi&&<ShogiDeclare t={t} pos={pos}/>}
        {outcome&&<ResultLink t={t}/>}
        {outcome&&live&&!voted&&live.rematch.length>0&&<p>相手が再戦を希望しています。</p>}
        {outcome&&<button className="primary" disabled={busy||voted} onClick={()=>live?t.submit('rematch'):t.replay()}>
          <Repeat2 size={20}/>{voted?'相手の返事を待っています':live?'先後を交代して再戦':'もう一度遊ぶ'}
        </button>}
        {cpu&&outcome&&<button className="sub change-level" onClick={()=>{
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
