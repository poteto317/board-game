import {komi} from '../go.ts'
import type {Action,Position} from '../game.ts'
import type {Decision} from './decision.ts'
import {goGrid,rank} from './go.ts'
import {GoBoard} from './goBoard.ts'
import {Dice,playout} from './goPlayout.ts'
import {goProfile} from './goProfile.ts'
import {shaped} from './goShapes.ts'
import {boardRate,goStages,type Limits} from './goStages.ts'

// Without a time limit the clock is never read, so a result depends only on
// the position, the limits and the random numbers.
export type SearchOptions={random:()=>number;time?:number;now?:()=>number}
export type Searched=Decision&{playouts:number;value:number}

// The moves of one position, with the results of playouts through each move
// (visits, wins, margin), of playouts where the same player used the point
// later (later, laterWins), and a guess from simple rules (guess, guessWins).
type Node={
  moves:Int16Array
  visits:Float64Array;wins:Float64Array;margin:Float64Array
  later:Float64Array;laterWins:Float64Array
  guess:Float64Array;guessWins:Float64Array
  next:(Node|undefined)[]
}
const trust=3000,expandAt=6
// Passing is considered once this share of the points has an owner.
const settled=.85,estimates=200

function distance(a:number,b:number,w:number){
  const dx=Math.abs(a%w-b%w),dy=Math.abs(Math.floor(a/w)-Math.floor(b/w))
  return dx+dy+Math.max(dx,dy)
}
function lonely(b:GoBoard,p:number){
  const {color,shape:{w}}=b
  for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){
    if(Math.abs(dx)+Math.abs(dy)>3)continue
    const q=p+dy*w+dx
    if(q>0&&q<color.length&&Math.abs(q%w-p%w)<=3&&(color[q]===1||color[q]===2))return false
  }
  return true
}

// Published strategies depend on the order of these moves and on every
// weight below.
function expand(b:GoBoard):Node{
  const {open,openCount,color,turn,last,shape:{w,line,points}}=b
  const moves:number[]=[],guess:number[]=[],guessWins:number[]=[]
  for(let i=0;i<openCount;i++){
    const p=open[i]
    if(b.eye(p,turn)||!b.legal(p))continue
    let n=10,good=5,gain=0,save=0,near=false
    for(let k=0;k<4;k++){
      const q=p+(k===0?1:k===1?-1:k===2?w:-w),c=color[q]
      if(c!==1&&c!==2)continue
      near=true
      if(!b.atari(q))continue
      const size=b.stones[b.head[q]]
      if(c===turn)save=Math.max(save,size)
      else gain=Math.max(gain,size)
    }
    const breath=b.breath(p,2)
    const favour=(k:number)=>{n+=k;good+=k}
    if(gain)favour(gain>1?30:15)
    if(save&&breath>1)favour(save>1?30:15)
    if(breath===1)n+=20
    if(shaped(b,p))favour(10)
    if(last){
      const d=distance(p,last,w)
      if(d<=3)favour(16)
      else if(d<=5)favour(10)
    }
    if(!near&&lonely(b,p)){
      if(line[p]<=2)n+=10
      else if(line[p]===3||line[p]===4&&points.length>100)favour(10)
    }else if(!near&&line[p]===1)n+=10
    moves.push(p);guess.push(n);guessWins.push(good)
  }
  const zero=()=>new Float64Array(moves.length)
  return {moves:Int16Array.from(moves),visits:zero(),wins:zero(),margin:zero(),later:zero(),laterWins:zero(),
    guess:Float64Array.from(guess),guessWins:Float64Array.from(guessWins),next:Array(moves.length)}
}

function select({moves,visits,wins,later,laterWins,guess,guessWins}:Node,from:number){
  let best=from,high=-1
  for(let j=0;j<moves.length;j++){
    const i=from+j<moves.length?from+j:from+j-moves.length
    const n=visits[i]+guess[i],seen=later[i]
    let value=(wins[i]+guessWins[i])/n
    if(seen){
      const share=seen/(seen+n+n*seen/trust)
      value=share*laterWins[i]/seen+(1-share)*value
    }
    if(value>high){high=value;best=i}
  }
  return best
}
// The best known move: most playouts first, then the guess of the rules.
function favourite({moves,visits,guess,guessWins}:Node){
  let best=0
  for(let i=1;i<moves.length;i++)
    if(visits[i]>visits[best]||visits[i]===visits[best]&&guessWins[i]/guess[i]>guessWins[best]/guess[best])best=i
  return best
}

