import {initial,play,type Action} from '../game.ts'
import {correct,diagram,place,wrong,type Lesson} from './model.ts'

const blank=initial('go',9)
const board=(black:number[],white:number[]=[])=>diagram(blank,black,white)
const atari=board([31,39,49],[40])
const ko=play(board([31,39,49],[40,32,42,50]),{to:41})
const pass:Action={control:'pass',to:-1},accept:Action={control:'accept',to:-1}
const mark=(to:number):Action=>({control:'mark',to})
const column=(x:number)=>Array.from({length:9},(_,y)=>y*9+x)

// A white pair in the top left has just one internal liberty and cannot escape.
const end=board([...column(4),2,3,9,11,18,19,20,21,45,46,47,48],[...column(5),0,1,42,43,44])
const once=play(end,pass),review=play(once,pass),marked=play(review,mark(0))
const agreed=play(marked,accept)

// Each group has a single two-point eye and shares the central liberty.
const seki=board(Array.from({length:38},(_,i)=>i+2),Array.from({length:38},(_,i)=>i+41))
const neutral=play(play(seki,pass),pass)
const basics='石を置く',capture='囲んで取る',limits='打てない場所',life='生きる形と地'
const finish='対局を終える',score='数えて確かめる'

export const go:Lesson[]=[
  {
    id:'first',chapter:basics,title:'線の交わりに打つ',
    explain:'囲碁は囲んだ場所の広さと、取った石の数を競います。ここでは縦横9本ずつの線がある「9路盤」を使います。',
    pos:blank,answers:place(40),task:'黒から始めます。真ん中の交点に1つ置こう。',
    success:'石を置くことを「打つ」といいます。次は白の番。空いた交点に1つずつ交互に打ちます。'
  },{
    id:'turn',chapter:basics,title:'白の番を試そう',
    explain:'一度置いた石は動かせません。相手の石がある所にも置けません。線の端や隅も交点です。',
    pos:play(blank,{to:40}),answers:place(8),task:'今度は白で、いちばん右上の隅に打とう。',
    success:'盤の隅にも白石が置けました。次は黒が、別の空いている交点を選べます。'
  },{
    id:'connect',chapter:basics,title:'石をつなげる',
    explain:'同じ色の石が縦か横に隣り合うと、一つのまとまりになります。これを「連（れん）」といいます。斜めだけではつながりません。',
    pos:board([39,41],[22,60]),focus:[39,41],answers:place(40),task:'2つの黒石の間に打って、1つにつなげよう。',
    success:'黒3つがつながりました。取られるときもこの3つが一緒です。'
  },{
    id:'liberties',chapter:capture,title:'石が息をする場所',
    explain:'石の上下左右に隣り合う空いた交点を「呼吸点」といいます。呼吸点が残っている間、その石は盤にいられます。',
    pos:board([40]),focus:[31,39,41,49],task:'中央の黒石の呼吸点はいくつ？',
    choices:[wrong('斜めも入れて8つ','斜めの交点は呼吸点に含めません。縦と横だけを見ましょう。'),correct('上下左右の4つ')],
    success:'真ん中は最大4つです。端の石は最大3つ、隅の石は最大2つになります。'
  },{
    id:'atari',chapter:capture,title:'あと1つが「アタリ」',
    explain:'呼吸点があと1つだけになった状態がアタリです。中央の白石の上・左・下には黒石があります。',
    pos:atari,focus:[40],task:'白に残っている呼吸点はどこ？',
    choices:[correct('白石のすぐ右'),wrong('白石の右上','斜めは数えません。上下左右のうち、黒石のない方を探そう。')],
    success:'白の右側だけです。黒がそこに打つと白石を取れます。'
  },{
    id:'capture',chapter:capture,title:'最後の呼吸点をふさぐ',
    explain:'相手の石の呼吸点を全部ふさぐと、囲まれた石が盤から取り除かれます。',
    pos:atari,focus:[40],answers:place(41),task:'白石のすぐ右に黒を打って取ろう。',
    success:'白石が1つ消えました。取った相手の石は「アゲハマ」と呼び、最後に点数に加えます。'
  },{
    id:'escape',chapter:capture,title:'自分の石を逃がす',
    explain:'今度は黒がアタリです。最後の呼吸点から外へ伸びれば、つながった石の呼吸点を増やせます。',
    pos:board([40],[31,39,49]),focus:[40],answers:place(41),task:'中央の黒石の右に打って逃げよう。',
    success:'黒は2つでひとまとまり。新しく打った石の上・右・下に、合計3つの呼吸点ができました。'
  },{
    id:'suicide',chapter:limits,title:'自分の呼吸点がないとき',
    explain:'打った直後に自分の石の呼吸点がなくなる手を「自殺手」といいます。相手の石も取れないなら、そこには打てません。',
    pos:board([],[31,39,41,49]),focus:[40],task:'4つの白石に囲まれた中央に、黒を打てる？',
    choices:[wrong('空いているので打てる','白には外側に呼吸点が残り、黒だけが息をできなくなります。'),correct('呼吸点がなく、白も取れないので打てない')],
    success:'空いていても打てない場所があります。次は、囲まれていても打てる例です。'
  },{
    id:'exception',chapter:limits,title:'先に相手を取れるなら',
    explain:'左上の白石2つは、どちらも最後の呼吸点が左上の隅です。相手を取って自分の呼吸点ができるなら打てます。',
    pos:board([2,10,18],[1,9]),focus:[1,9],answers:place(0),task:'左上の隅に黒を打ってみよう。',
    success:'両方の白石が取れました。その空いた所が、今度は黒の呼吸点になります。'
  },{
    id:'ko',chapter:limits,title:'コウはすぐ取り返さない',
    explain:'黒が白を1つ取った直後です。白がすぐ取り返すと、黒が打つ前とまったく同じ盤に戻ります。この形を「コウ」といいます。',
    pos:ko,focus:[40],task:'白は印の所ですぐに取り返せる？',
    choices:[correct('今は別の所に打つ'),wrong('黒を取れるから、すぐ打てる','同じ取り合いがいつまでも続くので、直前と同じ盤に戻す取り返しはできません。')],
    success:'白がほかに打ち、黒が別の場所に応じたら、この形が残っている限り白は取り返せます。'
  },{
    id:'ko-return',chapter:limits,title:'ほかで1手ずつ打った後',
    explain:'白が右上、黒が左下に打ちました。中央の形はそのままでも、盤全体は前と違います。',
    pos:play(play(ko,{to:8}),{to:72}),focus:[41],answers:place(40),
    task:'白で中央に打ち、さっきの黒石を取り返そう。',
    success:'今度は白が取れました。次は黒が、すぐには取り返せない番です。'
  },{
    id:'eye',chapter:life,title:'内側の空き「眼」',
    explain:'自分の石に囲まれた内側の空きを「眼（め）」と呼びます。この黒のまとまりは外を白に囲まれ、内側の1か所しか空いていません。',
    pos:{...board([0,1,2,9,11,18,19,20],[3,12,21,27,28,29]),turn:1},
    focus:[0,1,2,9,11,18,19,20],answers:place(10),task:'白で黒の真ん中に打って、黒を全部取ろう。',
    success:'眼が1つだけで、ほかに呼吸点がなければ取られます。'
  },{
    id:'life',chapter:life,title:'離れた2つの眼で生きる',
    explain:'つながった黒石が、別々の空きを2つ囲んでいます。どちらか一方に白を打っても、黒にはもう一つの呼吸点が残ります。',
    pos:{...board([1,3,9,10,11,12],[4,13,18,19,20,21]),turn:1},focus:[0,2],
    task:'白がどちらかの眼に打つと、黒を取れる？',
    choices:[wrong('片方に打てば取れる','黒にはもう片方の眼が残るため、白の自殺手になります。'),correct('どちらにも打てず、黒は生きている')],
    success:'相手に取られない確かな眼が2つあれば、そのまとまりは「生き」です。'
  },{
    id:'territory',chapter:life,title:'石で囲んだ「地」',
    explain:'生きている石で囲った空きの広さが「地（じ）」です。空いた交点1つを1目（もく）と数えます。盤の端も囲いに使えます。',
    pos:board([1,3,9,10,11,12],[4,13,18,19,20,21]),focus:[0,2],
    task:'印の2つの空きは黒の何目？',
    choices:[correct('2目'),wrong('囲っている黒石も含めて8目','このアプリで地として数えるのは、囲まれた空きだけです。')],
    success:'空いた交点2つで2目です。周りの自分の石は地の広さに含みません。'
  },{
    id:'pass',chapter:finish,title:'打ち終えたらパス',
    explain:'自分の地を広げたり、相手の地を減らしたりできる所がなくなったら、打たずに相手に番を渡せます。',
    pos:end,answers:[pass],task:'黒の番で「パス」を押そう。',
    success:'盤の石は変わらず、白の番になりました。白はまだ打ち続けることもできます。'
  },{
    id:'second-pass',chapter:finish,title:'2人が続けてパスすると',
    explain:'黒がパスしました。白も続けてパスすると石を打つのを止め、両方の地を確認する画面になります。',
    pos:once,answers:[pass],task:'白も「パス」を押して、地を表示しよう。',
    success:'小さな四角は地の候補です。次は、盤に残っていても助からない石がないかを確認します。'
  },{
    id:'dead',chapter:finish,title:'死に石に印を付ける',
    explain:'逃げられず、いずれ取られる石を「死に石」といいます。左上の白2つには、もう生きる場所がありません。',
    pos:review,answers:[mark(0),mark(1)],task:'左上の白いまとまりの、どちらかを押そう。',
    success:'つながる白石2つに印が付きました。黒が取った石として加算され、跡も黒の地です。実戦ではもう一度押せば取り消せます。'
  },{
    id:'neutral',chapter:finish,title:'地に数えない所を外す',
    explain:'先に取りにいくと自分が取られ、双方が生きる形を「セキ」といいます。この例では真ん中が共有の呼吸点です。セキの中の空きは地に数えません。',
    pos:neutral,answers:[mark(0),mark(1)],task:'別の例図です。まず左上の黒の空き2つのどちらかを押そう。',
    success:'左上の四角が消えました。実戦では右下の白の空きも外します。死に石を変えると地の指定と同意が戻るので、死に石を先に決めます。'
  },{
    id:'prisoners',chapter:score,title:'地にアゲハマを足す',
    explain:'元の例図に戻ります。黒の地は24目。途中で取った石はなく、死に石として白2つを取ったことになります。',
    pos:marked,task:'黒は合計で何目になる？',
    choices:[wrong('地の24目だけ','相手の死に石も1つにつき1目として足します。'),correct('24目に2目を足して26目')],
    success:'黒は地24目と白石2つで26目。取り除いた石の跡も、すでに地の24目に含まれています。'
  },{
    id:'komi',chapter:score,title:'白に加わる「コミ」',
    explain:'先に打つ黒が有利な分、白に足す点をコミといいます。このアプリのコミは6目半です。白の地は24目で、取った石はありません。',
    pos:marked,task:'コミを加えると、黒26目と白のどちらが多い？',
    choices:[correct('白が30目半で多い'),wrong('白は24目なので黒が多い','白には6目半のコミが加わります。地の広さに足してみよう。')],
    success:'白は24目と6目半で30目半。黒より4目半多くなります。'
  },{
    id:'resume',chapter:score,title:'納得できないときは再開',
    explain:'死に石をどうするか意見が合わないときは、確認をやめて盤上で続きを打てます。',
    pos:marked,answers:[{control:'resume',to:-1}],task:'黒で「対局を再開」を選ぼう。',
    success:'地の表示や死に石の印が消え、再開を申し出た黒の相手、白から打てます。'
  },{
    id:'accept',chapter:score,title:'2人が同意して終局',
    explain:'今度は数え方に納得した場合です。黒はすでに同意しました。白も同意すると得点の多い方の勝ちです。',
    pos:agreed,answers:[accept],task:'白で「この結果で終局」を選ぼう。',
    success:'白の4目半勝ちです。CPU対戦では自分の確認で結果が決まります。'
  },{
    id:'finish',chapter:'仕上げ',title:'2つの白をまとめて取ろう',
    explain:'最後に、つながった白石を取ってみましょう。2つの石が共有する呼吸点はあと1つです。',
    pos:board([30,31,38,48,49],[39,40]),answers:place(41),solo:true,
    task:'黒を1つ打って、白石を2つ同時に取ろう。',hint:'白のまとまりの上下左右で、まだ黒のない所を探そう。',
    success:'両方の白石が取れました。実戦でも、まとまり全体の呼吸点を数えてみてください。'
  }
]
