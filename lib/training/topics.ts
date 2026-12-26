import type {Kind} from '../game.ts'

// Stable codes are attached at the point where the reviewer finds a
// concrete improvement. Explanations may change without moving a problem.
type Info={name:string;advice:string}
const info=(name:string,advice:string):Info=>({name,advice})
const shared={
  other:info('候補手の比較','着手後に相手が返せる手を考え、実戦と改善案を見比べよう。'),
  corner:info('角の攻防','まず四隅を確認。角の隣に置く前に、相手が次に角を取れないか見よう。'),
  mobility:info('打てる場所を残す','返す枚数を決め手にせず、相手の打てる場所と自分の次の選択肢を比べよう。'),
  endgame:info('終盤の石差','最後の空きマスをどちらが埋めるか、パスも含めて最後まで数えよう。'),
  five:info('五目を決める','相手を止める前に、今すぐ五つ並ぶ列がないか四方向を確認しよう。'),
  block:info('相手の四を止める','端だけでなく、石の間に一つ空いた四も探そう。相手が次に五つ並べる場所を優先して守ろう。'),
  fork:info('二つの勝ち筋を作る','一手で二か所に勝ち筋ができる場所を探そう。両端が開いた四にも注目。'),
  stopFork:info('二つの脅威を防ぐ','二つの勝ち筋を同時に作られる前に、相手の連続した三つの石や交わる列を押さえよう。'),
  attack:info('四を作って攻める','相手が次に守らなければならない列を作り、続いて攻められる場所を探そう。'),
  liberty:info('アタリと石の救出','自分の石のまとまりごとに、隣の空き（呼吸点）を数えよう。つなぐ手と相手を取る手を比べよう。'),
  capture:info('相手の石を取る','相手の石のまとまりに隣接する空きを数え、最後の一か所を探そう。取り返される形にも注意。'),
  eye:info('自分の眼を守る','自分の石だけで囲んだ空きを埋める前に、ほかに必要な手が残っていないか確認しよう。'),
  opening:info('序盤の広がり','盤の端に寄りすぎると伸びる方向が限られます。隅の近くで二方向に広がれる点を探そう。'),
  trade:info('駒の損得と交換','取れる駒と取り返される駒を両方確認。交換が終わったとき、どちらが得か考えよう。'),
  protect:info('駒を守る','駒を動かす前に、守りが外れる味方の駒と、相手の大きな狙いを確かめよう。'),
  declare:info('入玉宣言','玉と敵陣の駒、持ち駒の点数を確かめ、宣言で勝てるか判断しよう。')
}
const chess={
  finish:info('チェックメイトを見つける','チェックできる手を並べ、相手のキングが逃げる、取る、遮る、どの方法でも防げない手を探そう。'),
  guard:info('キングを守る','相手が次にチェックできる場所を確認。逃げ道を残す手や、攻撃の筋を遮る手を探そう。'),
  promotion:info('ポーンの昇格','最終段が近いポーンに注目。先に昇格できるか、相手の昇格を止められるか考えよう。')
}
const shogi={
  finish:info('一手詰めを見つける','盤上の駒と持ち駒から王手を探そう。玉の逃げ道、取られる可能性、合駒の余地を確かめよう。'),
  guard:info('玉を守る','相手の持ち駒も含め、次の王手を予想しよう。逃げ道を作る手や、王手の筋を消す手を比べよう。'),
  promotion:info('駒の成り','敵陣に入る駒や出る駒に注目。成った後の利きと、相手が成って攻める筋を確認しよう。')
}
export type Topic=keyof typeof shared|keyof typeof chess
export function topicInfo(kind:Kind,topic:Topic):Info{
  if(topic==='finish'||topic==='guard'||topic==='promotion')return (kind==='shogi'?shogi:chess)[topic]
  return shared[topic]??shared.other
}
