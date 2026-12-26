import type {Position} from '../game.ts'
import type {Decision,Variation} from './decision.ts'
import type {Search} from './search.ts'

const weights=[
  135,-26,18,7,7,18,-26,135,
  -26,-58,-6,-5,-5,-6,-58,-26,
  18,-6,12,3,3,12,-6,18,
  7,-5,3,2,2,3,-5,7,
  7,-5,3,2,2,3,-5,7,
  18,-6,12,3,3,12,-6,18,
  -26,-58,-6,-5,-5,-6,-58,-26,
  135,-26,18,7,7,18,-26,135
]
const squares=Array.from({length:64},(_,i)=>i).sort((a,b)=>weights[b]-weights[a])
const rays=weights.map((_,i)=>{
  const out:number[][]=[]
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue
    const ray:number[]=[]
    for(let x=i%8+dx,y=(i>>3)+dy;x>=0&&y>=0&&x<8&&y<8;x+=dx,y+=dy)ray.push(y*8+x)
    if(ray.length)out.push(ray)
  }
  return out
})
const corner=weights.map((_,i)=>{
  const x=i%8,y=i>>3
  return (x<2||x>5)&&(y<2||y>5)?(x<2?0:7)+(y<2?0:56):-1
})
type Put={to:number;flips:number[]}

function tree(pos:Position,check:()=>void){
  const board=Int8Array.from(pos.cells,c=>c==='b'?1:c==='w'?-1:0)
  const side=pos.turn===0?1:-1
  const spaces=squares.filter(i=>!board[i])
  function moves(who:number){
    const plays:Put[]=[]
    for(const to of spaces)if(!board[to]){
      const flips:number[]=[]
      for(const ray of rays[to]){
        let j=0
        while(board[ray[j]]===-who)j++
        if(j&&board[ray[j]]===who)for(let k=0;k<j;k++)flips.push(ray[k])
      }
      if(flips.length)plays.push({to,flips})
    }
    return plays
  }
  function change(m:Put,s:number,undo=false){
    board[m.to]=undo?0:s
    for(const i of m.flips)board[i]=undo?-s:s
  }
  function evaluate(who:number,mobility:number,remaining:number){
    let diff=0,frontier=0,total=0
    for(let i=0;i<64;i++){
      const c=board[i]*who
      if(!c)continue
      diff+=c
      const near=corner[i]
      total+=c*(i!==near&&near!==-1&&board[near]?9:weights[i])
      for(const r of rays[i])if(!board[r[0]]){frontier+=c;break}
    }
    const late=remaining<15
    return total+(mobility-moves(-who).length)*(late?6:11)-frontier*4+diff*(late?6:-1)
  }
  const root=moves(side)
  let nodes=0
  function solve(who:number,depth:number,alpha:number,beta:number,remaining:number,pass=false,line?:Variation):number{
    if((++nodes&31)===0)check()
    const list=moves(who)
    if(!list.length){
      if(!pass&&remaining)return -solve(-who,depth,-beta,-alpha,remaining,true)
      const diff=board.reduce((a,b)=>a+b,0)*who
      return Math.sign(diff)*10000+diff
    }
    if(depth<=0)return evaluate(who,list.length,remaining)
    let high=-Infinity
    for(const m of list){
      change(m,who)
      const score=-solve(-who,depth-1,-beta,-alpha,remaining-1)
      change(m,who,true)
      if(line&&score>high)line.reply={to:m.to}
      high=Math.max(score,high)
      alpha=Math.max(alpha,score)
      if(alpha>=beta)break
    }
    return high
  }
  return {root,spaces,side,solve,change}
}

// Score each option with the same depth and a full window. The normal
// opponent uses a clock and noise, neither belongs in a post-game review.
export function diskScores(pos:Position){
  const {root,spaces,side,solve,change}=tree(pos,()=>{})
  const exact=spaces.length<=8
  const depth=exact?spaces.length:3
  const scores=root.map(m=>{
    change(m,side)
    const value=-solve(-side,depth-1,-Infinity,Infinity,spaces.length-1)
    change(m,side,true)
    return {to:m.to,value}
  })
  return {exact,scores:scores.sort((a,b)=>b.value-a.value)}
}

export function reversi(pos:Position,search:Search):Decision{
  const {root,spaces,side,solve,change}=tree(pos,search.check)
  if(!root.length)throw Error('No legal Reversi move')
  if(root.length===1)return {move:{to:root[0].to},method:'only'}
  if(search.level==='easy'){
    const random=search.random()<.52
    const play=random?search.pick(root):search.pick(root.sort((a,b)=>b.flips.length-a.flips.length),2)
    return {move:{to:play.to},method:random?'random':'flips'}
  }
  const depth=search.level==='normal'?2:spaces.length<=13?spaces.length:7
  let reply:Variation['reply']
  const best=search.deepen(search.pick(root,Math.min(3,root.length)),1,depth,(d,last)=>{
    const first=root.indexOf(last)
    if(d>1&&first>0)root.unshift(...root.splice(first,1))
    let value=-Infinity,chosen=root[0],bestLine:Variation={}
    for(const m of root){
      change(m,side)
      const noise=search.random()*(search.level==='normal'?22:.15)
      const line:Variation={}
      const v=-solve(-side,d-1,-Infinity,-value+noise,spaces.length-1,false,line)+noise
      change(m,side,true)
      if(v>value){chosen=m;value=v;bestLine=line}
    }
    reply=bestLine.reply
    return chosen
  })
  const method=search.completed>=spaces.length?'endgame':search.completed>1?'search':search.completed?'onePly':'quick'
  return {move:{to:best.to},reply,method}
}
