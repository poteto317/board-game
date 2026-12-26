import {play,type Position} from '../game.ts'
import {moveText} from '../notation.ts'
import {forced,rate,win} from '../cpu/gomoku.ts'
import {reviewFive} from '../review/gomoku.ts'
import type {Hint} from './types.ts'

const axes=[[1,0,'横'],[0,1,'縦'],[1,1,'右下がりの斜め'],[1,-1,'右上がりの斜め']] as const
const fork=(v:number)=>v>=forced&&v<win

function lines(cells:string[],to:number,team:string){
  return axes.map(([dx,dy,label])=>{
    let count=1
    const ends:number[]=[]
    for(const direction of [-1,1]){
      for(let j=1;j<15;j++){
        const x=to%15+j*dx*direction,y=Math.floor(to/15)+j*dy*direction
        if(x<0||x>=15||y<0||y>=15)break
        const i=y*15+x
        if(cells[i]===team){count++;continue}
        if(!cells[i])ends.push(i)
        break
      }
    }
    return {label,count,ends}
  }).sort((a,b)=>b.count-a.count||b.ends.length-a.ends.length)
}

function options(p:Position){
  const board=Int8Array.from(p.cells,x=>x==='b'?1:x==='w'?-1:0)
  const s=p.turn===0?1:-1
  const moves=[]
  for(let to=0;to<225;to++)if(!board[to]){
    const attack=rate(board,to,s),block=rate(board,to,-s)
    const centre=14-Math.abs(to%15-7)-Math.abs(Math.floor(to/15)-7)
    const tier=attack===win?5:block===win?4:fork(attack)?3:fork(block)?2:0
    moves.push({to,attack,block,value:tier*win*4+attack+block*.92+centre})
  }
  return moves.sort((a,b)=>b.value-a.value)
}

export function fiveHint(pos:Position):Hint{
  const picks=options(pos)
  const name=(to:number)=>moveText(pos,{to})
  let candidate=picks[0]
  // In a double threat, playing at an end can be a better defence
  // than occupying the centre of just one of the attacking lines.
  const check=reviewFive(pos,play(pos,{to:candidate.to}))
  if(check.better&&(check.grade==='blunder'||check.grade==='mistake')){
    candidate=picks.find(m=>m.to===check.better!.to)!
  }
  const move={to:candidate.to},after=play(pos,move),at=name(move.to)
  if(after.outcome?.winner===pos.turn)return {move,goal:'この手で五目',
    reason:at+'に置くと'+lines(after.cells,move.to,after.cells[move.to])[0].label+'に'+after.line!.length+'個つながり、この手で勝ちです。'}
  if(after.outcome)return {move,goal:'残った交点に打つ',reason:'最後の空きは'+at+'です。盤が埋まって引き分けになります。'}
  const replies=options(after),reply={to:replies[0].to}
  if(!pos.ply)return {move,reply,goal:'中央から広げる',
    reason:'中央の'+at+'なら、縦・横・斜めの4方向すべてで両側に石を伸ばせます。'}
  const danger=picks.filter(m=>m.block===win)
  if(danger.length>1)return {move,reply,goal:'勝ち筋を一つ止める',
    reason:at+'をふさいでも相手は'+name(reply.to)+'で五目にできます。この局面では両方を1手で止められません。'}
  if(danger.length)return {move,reply,goal:'相手の五目を止める',
    reason:'相手が今すぐ五目を作れるのは'+at+'だけです。先にここに打って、勝ちを防ぎます。'}
  const wins=replies.filter(r=>r.block===win)
  if(wins.length>=2){
    const follow={to:wins.find(m=>m.to!==reply.to)!.to}
    return {move,reply,follow,goal:'二つの勝ち筋を作る',
      reason:'次に'+name(reply.to)+'と'+name(follow.to)+'のどちらでも五目になります。片方をふさがれても、もう片方で勝てます。'}
  }
  if(wins.length)return {move,reply,goal:'四を作って攻める',
    reason:at+'に置けば、次は'+name(wins[0].to)+'で五目になります。相手はここをふさぐ必要があります。'}
  const forks=picks.filter(m=>fork(m.block))
  if(forks.length&&!replies.some(r=>fork(r.attack)))return {move,reply,goal:'二つの狙いを防ぐ',
    reason:'相手が'+name(forks[0].to)+'に打つと、二つの勝ち筋ができます。先に'+at+'を押さえれば、その形を防げます。'}
  const own=after.cells[move.to],ours=lines(after.cells,move.to,own)[0]
  const enemy=lines(after.cells,move.to,own==='w'?'b':'w')[0]
  if(candidate.block>=4800&&enemy.count>=3)return {move,reply,goal:'相手の攻めを切る',
    reason:'ここを相手に渡すと'+enemy.label+'に'+enemy.count+'個がつながります。'+at+'で石の伸びを止めましょう。'}
  if(ours.count>1&&ours.ends.length){
    const open=ours.ends.map(name).join('と')
    return {move,reply,goal:ours.ends.length===2?'両端を残して伸ばす':'自分の石をつなぐ',
      reason:ours.label+'に'+ours.count+'個がつながります。'+open+'が空いているので、さらに伸ばせる形です。'}
  }
  if(enemy.count>1)return {move,reply,goal:'相手の連を止める',
    reason:'相手が'+at+'に打つと'+enemy.label+'に'+enemy.count+'個つながります。先に間に入って伸びを抑えます。'}
  return {move,reply,goal:'次の足場を作る',
    reason:at+'の周りで縦・横・斜めに伸ばせる空きを比べた候補です。近くの石をつなぐ狙いがあります。'}
}
