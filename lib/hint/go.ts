import {play,stone,type Action,type Position} from '../game.ts'
import {chains,goGrid,rank} from '../cpu/go.ts'
import {pointName} from '../notation.ts'
import {reviewGo} from '../review/go.ts'
import {flagged} from '../review/types.ts'
import type {Hint} from './types.ts'

const pass:Action={control:'pass',to:-1}

export function goHint(pos:Position):Hint{
  const n=pos.go!.n,points=goGrid(n),team=stone(pos.turn)
  const candidates=rank(pos,points,true)
  const name=(i:number)=>pointName(i,n)
  // Consider the opponent's best local answer, including counter-captures.
  // A pass from the CPU does not force us to pass when there is a useful move.
  let high=-Infinity,move:Action=pass
  const answers=new Map<number,ReturnType<typeof rank>[number]|undefined>()
  for(const trial of candidates.slice(0,8)){
    if(trial.score<=0||trial.score<candidates[0].score*.4)break
    const answer=rank(trial.next,points,true)[0]
    answers.set(trial.to,answer)
    const value=trial.score-Math.max(0,answer?.score??0)*.8
    if(value>high){move={to:trial.to};high=value}
  }
  const review=reviewGo(pos,play(pos,move))
  if(flagged(review)&&review.better)move=review.better
  if(move.control==='pass')return {move,reply:pos.go!.passes?undefined:pass,goal:'地を確認する',
    reason:'今は石を取ったり助けたりする有力な手が見つかりません。パスして地を確認し、必要なら対局を再開できます。'}
  const {to}=move,after=play(pos,move)
  const answer=answers.has(to)?answers.get(to):rank(after,points,true)[0]
  const reply=answer&&answer.score>0?{to:answer.to}:pass
  const beforeGroups=chains(pos.cells,points),groups=chains(after.cells,points)
  const at=name(to),liberty=groups[to]!.liberties.size
  const captured=after.go!.captures[pos.turn]-pos.go!.captures[pos.turn]
  let saved=0,joined=0
  for(const group of new Set(beforeGroups)){
    if(!group||group.color!==team)continue
    if(groups[group.points[0]]===groups[to])joined++
    if(group.liberties.size===1&&groups[group.points[0]]!.liberties.size>1)saved+=group.points.length
  }
  if(captured)return {move,reply,goal:saved?'取って味方も助ける':'アタリの石を取る',
    reason:at+'は相手の石の最後の呼吸点です。'+captured+'個を取り、'+
      (saved?'アタリだった自分の石も'+saved+'個助けます。':'打った石の呼吸点は'+liberty+'か所になります。')}
  if(saved)return {move,reply,goal:'アタリから逃げる',
    reason:at+'に伸びると、取られそうな味方の石'+saved+'個の呼吸点（隣の空き）が1か所から'+liberty+'か所に増えます。'}
  if(joined>=2)return {move,reply,goal:'離れた石をつなぐ',
    reason:at+'で'+joined+'つのまとまりが一つになります。つないだ石全体で'+liberty+'か所の呼吸点を共有できます。'}
  for(const neighbour of points[to].near){
    const g=groups[neighbour]
    if(!g||g.color===team||g.liberties.size!==1)continue
    const point=[...g.liberties][0]
    return {move,reply,goal:'アタリをかける',
      reason:at+'で相手の石'+g.points.length+'個の呼吸点を'+name(point)+'だけに減らせます。相手が応じなければ取る狙いです。'}
  }
  if(points[to].star>=24&&pos.ply<n*n*.17)return {move,reply,goal:'隅の星から広げる',
    reason:at+'は隅の星です。二つの辺を使って隅を囲う準備をしながら、中央にも伸びられます。'}
  const adjacent=points[to].near.some(i=>beforeGroups[i]?.color===team)
  return {move,reply,goal:adjacent?'味方を外へ伸ばす':'広い場所に先着する',
    reason:at+'に打つと'+(adjacent?'味方の石とつながり、':'')+'呼吸点（隣の空き）を'+liberty+'か所確保できます。'+
      (points[to].edge>=2?'盤端から距離があり、左右や中央へ展開しやすい場所です。':'辺を利用して地を広げる手です。')}
}
