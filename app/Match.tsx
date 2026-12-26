import { useState, useMemo, useRef, type KeyboardEvent } from 'react'
import { BookOpen, Flag, Undo2, Repeat2, Trophy, House, WifiOff, CircleAlert } from 'lucide-react'
import { Chessman, pieceNames } from './Pieces'
import { initial, other, score, promotionNeeded, sideName, legal, titles, size, square, type Position, type Side, type Action } from '../lib/game'
import type {useTable} from './useTable'
import {Modal} from './Modal'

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
function status(pos:Position,side?:Side){
  if(pos.outcome){
    const {winner}=pos.outcome
    if(winner===null)return '引き分け'
    if(side===undefined)return sideName(pos.kind,winner)+'の勝ち'
    return side===winner?'あなたの勝ち':'相手の勝ち'
  }
  if(side===undefined)return sideName(pos.kind,pos.turn)+'の番'
  return pos.turn===side?'あなたの番':'相手の番'
}
function instruction(pos:Position,side?:Side){
  const {kind,outcome,passed,check,turn}=pos
  if(outcome)return outcome.reason
  if(passed!==undefined)return sideName(kind,passed)+'は自動パス。'+sideName(kind,turn)+'が続けて打ちます。'
  if(check!==undefined)return 'チェック！ '+sideName(kind,turn)+'のキングが狙われています。'
  if(side!==undefined&&turn!==side)return '相手の手を待っています。'
  return kind==='chess'?'駒を選び、移動先をタップします。':kind==='reversi'?'丸い印のあるマスに置けます。':'線の交点に石を置きます。'
}

export function Match({t,pos}:{t:Table;pos:Position}){
  const {live,local,busy,offline}=t
  const {kind,turn,outcome}=pos
  const waiting=live&&live.side!==turn
  const scores=score(pos)
  const voted=live?.rematch.includes(live.side)
  const sides:Side[]=live?[live.side,other(live.side)]:[0,1]
  const isDone=!!outcome
  return <main className={'match '+kind}>
    <section className="match-heading">
      <div><h1>{titles[kind]}</h1><span className="match-mode">{live?'部屋 '+live.code:'1台で対戦'}</span></div>
      <button className="link" onClick={()=>t.show('rules')}><BookOpen size={18}/>遊び方</button>
    </section>
    <div className="game-layout">
      <aside className="game-info">
        <div className="seats">
          {sides.map(s=>{
            const light=sideName(kind,s)==='白'
            return <div key={s} className={'seat '+((outcome?outcome.winner:turn)===s?'active':'')}>
              {kind==='chess'?<Chessman piece={light?'wk':'bk'}/>:<span className={'stone '+(light?'w':'b')}/>}
              <span>{live?s===live.side?'あなた':'相手':s?'後手':'先手'}<small>{sideName(kind,s)}</small></span>
              {kind==='reversi'&&<b>{scores[s]}</b>}
            </div>
          })}
        </div>
        <div className="state" role="status">
          <div className="turn-row">
            <h2>{outcome&&outcome.winner!==null&&<Trophy size={24}/>} {status(pos,live?.side)}</h2>
            <span>{pos.ply}手</span>
          </div>
          <p>{instruction(pos,live?.side)}</p>
        </div>
      </aside>
      <Field key={[kind,live?.round,Number(isDone)].join('/')} pos={pos} disabled={busy||!!waiting||isDone} reverse={kind==='chess'&&live?.side===1} move={t.move}/>
      <div className="match-actions">
        {offline&&<p className="sync"><WifiOff size={18}/>再接続しています…</p>}
        {t.panel===null&&<Notice text={t.error}/>}
        {outcome&&live&&!voted&&live.rematch.length>0&&<p>相手が再戦を希望しています。</p>}
        {outcome&&<button className="primary" disabled={busy||voted} onClick={()=>live?t.submit('rematch'):t.saveLocal({pos:initial(kind),history:[]})}>
          <Repeat2 size={20}/>{voted?'相手の返事を待っています':live?'先後を交代して再戦':'もう一度遊ぶ'}
        </button>}
        <div className="row">
          {local&&!outcome&&<button className="sub" onClick={t.undo} disabled={!local.history.length}><Undo2 size={19}/>一手戻す</button>}
          {!outcome&&<button className="sub" disabled={busy} onClick={()=>t.show('resign')}><Flag size={18}/>投了</button>}
          <button className="sub" disabled={busy} onClick={()=>outcome?t.home():t.show('leave')}><House size={18}/>ホーム</button>
        </div>
      </div>
    </div>
  </main>
}

