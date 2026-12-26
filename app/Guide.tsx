import {useState} from 'react'
import {type Kind} from '../lib/game'
import {Chessman,pieceNames} from './Pieces'
const chessMoves:Record<string,string>={k:'周囲の8方向に1マス。相手の利きには入れません。',q:'縦・横・斜めに何マスでも進めます。',r:'縦と横に何マスでも進めます。',b:'斜めに何マスでも進めます。',n:'縦2マスと横1マス、または縦1マスと横2マス。駒を飛び越えます。',p:'前に1マス。初手は2マスも可。斜め前の相手の駒を取れます。'}
export function Rules({kind}:{kind:Kind}){
  if(kind==='reversi')return <div className="guide">
    <h3>はさんで、ひっくり返す</h3><p>黒が先手です。丸い印のあるマスに石を置き、縦・横・斜めに相手の石を自分の石ではさむと、その列がすべて自分の色に変わります。</p>
    <h3>石が多い方の勝ち</h3><p>置けるマスがないときは自動でパスします。両方が置けなくなると対局終了。同じ枚数なら引き分けです。</p>
  </div>
  if(kind==='gomoku')return <div className="guide">
    <h3>一直線に5つ並べる</h3><p>黒が先手です。15×15の交点をタップして、黒と白が交互に石を置きます。最後に置いた石には小さな印が付きます。</p>
    <h3>縦・横・斜め、どれでもOK</h3><p>先に自分の石を5つ以上続けて並べた方が勝ちです。三三などの禁じ手はありません。盤が埋まっても決着がつかないと引き分けです。</p>
  </div>
  return <div className="guide">
    <h3>相手のキングを詰ませる</h3><p>白が先手です。動かす駒を選んで、印の付いた移動先をタップします。自分のキングが取られる位置には動けません。</p>
    {Object.keys(chessMoves).map(p=><div key={p} className="piece-guide"><Chessman piece={'w'+p}/><p><b>{pieceNames[p]}</b>{chessMoves[p]}</p></div>)}
    <h3>特別な手</h3><p>キャスリングはキングをルーク側へ2マス動かします。アンパッサンは相手のポーンが2マス進んだ直後の手でのみ使えます。ポーンが最奥に届くと昇格先を選べます。</p>
    <h3>引き分け</h3><p>ステイルメイト、戦力不足、同じ局面が3回現れた場合、50手ルールが成立した場合は自動で引き分けになります。</p>
  </div>
}
export function Help(){
  const [licenses,setLicenses]=useState('')
  return <div className="guide">
    <h3>離れた相手と遊ぶ</h3><p>ゲームを選んで「部屋をつくる」を押します。表示された6桁の番号を相手に伝えるか、招待リンクを送ります。</p>
    <h3>招待されたら</h3><p>「部屋に参加」に番号を入力するか、招待リンクやQRコードを開いて「参加する」を押します。ゲストのインストールや登録は不要です。</p>
    <h3>1台をふたりで使う</h3><p>ゲームを選んで「1台で遊ぶ」を押し、交互に操作します。手を戻すこともできます。</p>
    <h3>中断と再開</h3><p>同じアプリやブラウザのホームから、直近の対戦を再開できます。部屋は最後の操作から24時間で閉じます。招待は対戦相手だけに共有してください。</p>
    <details onToggle={e=>{if(!licenses&&e.currentTarget.open)void fetch('/licenses.txt').then(r=>r.text()).then(setLicenses).catch(()=>setLicenses('接続をご確認ください。'))}}>
      <summary>オープンソースライセンス</summary><pre>{licenses}</pre>
    </details>
  </div>
}

