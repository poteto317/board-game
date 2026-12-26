import {legal,play,square,type Position} from '../game.ts'
import {diskScores} from '../cpu/reversi.ts'
import type {Insight} from './types.ts'

const corner=(i:number)=>i===0||i===7||i===56||i===63
const name=(i:number)=>square(i).toUpperCase()
const outcome=(v:number)=>v>0?'勝ち':v<0?'負け':'引き分け'
function margin(score:number){
  const diff=score-Math.sign(score)*10000
  return diff===0?'引き分け':Math.abs(diff)+'石差で'+outcome(diff)
}

export function reviewDisks(before:Position,after:Position):Insight{
  const {scores,exact}=diskScores(before)
  const best=scores[0],actual=scores.find(m=>m.to===after.last!.to)!
  const better={to:best.to},delta=best.value-actual.value
  const at=name(actual.to),there=name(best.to)
  const flips=after.flips!.length
  if(scores.length===1)return {grade:'normal',title:'打てるのは1か所',reason:at+'で'+flips+'枚を返しました。',tip:'この局面ではほかに打てる場所がありません。'}
  if(exact){
    const reason='この後、双方が最善を尽くすと'+margin(actual.value)+'です。'
    if(delta>0)return {
      grade:Math.sign(best.value)>Math.sign(actual.value)?'blunder':delta>=4?'mistake':'normal',
      topic:'endgame',title:Math.sign(best.value)>Math.sign(actual.value)?'勝敗を分ける一手':'終盤の石差',reason,
      tip:there+'からなら、最後まで読み切ると'+margin(best.value)+'になります。',better
    }
    return {grade:'good',title:'終盤の最善手',reason,tip:'残りの手をすべて調べても、これ以上の石差になる手はありません。'}
  }

  const options=(p:Position)=>p.turn===before.turn?[]:legal(p)
  const replies=options(after)
  const alternative=best.to===actual.to?after:play(before,better)
  const other=options(alternative)
  const exposed=replies.find(i=>corner(i)&&!other.includes(i))
  const count='相手が打てる場所は'+replies.length+'か所です。'
  if(after.outcome?.winner===before.turn)return {grade:'good',title:'勝負を決めた手',reason:after.outcome.reason+'で勝ちました。',tip:'双方が打てないと、空きマスがあっても終局です。'}
  if(delta>=32&&exposed!==undefined&&!other.some(corner)){
    return {grade:delta>=105?'blunder':'mistake',topic:'corner',title:'相手に角を渡す手',
      reason:at+'に置くと、相手は次に'+name(exposed)+'の角を取れます。',reply:{to:exposed},
      tip:there+'なら次に角を取られません。角の石は最後まで返されないので、優先して守ります。',better}
  }
  if(delta>=30&&corner(best.to)&&!corner(actual.to))return {
    grade:delta>=100?'blunder':'mistake',topic:'corner',title:'角を取るチャンス',
    reason:at+'で'+flips+'枚返しましたが、今なら角が空いています。',
    tip:there+'の角を先に確保しましょう。ここは相手に挟まれず、辺を伸ばす起点になります。',better}
  if(delta>=32&&alternative.passed!==undefined&&after.passed===undefined)return {
    grade:'mistake',topic:'mobility',title:'続けて打てる局面',reason:count,
    tip:there+'なら相手はパスになり、もう一度自分が打てます。',better}
  if(delta>=36&&replies.length-other.length>=2)return {
    grade:delta>=130?'blunder':'mistake',topic:'mobility',title:'相手の選択肢を減らす',reason:at+'で'+flips+'枚返した結果、'+count,
    tip:there+'なら相手の選択肢は'+other.length+'か所です。返す枚数より、次の打ちやすさを重視します。',better}
  if(corner(actual.to))return {grade:'good',title:'角を確保',reason:at+'の石はもう返されません。',tip:'この角からつながる辺を固めると、返されない石を増やせます。'}
  if(after.passed!==undefined)return {grade:'good',title:'相手をパスに',reason:at+'で相手の打てる場所がなくなりました。',tip:'続けて自分の石を置けます。次の手でも相手の打ち場所に注目しましょう。'}
  if(delta>=50&&!other.some(corner)){
    const lost=replies.map(to=>play(after,{to})).find(p=>p.turn===before.turn&&!p.outcome&&!legal(p).some(corner)&&legal(p).length<=2)
    if(lost&&!other.includes(lost.last!.to))return {grade:'mistake',topic:'mobility',title:'次の手が窮屈に',
      reason:'相手が'+name(lost.last!.to)+'と打つと、自分の次の候補は'+legal(lost).length+'か所です。',
      tip:there+'に置けば、その応手を防げます。次の自分の打ち場所も数えてみましょう。',better,reply:lost.last}
  }
  return {grade:delta===0?'good':'normal',title:'打てる場所の比較',reason:at+'で'+flips+'枚を返しました。'+count,
    tip:delta>0?'別案の'+there+'では相手は'+other.length+'か所に打てます。角と次の打ち場所を見比べましょう。':'この手は3手先までの比較で有力です。相手に角を渡さない形を意識しましょう。',
    better:delta>0?better:undefined}
}
