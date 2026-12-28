import {House,Trophy} from 'lucide-react'
import {best,handName} from '../../lib/poker/hand'
import type {View} from '../../lib/poker/view'
import {Cards} from '../daifugo/Cards'

export const deltaText=(n:number)=>(n>0?'＋':n<0?'−':'')+Math.abs(n)+'点'
export const outcome=(n:number)=>n>0?'勝ち':n<0?'負け':'引き分け'

function Standing({v,seat,name}:{v:View;seat:number;name:string}){
  const {delta}=v.result!
  const hand=v.shown[seat]
  const high=hand?best(v.board.concat(hand)):null
  const boardOnly=high&&high.cards.every(c=>v.board.includes(c))
  return <li className="pk-standing" data-you={v.seat===seat}>
    <div><b>{name}</b><strong data-gain={Math.sign(delta[seat])}>{deltaText(delta[seat])}</strong></div>
    <div><span>{high?handName(high)+(boardOnly?'（場の5枚）':''):v.folded[seat]?'フォールド':'相手が全員フォールド'}</span>
      <small>残り {v.stack[seat]}点</small></div>
    {high&&hand&&<div className="pk-show-cards">
      {v.variant==='holdem'&&<div><small>手札</small><Cards cards={hand}/></div>}
      <div className="pk-best"><small>役の5枚</small><Cards cards={high.cards}/></div>
    </div>}
  </li>
}

type Props={
  v:View;names:string[];next:()=>void;home:()=>void;records?:()=>void
  votes?:number[];people:number;busy:boolean;offline:boolean
}
export function Showdown({v,names,next,home,records,votes,people,busy,offline}:Props){
  const {delta}=v.result!
  const voted=votes?.includes(v.seat)
  return <section className="pk-end">
    <div className="pk-final">
      <Trophy size={32}/>
      <h2>{v.seat<0?'ハンド終了':outcome(delta[v.seat])+'　'+deltaText(delta[v.seat])}</h2>
      <p>{v.stack.includes(0)?'残高が0点の人がいるため、次は全員1,000点です。':'チップを持ち越して、親が次の席へ移ります。'}</p>
      <button className="pk-gold" onClick={next} disabled={busy||voted||offline}>{voted?'ほかの人を待っています':'次のハンド'}</button>
      {votes&&<small>全員の同意で開始 ・ {votes.length} / {people}人</small>}
      <div className="row">
        {records&&<button className="link" onClick={records}><Trophy size={16}/>対戦成績</button>}
        <button className="link" onClick={home} disabled={busy}><House size={17}/>ホームに戻る</button>
      </div>
    </div>
    <Standings v={v} names={names}/>
  </section>
}

export function Standings({v,names}:{v:View;names:string[]}){
  const {showdown,pots}=v.result!
  return <>
    <h3>取り分の内訳</h3>
    <div className="pk-pots">{pots.map((pot,i)=><div className="pk-pot-row" key={i}>
      <b>{pot.refund?'返金':i?'サイドポット '+i:pots.length>1?'メインポット':'ポット'} ・ {pot.amount}点</b>
      <span>{pot.winners.map(s=>names[s]+' '+pot.shares[s]+'点').join('、')}</span>
      {!pot.refund&&pot.winners.length>1&&<small>同じ強さのため分配</small>}
      {pot.refund?<small>相手が出した額を超えた分</small>:pots.length>1&&<small>対象　{pot.eligible.map(i=>names[i]).join('、')}</small>}
    </div>)}</div>
    <h3>{showdown?'ショーダウン':'各席の収支'}</h3>
    {v.board.length>0&&<div className="pk-final-board"><b>場</b><Cards cards={v.board}/></div>}
    {!showdown&&<p>最後の1人が残ったので、手札は公開しません。</p>}
    <ol>{names.map((name,i)=><Standing key={i} v={v} seat={i} name={name}/>)}</ol>
  </>
}
