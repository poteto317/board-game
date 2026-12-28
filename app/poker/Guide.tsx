import {useState} from 'react'
import {Layers} from 'lucide-react'
import {examples} from '../../lib/poker/lessons'
import {stages,type Entry} from '../../lib/poker/model'
import {Cards} from '../daifugo/Cards'
import {Modal} from '../Modal'

export function actionText(e:Entry){
  if(e.key==='draw')return e.amount?e.amount+'枚交換':'交換なし'
  const labels={sb:'SB',bb:'BB',check:'チェック',call:'コール',raise:'レイズ',bet:'ベット',fold:'フォールド'}
  return labels[e.key]+(e.amount?' '+e.to+'点':'')+(e.allIn?'・オールイン':'')
}
export function Timeline({entries,names,close}:{entries:Entry[];names:string[];close:()=>void}){
  return <Modal title="このハンドの履歴" close={close}>
    <ol className="pk-log">{entries.map((e,i)=><li key={i}>
      {e.stage!==entries[i-1]?.stage&&<strong>{stages[e.stage]}</strong>}
      <div><b>{names[e.seat]}</b><span>{actionText(e)}</span></div>
    </li>)}</ol>
  </Modal>
}
export function RoleButton({open}:{open:()=>void}){
  return <button className="pk-book" onClick={open}><Layers size={18}/>役一覧</button>
}
export function Roles({close}:{close:()=>void}){
  return <Modal title="役一覧" close={close} className="pk-roles">
    <p>上ほど強い役です。同じ役なら数字を比べます。マークによる強さの差はありません。</p>
    {examples.map(e=><section key={e.name} className="pk-example">
      <h3>{e.name}</h3><Cards cards={e.cards}/><p>{e.note}</p>
    </section>)}
  </Modal>
}
export function Guide({close}:{close:()=>void}){
  const [open,set]=useState(false)
  return <Modal title="ポーカーの遊び方" close={close} className="pk-guide">
    <RoleButton open={()=>set(true)}/>
    <h3>1ハンドの流れ</h3>
    <p>カードが配られてからチップを分けるまでが1ハンドです。最後にいちばん強い5枚を作るか、自分以外が全員降りるとポットを獲得します。</p>
    <h3>テキサスホールデム</h3>
    <p>自分の2枚と場の5枚から選びます。手札を使わなくてもかまいません。配札後と、場に3枚・1枚・1枚と開くたびにベットします。</p>
    <h3>5カードドロー</h3>
    <p>自分の5枚だけで勝負します。最初のベットのあと、替えたい札をタップして0〜5枚を一度だけ交換し、最後のベットに進みます。</p>
    <h3>最初の支払い</h3>
    <p>親の左からSBが10点、BBが20点を出します。2人なら親がSBです。はじめはBBの次の人、以降は親の左から時計回りに進みます。</p>
    <h3>自分の番になったら</h3>
    <dl>
      <dt>チェック</dt><dd>追加が0点ならそのまま次の人へ。</dd>
      <dt>コール</dt><dd>今の金額に合わせて続けます。</dd>
      <dt>ベット・レイズ</dt><dd>この段階で払う合計を指定します。最初は20点以上、次からは直前の増額以上を上乗せします。</dd>
      <dt>フォールド</dt><dd>このハンドを降ります。出したチップは戻りません。</dd>
      <dt>オールイン</dt><dd>残りを全部出し、出せた額までのポットを争います。小さな上乗せの合計が必要な幅に届くまでは、すでに行動した人は再レイズできません。</dd>
    </dl>
    <h3>決着と次のハンド</h3>
    <p>同点なら分け合い、余りは親の左から順に勝者へ。収支がプラスなら勝ち、マイナスなら負け、差し引き0なら引き分けです。親は1席ずつ移り、残高は持ち越します。0点の人が出たら、次は全員1,000点です。</p>
    <p>チップはこの卓でだけ使えます。購入や換金はできません。</p>
    <h3>弱点分析から練習する</h3>
    <p>ポーカーのメニューから「弱点分析」を開くと、遊び方ごとに苦手な判断が分かります。ログイン中に保存した自分の手順と練習結果が対象です。手順がない対戦や、読み込めない記録は除きます。</p>
    <p>実戦の悪手候補は、その場で分かる情報を使った512回の試算による目安です。相手のブラフは考慮しません。1ハンドだけの結果は参考にしてください。</p>
    <p>例えば「大きな支払い」では、残り全部かポットの半分以上を払うかどうか判断した場面を集めます。テーマを選んで「重点練習」を押すと、再挑戦を優先して最大5問が出ます。</p>
    <p>自力正解はヒントを使わずに最初の回答で解けた回数です。間違えた後で正解した問題も、次の回で自力正解するまで「再挑戦」に残ります。</p>
    {open&&<Roles close={()=>set(false)}/>}
  </Modal>
}