const pass:Action={to:-1,control:'pass'}
export function searchGo(pos:Position,limits:Limits,{random,time,now=()=>performance.now()}:SearchOptions):Searched{
  const {n,captures,passes,previous}=pos.go!,cells=n*n
  const began=time===undefined?0:now()
  const expired=(share=1)=>time!==undefined&&now()-began>=time*share
  let done=0
  const result=(move:Action,method:Decision['method'],value=0,reply?:number):Searched=>
    ({move,method,...(reply===undefined?{}:{reply:{to:reply}}),playouts:done,value})
  if(passes)return result(pass,'answerPass')
  if(pos.ply>cells*2)return result(pass,'longGame')
  if(random()<limits.random){
    const useful=rank(pos,goGrid(n),false).filter(m=>m.score>0)
    if(useful.length)return result({to:useful[Math.floor(random()*useful.length)].to},'goPool')
  }

  const root=new GoBoard(n).load(pos.cells,pos.turn,captures).forbid(pos.last?.to??-1,previous)
  const top=expand(root)
  if(!top.moves.length)return result(pass,'noGain')
  const {index}=root.shape,side=pos.turn?-1:1
  const board=new GoBoard(n),dice=new Dice().seed(random)

  // What the game would be worth if this player passed now. It needs its own
  // playouts, so it may use half of the time and is dropped when that ends.
  let stay=-Infinity
  if(root.openCount<cells*.7){
    const own=new Int32Array(cells)
    let sum=0,tries=0
    while(tries<estimates&&!expired(.5)){
      board.copy(root);board.play(0)
      playout(board,dice)
      sum+=board.area(own)-root.lead-komi
      tries++
    }
    if(tries===estimates&&own.reduce((s,v)=>s+Math.abs(v),0)>settled*cells*tries)stay=side*sum/tries
  }

  const first=new Uint8Array(root.color.length)
  const path:Node[]=[],picks:number[]=[],colors:number[]=[]
  const playouts=Math.max(1,Math.round(limits.playouts*boardRate[n]))
  while(done<playouts&&!expired()){
    board.copy(root)
    first.fill(0)
    path.length=picks.length=colors.length=0
    let node:Node|undefined=top
    while(node?.moves.length){
      const i=select(node,dice.below(node.moves.length)),move=node.moves[i]
      path.push(node);picks.push(i);colors.push(board.turn)
      if(!first[move])first[move]=board.turn
      board.play(move)
      if(!node.next[i]&&node.visits[i]>=expandAt)node.next[i]=expand(board)
      node=node.next[i]
    }
    // Stones added from here on come in turns and hardly change the score
    // of the territory rules, so the difference is taken before them.
    const {lead}=board
    playout(board,dice,first)
    const margin=board.area()-lead-komi
    const black=(margin>0?.9:0)+.1/(1+Math.exp(-margin/n*2))
    for(let d=0;d<path.length;d++){
      const {moves,visits,wins,margin:margins,later,laterWins}=path[d],c=colors[d],i=picks[d]
      const won=c===1?black:1-black
      visits[i]++;wins[i]+=won;margins[i]+=c===1?margin:-margin
      for(let j=0;j<moves.length;j++)if(first[moves[j]]===c){later[j]++;laterWins[j]+=won}
    }
    done++
  }
  const best=favourite(top),seen=top.visits[best]
  const to=index[top.moves[best]]
  if(!done)return result({to},'goReply')
  const value=top.wins[best]/seen
  // A move must be worth something, unless the last point decides the game.
  const gain=Math.abs(stay)<1?0:.3
  if(top.margin[best]/seen<=stay+gain)return result(pass,'noGain',value)
  const answers=top.next[best]
  const answer=answers?.moves.length?index[answers.moves[favourite(answers)]]:undefined
  return result({to},'goReply',value,answer)
}

// The stage is drawn even when it is fixed. Every ID then uses the same
// random numbers for the rest of the move.
export function goMove(pos:Position,n:number,options:SearchOptions){
  return searchGo(pos,goStages[goProfile.stageOf(n,options.random())],options)
}
