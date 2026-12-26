import {initial,play} from '../game.ts'
import {correct,diagram,place,wrong,type Lesson} from './model.ts'

const start=initial('reversi')
const diagonal=play(play(start,{to:19}),{to:20})
const almostFull=diagram(start,[62],Array.from({length:62},(_,i)=>i))

export const reversi:Lesson[]=[
  {
    id:'first',chapter:'はさむと返る',title:'白石をはさんでみよう',
    explain:'黒から交互に、空いたマスへ石を置きます。自分の石で相手の石をはさむと、自分の色に裏返ります。',
    pos:start,focus:[27,35],answers:place(19),
    task:'左上の白石のすぐ上に、黒石を置こう。',
    success:'縦に黒・白・黒とはさめたので、真ん中が黒に変わりました。'
  },{
    id:'diagonal',chapter:'はさむと返る',title:'斜めにはさむ',
    explain:'縦・横・斜めのどの向きでも、すき間なくはさんだ相手の石は全部返ります。',
    pos:diagonal,focus:[27,36],answers:place(45),
    task:'一番下の白石の右下に黒石を置こう。',
    success:'左上に向かって白石をはさめました。一度に何方向も返せるときもあります。'
  },{
    id:'pass',chapter:'勝ち方',title:'置ける場所がなければ？',
    explain:'相手の石を1枚も返せない場所には置けません。ここは黒の番で、空きは右下だけです。',
    pos:almostFull,focus:[63],task:'このあと、どうなるでしょう？',
    choices:[wrong('黒が右下に置く','右下の隣は黒石です。白石を黒ではさめる方向がありません。'),correct('黒は自動でパスし、白の番になる')],
    success:'置けないときだけ自動でパスします。両方が置けなくなると終了。石が多い色の勝ちで、同数なら引き分けです。'
  }
]

const empty=initial('gomoku')
export const gomoku:Lesson[]=[
  {
    id:'first',chapter:'並べ方',title:'線が交わる所に置く',
    explain:'黒から交互に1つずつ、空いている交点に石を置きます。縦・横・斜めに先に5つ並べれば勝ちです。',
    pos:empty,answers:place(112),task:'盤の真ん中の交点に黒石を置こう。',
    success:'最初の一石です。置いた石はそのまま残り、次は白の番です。'
  },{
    id:'defend',chapter:'並べ方',title:'相手の4つを止める',
    explain:'横一列に白が4つ。左はもう黒でふさがっています。右にもう1つ置かれると負けです。',
    pos:diagram(empty,[108,82,96,121],[109,110,111,112]),focus:[109,110,111,112],answers:place(113),
    task:'白の列の右端をふさごう。',
    success:'白が次の一手で5つ並べるのを防げました。相手の長い列にも注目しましょう。'
  },{
    id:'win',chapter:'勝ち方',title:'あと1つで勝ち',
    explain:'黒が斜めに並んでいます。このアプリは禁じ手がなく、6つ以上つながっても勝ちです。',
    pos:diagram(empty,[96,112,128,144],[80,97,113,129]),solo:true,answers:place(160),
    task:'黒を5つつなげてみよう。',hint:'左上から右下に伸びる黒の列を、あと1つ伸ばそう。',
    success:'斜めに黒が5つ。黒の勝ちです！'
  }
]
