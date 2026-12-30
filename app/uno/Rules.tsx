import type {ReactNode} from 'react'
import {colorNames} from '../../lib/uno/cards'
import type {UnoView} from '../../lib/uno/game'
import {Modal} from '../Modal'

export function ExitConfirm({online,busy,notice,close,leave}:{
  online?:boolean;busy?:boolean;notice?:ReactNode;close:()=>void;leave:()=>void
}){
  return <Modal title="ホームに戻りますか？" close={close}>
    <p>{online?'対戦を残して部屋を離れます。':'進行中のゲームは保存されません。'}</p>
    {notice}
    <button type="button" className="primary" onClick={close}>続ける</button>
    <button type="button" className="link mm-exit" disabled={busy} onClick={leave}>
      {online?'ホームに戻る':'終了してホームへ'}
    </button>
  </Modal>
}

export function guidance(v:UnoView,names:string[],locked:boolean){
  if(v.order)return v.abandoned?'対局が中断されました':v.draw?'引き分けです！':names[v.winner!]+'の勝ち！'
  if(v.turn!==v.seat)return names[v.turn]+'の番'
  if(v.pendingDraw!==null)return '引いた札が出せます。「出す」か「パス」を選んでください。'
  if(locked)return '処理中…'
  return 'あなたの番（現在の色: '+colorNames[v.activeColor]+'）'
}

export function Rules({online}:{online?:boolean}){
  return <>
    <p>手札を最初に0枚にした人の勝ちです。現在の色か、場の札と同じ数字・記号の札を出せます。ワイルドはいつでも出せて色を選べます。ワイルドドロー4は手札に現在の色の札が無いときだけ出せます。</p>
    <p>2人戦（残り2人を含む）のリバースはスキップと同じで、続けてもう1回自分の番になります。ドロー2とワイルドドロー4の重ね出しはできません。</p>
    <p>出せる札が無いときや温存したいときは山札から1枚引きます。引いた札がその場で出せるなら「出す」か「パス（手札に加える）」を選びます。</p>
    <p>他の人に手番が移る結果、手札が残り1枚になるときは「UNO!」をオンにして出してください。忘れると次の人に指摘されて2枚引かされます。</p>
    {online&&<p>オンラインでは、この画面を開いていても対戦が進みます。3〜4人戦の途中投了は手札が山札の底へ戻ります。</p>}
    <p>手札は1回押して選び、もう1回押すか「出す」で確定します。ワイルドは表示される4色のボタンで確定します。キーボードのTab・Enter・Spaceでも操作できます。</p>
  </>
}
