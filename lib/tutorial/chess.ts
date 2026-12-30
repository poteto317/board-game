import {Chess} from 'chess.js'
import {chessCells,initial,type Position} from '../game.ts'
import {correct,move,wrong,type Lesson} from './model.ts'

function board(fen:string):Position{
  const game=new Chess(fen)
  const cells=chessCells(game),turn=game.turn()==='w'?0:1
  return {kind:'chess',cells,turn,fen:game.fen(),ply:0,
    check:game.inCheck()?cells.indexOf(game.turn()+'k'):undefined}
}

const start=initial('chess')
const basics='最初の一手',pawns='ポーンと取り方',pieces='駒の動き',king='キングを守る'
const special='特別な動き',ending='勝負の決まり方'
export const chess:Lesson[]=[
  {
    id:'first',chapter:basics,title:'白から動かそう',
    explain:'下の2列が白、上の2列が黒です。白から交互に1つずつ動かします。前の列に並ぶ丸い頭の駒はポーンです。',
    pos:start,answers:[move(52,44)],task:'印の白いポーンを選び、上に1マス進めよう。',
    success:'これで白の一手です。黒は反対側から、画面の下に向かって進んできます。'
  },{
    id:'goal',chapter:basics,title:'守るのはどの駒？',
    explain:'十字の冠をかぶった駒がキングです。相手のキングを攻め、どうしても助けられない形にすると勝ちです。',
    pos:start,focus:[4,60],task:'白が必ず守る駒はどちら？',
    choices:[correct('十字の冠のキング'),wrong('隣のクイーン','クイーンは強力でも、取られただけで負けにはなりません。')],
    success:'キングは取られる場所に動けません。逃げ道をなくす手は後で試します。'
  },{
    id:'double',chapter:pawns,title:'最初だけ2マス',
    explain:'ポーンは普段、まっすぐ前へ1マス。そのポーンが一度も動いていなくて、前が2マス空いていれば2マス進めます。',
    pos:start,focus:[44],answers:[move(52,36)],task:'同じ初期配置から、印のポーンを2マス進めよう。',
    success:'一気に中央へ出られました。このポーンが次に進めるのは1マスです。'
  },{
    id:'capture',chapter:pawns,title:'取るときは斜め前',
    explain:'相手の駒のマスに入ると、その駒を取って盤から外せます。ポーンが取れるのは斜め前に1マスだけです。',
    pos:board('6k1/8/8/3pp3/4P3/8/8/4K3 w - - 0 1'),answers:[move(36,27)],
    task:'白いポーンで左斜め前の黒いポーンを取ろう。',
    success:'白が黒のいたマスに入りました。正面の駒をポーンで取ることはできません。'
  },{
    id:'rook',chapter:pieces,title:'ルークは縦と横',
    explain:'お城の塔のようなルークは、縦か横の一直線上を何マスでも進めます。途中で曲がることはできません。',
    pos:board('6k1/8/8/8/3R4/8/8/4K3 w - - 0 1'),answers:[move(35,39)],
    task:'ルークを右端まで動かそう。',
    success:'右へ4マス進みました。道が空いていれば、前後左右に遠くまで届きます。'
  },{
    id:'block',chapter:pieces,title:'途中に味方がいたら',
    explain:'ナイトを除き、普通の移動では途中の駒を飛び越せません。自分の駒の上にも移動できません。',
    pos:board('6k1/8/3p4/8/3P4/8/3R4/4K3 w - - 0 1'),focus:[51,35,19],
    task:'白いルークで上の黒ポーンを取れる？',
    choices:[wrong('取れる','間に白いポーンがいます。ルークが上へ行けるのはその手前までです。'),correct('白いポーンがいるので取れない')],
    success:'縦に並んでいても途中がふさがっています。まず味方の駒の位置を確認しよう。'
  },{
    id:'bishop',chapter:pieces,title:'ビショップは斜め',
    explain:'先がとがった帽子のビショップは、斜め4方向に何マスでも進めます。通り道に駒があればそこで止まります。',
    pos:board('6k1/p7/5p2/8/3B4/8/8/4K3 w - - 0 1'),answers:[move(35,21)],
    task:'ビショップを右上へ動かして黒ポーンを取ろう。',
    success:'移動先も出発したマスと同じ色です。ビショップはずっと同じ色のマスを通ります。'
  },{
    id:'queen',chapter:pieces,title:'クイーンは8方向',
    explain:'王冠のクイーンには、ルークの縦横とビショップの斜め、両方の動きがあります。一直線に何マスでも進めます。',
    pos:board('6k1/8/8/8/3Q4/8/8/4K3 w - - 0 1'),answers:[move(35,8)],
    task:'クイーンを斜め左上へ、盤の左端まで動かそう。',
    success:'斜めに3マス進みました。途中で曲がったり、駒を飛び越えたりはできません。'
  },{
    id:'knight',chapter:pieces,title:'ナイトは跳び越す',
    explain:'馬の形のナイトは、縦に2マスと横に1マス、または横に2マスと縦に1マスの組み合わせで跳びます。',
    pos:start,answers:[move(62,45)],task:'右のナイトを選び、上に2つ、左に1つの場所へ跳ぼう。',
    success:'手前のポーンを跳び越えました。途中に駒があっても、着地するマスだけを見ます。'
  },{
    id:'king',chapter:king,title:'キングは周りに1マス',
    explain:'キングは縦・横・斜めのどれかに1マス動けます。相手の駒が攻撃しているマスには入れません。',
    pos:board('6k1/8/p7/8/8/8/8/4K3 w - - 0 1'),answers:[move(60,51)],
    task:'キングを左斜め上へ1マス動かそう。',
    success:'安全な場所に動けました。相手のキングも周りに届くので、キング同士は隣り合えません。'
  },{
    id:'check',chapter:king,title:'チェックに気づこう',
    explain:'キングが攻撃を受けている状態を「チェック」といいます。次の一手で必ず危険を取り除きます。',
    pos:board('k3r3/8/8/8/8/8/P7/4K3 w - - 0 1'),focus:[4,60],
    task:'ルークがキングを狙っています。今することは？',
    choices:[correct('キングを守る'),wrong('左のポーンを進める','ポーンを進めても、ルークの攻撃がキングまで届いたままです。')],
    success:'逃げる、攻めている駒を取る、間に駒を置く。どれかで攻撃を止めましょう。'
  },{
    id:'escape',chapter:king,title:'チェックから逃げる',
    explain:'縦に伸びるルークの攻撃を避けます。左右どちらへずれても攻撃の線から外れます。',
    pos:board('k3r3/8/8/8/8/8/P7/4K3 w - - 0 1'),focus:[4],
    answers:[move(60,59),move(60,61)],task:'キングを真横へ1マス動かして逃げよう。',
    success:'ルークと同じ縦の列を離れ、チェックが解けました。'
  },{
    id:'interpose',chapter:king,title:'間に駒を置いて守る',
    explain:'遠くからの一直線の攻撃には、途中のマスに味方の駒を入れて道をふさぐ方法もあります。',
    pos:board('1k2r3/8/8/8/8/8/R7/4K3 w - - 0 1'),focus:[4,60],
    answers:[move(48,52)],task:'白のルークを右へ動かし、キングのすぐ上を守ろう。',
    success:'黒のルークの攻撃を止めました。跳び越すナイトのチェックにはこの方法は使えません。'
  },{
    id:'castle',chapter:special,title:'キャスリングで守る',
    explain:'キングとその側のルークがまだ動かず、間が空いていれば、2つを一度に動かせます。キングの出発・通過・到着マスがどれも安全な場合だけです。',
    pos:board('4k3/8/8/8/8/8/8/4K2R w K - 0 1'),focus:[63],
    answers:[move(60,62)],task:'キングを右のルークに向かって2マス動かそう。',
    success:'ルークも自動でキングを越え、隣に来ました。左側でも条件がそろえば同じようにできます。'
  },{
    id:'en-passant',chapter:special,title:'通り過ぎたポーンを取る',
    explain:'黒のポーンが初めて2マス進み、白のポーンの真横に来ました。直後の一手だけ、黒が通過したマスに進んで取れます。',
    pos:board('6k1/8/8/3pP3/8/8/8/4K3 w - d6 0 2'),focus:[27],
    answers:[move(28,19)],task:'白のポーンを左斜め前の空きマスに進めよう。',
    success:'横にいた黒のポーンを取れました。これが「アンパッサン」です。'
  },{
    id:'promote',chapter:special,title:'ポーンを昇格させる',
    explain:'一番奥まで進んだポーンは、クイーン・ルーク・ビショップ・ナイトのどれかに必ず変わります。これを昇格といいます。',
    pos:board('7k/P7/8/8/8/8/8/4K3 w - - 0 1'),answers:[move(8,0,'q')],
    task:'一番奥へ進め、クイーンを選ぼう。',
    success:'ポーンがクイーンになりました。元のクイーンが盤に残っていても選べます。'
  },{
    id:'stalemate',chapter:ending,title:'黒が動けない局面',
    explain:'黒の番です。黒キングにはチェックがかかっていませんが、周りの3マスはすべて白が攻撃しています。',
    pos:board('7k/8/5KQ1/8/8/8/8/8 b - - 0 1'),focus:[6,14,15],
    task:'黒に動かせる駒がないと、どうなる？',
    choices:[wrong('白の勝ち','勝つにはキングを直接攻撃するチェックも必要です。'),correct('引き分け')],
    success:'チェックを受けずに合法手がなくなる「ステイルメイト」は引き分けです。'
  },{
    id:'draw',chapter:ending,title:'キングだけの盤面',
    explain:'白と黒にキングが1つずつ残りました。キングが動ける範囲と、相手のキングに近づくときのルールを思い出しましょう。',
    pos:board('7k/8/8/8/8/8/8/4K3 w - - 0 1'),
    task:'キング2つだけで勝負はつく？',
    choices:[correct('引き分けになる'),wrong('先に相手に近づけば勝つ','キング同士は隣り合えず、ほかに攻撃する駒がありません。')],
    success:'キングだけでは互いを詰ませられません。戦力不足で引き分けです。このアプリでは同じ手番・動ける条件で同じ局面が3回現れたときや、ポーンの移動も駒取りもなく双方が50手ずつ指したときも引き分けです。'
  },{
    id:'mate',chapter:ending,title:'チェックメイトを決める',
    explain:'チェックを受けた相手に、逃げる・取る・ふさぐ手がひとつもないと「チェックメイト」。その場で勝ちです。',
    pos:board('7k/8/5KQ1/8/8/8/8/8 w - - 0 1'),solo:true,answers:[move(22,14)],
    task:'白のクイーンを1回動かしてチェックメイトにしよう。',
    hint:'白のキングが守る場所から、黒キングのすぐ斜め下を狙いましょう。',
    success:'チェックメイト！ 白のキングがクイーンを守っています。黒は取ることも逃げることもできません。'
  }
]
