import {legal,play,score,square,type Position} from '../game.ts'
import {diskScores} from '../cpu/reversi.ts'
import type {Hint} from './types.ts'

const corner=(i:number)=>i===0||i===7||i===56||i===63
const name=(i:number)=>square(i).toUpperCase()

function nextMove(pos:Position){
  if(pos.outcome)return
  return {to:diskScores(pos).scores[0].to}
}

export function diskHint(pos:Position):Hint{
  const {scores,exact}=diskScores(pos)
  const best=scores[0]
  const move={to:best.to},after=play(pos,move),at=name(move.to)
  const flip=after.flips!.length
  const reply=nextMove(after)
  if(after.outcome){
    const [b,w]=score(after)
    const win=after.outcome.winner
    return {move,goal:win===pos.turn?'勝負を決める':win===null?'引き分けに持ち込む':'石差を最小にする',
      reason:at+'で'+flip+'枚返すと、双方の打つ場所がなくなり黒'+b+'対白'+w+'で終局します。'}
  }
  if(exact){
    const margin=best.value-Math.sign(best.value)*10000
    const result=margin===0?'引き分け':Math.abs(margin)+'石差で'+(margin>0?'勝ち':'負け')
    return {move,reply,goal:'最後まで読んだ一手',
      reason:'残り'+pos.cells.filter(v=>!v).length+'マス。'+at+'から双方が最善を尽くすと'+result+'です。'+
        (margin<0?'ほかの手でも石差は縮まりません。':after.passed!==undefined?'相手はパスになり、もう一度打てます。':'')}
  }
  if(after.passed!==undefined)return {move,reply,goal:'続けて打つ',
    reason:at+'に打つと相手に置ける場所がなくなります。相手のパスの後、もう一度打てます。'}
  if(corner(move.to))return {move,reply,goal:'角を先に押さえる',
    reason:at+'の角は相手に挟まれないので、最後まで返されません。ここを起点に辺を固められます。'}
  if(!pos.ply)return {move,reply,goal:'最初の1枚を挟む',
    reason:'初手の4か所は対称です。'+at+'に置くと'+name(after.flips![0])+'の白石を挟んで黒にできます。'}
  if(scores.length===1)return {move,reply,goal:'唯一の打ち場所',
    reason:'相手の石を挟める場所は'+at+'だけです。この手で'+flip+'枚を返します。'}
  const replies=legal(after)
  if(!replies.some(corner)){
    let worst=0,example=-1
    for(const candidate of scores.slice(1)){
      const alt=play(pos,{to:candidate.to})
      if(alt.outcome||alt.turn===pos.turn)continue
      const openings=legal(alt)
      const danger=openings.find(corner)
      if(danger!==undefined)return {move,reply,goal:'角を渡さない',
        reason:name(candidate.to)+'だと次に'+name(danger)+'の角を取られます。'+at+'なら今はどの角も渡さずに済みます。'}
      if(openings.length>worst){worst=openings.length;example=candidate.to}
    }
    if(worst>replies.length)return {move,reply,goal:'相手の選択肢を減らす',
      reason:name(example)+'では相手の打ち場所が'+worst+'か所。'+at+'なら'+replies.length+'か所に絞れます。'}
  }
  const a=play(after,reply!)
  const canMove=a.turn===pos.turn&&!a.outcome?legal(a).length:0
  if(canMove>0)return {move,reply,goal:'次の打ち場所を残す',
    reason:at+'で'+flip+'枚を返せます。たとえば相手が'+name(reply!.to)+'と打っても、次に'+canMove+'か所から選べます。'}
  return {move,reply,goal:'次の応手まで見通す',
    reason:at+'で'+flip+'枚返す手が3手先の比較で有力です。相手は'+replies.length+'か所に打てます。'}
}
