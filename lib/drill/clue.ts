import {play,type Position} from '../game.ts'
import type {Focus} from './questions.ts'

// Give a tactical goal only when asked. In particular, never echo a
// move, coordinate, destination marker or a line of the solution here.
export function clue(pos:Position,item:Focus){
  const better=play(pos,item.better)
  const after=item.reply&&play(pos,item.move)
  const reply=after&&play(after,item.reply!)
  const victory=better.outcome?.winner===pos.turn
  const danger=reply&&reply.outcome?.winner===after?.turn
  if(pos.kind==='gomoku'){
    if(victory)return '自分の石をあと一つ足せば、五つ並ぶ列があります。途中の空きも探してみよう。'
    if(danger)return '相手があと一手で五つ並べます。先にその場所をふさごう。'
    return reply?'相手が同時に二つの勝ち筋を作れそうな場所を探そう。':'縦・横・斜めで、次に五つ並べられる形を作ろう。'
  }
  if(pos.kind==='reversi'){
    if(victory)return 'この手で決着をつけられます。最後に残る石の数に注目しよう。'
    const corner=(i:number)=>[0,7,56,63].includes(i)
    if(corner(item.better.to))return '一度置いたら返されない場所があります。盤の四隅を見よう。'
    if(item.reply&&corner(item.reply.to))return '置いたあとに相手が角を取れないか、端まで石の並びをたどろう。'
    return '返せる枚数のほかに、相手が次にどこに置けるかも比べてみよう。'
  }
  if(pos.go){
    if(better.go!.captures[pos.turn]>pos.go.captures[pos.turn])return '相手の石のかたまりに隣接する空きを数えよう。一つなら取れるかもしれません。'
    if(reply)return '隣の空きが一つしかない自分の石に注意。取られずに逃げ道を増やせるかな？'
    return '盤端や自分の囲いの中より、周囲に空きが多く伸びやすい場所を探そう。'
  }
  if(victory)return item.better.control?'敵陣にいる自分の玉と、駒の点数を確認しよう。':
    pos.shogi?'一手で詰ませられます。持ち駒も使って、相手の玉が逃げられない王手を探そう。':
      '一手でチェックメイトできます。相手のキングが逃げられず、止められないチェックを探そう。'
  if(danger)return pos.shogi?'次の一手で詰まされる危険があります。自分の玉を守ろう。':
    '次にチェックメイトされる危険があります。キングを狙う駒の通り道を確認しよう。'
  return reply?'動かしたあと、相手がすぐに取れる駒はありませんか？　守りが外れる駒に注意しよう。':
    '取れる駒と取り返される駒の価値を比べてみよう。'
}
