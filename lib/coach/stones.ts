import {legal,other,score,stone,type Position} from '../game.ts'
import {coordinate} from '../places.ts'
import {fiveDirection,fiveLines} from '../gomoku.ts'
import {rate,win} from '../cpu/gomoku.ts'

const corner=(i:number)=>[0,7,56,63].includes(i)
export function disks(p:Position,after:Position,to:number){
  const flips=after.flips!
  const axis=[...new Set(flips.map(i=>Math.floor(i/8)===Math.floor(to/8)?'横':i%8===to%8?'縦':'斜め'))].join('・')
  const changed=coordinate(p,flips[0])
  const count=flips.length+'枚'
  const flipped=axis+'に挟んだ'+changed+(flips.length>1?'など、計':'の')+count+'を返しました。'
  if(after.outcome){
    const [b,w]=score(after)
    return {title:'最後に'+count+'を返す',detail:'黒'+b+'枚、白'+w+'枚。どちらも置けなくなり、石の多さで勝敗が決まります。'}
  }
  if(after.passed!==undefined)return {title:'相手が自動パス',detail:flipped+'相手に置ける場所がなく、同じ色でもう一度打てます。'}
  if(corner(to))return {title:'角を押さえる',detail:flipped+'角の外には石を置けないので、この角はもうひっくり返されません。'}
  const replies=legal(after)
  const danger=replies.find(corner)
  if(danger!==undefined)return {title:'次の角に注意',detail:flipped+'次は相手が'+coordinate(p,danger)+'の角を取れます。角は最後まで返せません。'}
  if(!p.ply&&flips.length===1)return {title:'最初の1枚を挟む',detail:flipped+'新しく置いた石と、もとの自分の石の間が変わりました。'}
  if(replies.length===1)return {title:'相手が置けるのは1か所',detail:flipped+'相手の次の手は'+coordinate(p,replies[0])+'だけ。次の形を読みやすくなります。'}
  const edge=to%8===0||to%8===7||to<8||to>=56
  return {title:edge?'辺に石を置く':count+'を返す',detail:flipped+'相手は次に'+replies.length+'か所に置けます。'+
    (edge?'端の石も辺に沿って挟めば返せます。':'返した数と、相手の選択肢の両方に注目です。')}
}

export function five(p:Position,after:Position,to:number){
  const name=(i:number)=>coordinate(p,i)
  if(after.outcome){
    if(!after.line)return {title:'盤が埋まって引き分け',detail:'最後の空きが埋まりました。どちらも五目を作れなかったので引き分けです。'}
    return {title:'五目が完成',detail:fiveDirection(after.line)+'に'+after.line.length+'個つながりました。途中に空きがなく、5つ以上並んだので勝ちです。'}
  }
  const mine=fiveLines(after.cells,to,stone(p.turn))
  const run=mine[0]
  // A gap inside a line can be as urgent as a free end.
  const board=Int8Array.from(after.cells,c=>!c?0:c===stone(p.turn)?1:-1)
  const wins:number[]=[],risk:number[]=[]
  for(let i=0;i<board.length;i++)if(!board[i]){
    if(rate(board,i,1)===win)wins.push(i)
    if(rate(board,i,-1)===win)risk.push(i)
  }
  const enemy=fiveLines(p.cells,to,stone(other(p.turn)))[0]
  const warning=risk.length?'相手は次に'+name(risk[0])+'で五目を作れます。':''
  if(enemy.count>=5)return {title:'五目を止める',detail:'ここは相手が'+enemy.label+'に五目を作れる場所でした。'+(warning||'先にふさいで勝ちを防ぎました。')}
  const shape=run.count>1?run.label+'に'+run.count+'個つながりました。':''
  if(warning)return {title:'相手の四に注意',detail:shape+warning+'相手の石が4つと空き1つの列を探しましょう。'}
  if(wins.length>1)return {title:'勝ち筋が二つ以上',detail:shape+name(wins[0])+'と'+name(wins[1])+'のどちらでも五目。片方をふさがれても、もう片方が残ります。'}
  if(wins.length)return {title:'あと一手で五目',detail:shape+name(wins[0])+'が空いたままなら、そこに打って5つ並べられます。'}
  if(run.count>1&&run.ends.length)return {title:run.ends.length===2?'両端に伸ばせる形':'自分の石をつなぐ',
    detail:shape+run.ends.map(name).join('と')+'が空いていて、さらに列を伸ばせます。'}
  if(enemy.count>1)return {title:'相手の列を止める',detail:'相手にここを取られると'+enemy.label+'に'+enemy.count+'個つながるところでした。先に石を置いて防ぎました。'}
  if(to===112&&mine.every(r=>r.ends.length===2))return {title:'中央に一石',detail:'盤の真ん中です。縦・横・斜めの4方向で両側に石を伸ばせます。'}
  if(shape)return {title:'別の方向にも注目',detail:shape+'この列の両端には打てません。交差する別の列が次の狙いです。'}
  const open=mine.find(r=>r.ends.length)
  return {title:'新しい列の起点',detail:open?'まだ周りに同じ色の石がありません。'+open.label+'の'+name(open.ends[0])+'に打つと2個つながります。':
    '周りには石を足せません。次は、両端に空きがある場所を探してみましょう。'}
}
