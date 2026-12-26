import {Illegal,other,stone} from '../common.ts'
import {placeGo} from '../go.ts'
import type {Action,Position} from '../game.ts'
import type {Decision} from './decision.ts'
import type {Search} from './search.ts'

type Chain={color:string;points:number[];liberties:Set<number>}
type Point={near:number[];diagonal:number[];around:{index:number;dist:number}[];edge:number;star:number}
export function grid(n:number){
  const a=n===9?2:3
  return Array.from({length:n*n},(_,i)=>{
    const near:number[]=[],diagonal:number[]=[],around:Point['around']=[]
    const x=i%n,y=Math.floor(i/n),u=Math.min(x,n-1-x),v=Math.min(y,n-1-y)
    for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++){
      const dist=dx*dx+dy*dy
      if(!dist||dist>16||x+dx<0||x+dx>=n||y+dy<0||y+dy>=n)continue
      const index=i+dx+dy*n
      if(dist===1)near.push(index)
      if(dist===2)diagonal.push(index)
      around.push({index,dist})
    }
    const star=u===a&&v===a?24:u+v===2*a-1&&Math.min(u,v)===a-1?15:
      (u===a||v===a)&&Math.max(u,v)===(n-1)/2?8:0
    return {near,diagonal,around,edge:Math.min(u,v),star}
  })
}
const layouts=new Map<number,Point[]>()
export function chains(cells:string[],points:Point[]){
  const at:Array<Chain|undefined>=Array(cells.length)
  for(let i=0;i<cells.length;i++)if(cells[i]&&!at[i]){
    const c:Chain={color:cells[i],points:[i],liberties:new Set()}
    at[i]=c
    for(const p of c.points)for(const j of points[p].near){
      if(!cells[j])c.liberties.add(j)
      else if(!at[j]&&cells[j]===c.color){at[j]=c;c.points.push(j)}
    }
  }
  return at
}
export function rank(pos:Position,points:Point[],strong:boolean){
  const {cells,turn}=pos
  const team=stone(turn),enemy=stone(other(turn)),at=chains(cells,points)
  const ranked:{to:number;score:number;next:Position}[]=[]
  for(let i=0;i<cells.length;i++){
    if(cells[i])continue
    const {near,diagonal,around,edge,star}=points[i]
    const touching=new Set<Chain>(),breath=new Set<number>()
    let friends=0,foes=0,removed=0
    for(const p of near){
      const c=at[p]
      if(!c)breath.add(p)
      else {
        touching.add(c)
        if(c.color===team)friends++
        else foes++
      }
    }
    // Keep eyes, including those against the border. Do not run a
    // simulation for a solidly defended single-point eye.
    if(friends===near.length&&diagonal.filter(p=>cells[p]===enemy).length<=(near.length<4?0:1))continue
    let saved=0,threat=0,connected=0,own=1,cut=0,value=0
    for(const c of touching){
      const n=c.points.length,l=c.liberties.size
      if(c.color===team){
        connected++;own+=n
        for(const q of c.liberties)if(q!==i)breath.add(q)
        if(l===1)saved+=n
        if(l===2)value+=10+Math.min(14,n*2)
      }else{
        cut++
        if(l===1)removed+=n
        else if(l===2)threat+=Math.min(6,n)
        else if(l===3)value+=7
      }
    }
    if(!removed&&!breath.size)continue
    let next:Position
    try{next=placeGo(pos,i)}catch(e){if(e instanceof Illegal)continue;throw e}
    if(removed){
      for(const q of near)if(!next.cells[q])breath.add(q)
      for(const c of touching)if(c.color===team){
        for(const p of c.points)for(const q of points[p].near)if(cells[q]===enemy&&!next.cells[q])breath.add(q)
      }
    }
    let influence=0,opposing=0,closest=17
    for(const p of around){
      if(!cells[p.index])continue
      closest=Math.min(closest,p.dist)
      const amount=1/p.dist
      if(cells[p.index]===team)influence+=amount
      else opposing+=amount
    }
    const opening=pos.ply<cells.length*.17
    value+=edge===0?-34:edge===1?-7:edge<=3?9:4
    value+=Math.min(4,breath.size)*2
    if(closest>4)value+=(opening?star+Math.min(25,closest*1.9):star*.22+9)
    if(closest===2||closest===4)value+=8
    if(opening&&closest===1&&!removed&&!saved&&!threat)value-=16
    value+=Math.min(12,opposing*6)+Math.min(8,influence*5)
    value-=Math.max(0,influence-opposing-.75)*19
    if(!foes&&friends>=2)value-=25
    if(!opposing&&influence>1.4)value-=22
    if(!friends&&foes>=2)value-=12
    if(connected>1)value+=foes?25:8
    if(cut>1)value+=friends?19:7
    value+=removed?94+removed*86:0
    if(breath.size>1)value+=saved?71+saved*(strong?73:42):0
    value+=threat?(strong?31:23)+threat*8:0
    if(breath.size===1&&(!removed||own>removed))value-=94+own*32
    if(strong&&breath.size===2&&foes&&!removed)value-=own*4+5
    if(!removed&&!saved&&!threat&&edge<2&&closest===1&&influence>opposing&&!foes)value-=14
    ranked.push({to:i,score:value,next})
  }
  return ranked.sort((a,b)=>b.score-a.score)
}
export function goGrid(n:number){
  let points=layouts.get(n)
  if(!points){points=grid(n);layouts.set(n,points)}
  return points
}

const pass:Action={to:-1,control:'pass'}
export function go(pos:Position,search:Search):Decision{
  const {passes,n}=pos.go!
  // A pass by the human proposes scoring. They can edit dead groups
  // or resume before accepting, including on a very early pass.
  if(passes)return {move:pass,method:'answerPass'}
  const points=goGrid(n)
  const strong=search.level==='hard'
  const moves=rank(pos,points,strong)
  const best=moves[0]
  if(!best||best.score<1)return {move:pass,method:'noGain'}
  if(pos.ply>n*n*2)return {move:pass,method:'longGame'}
  const reasonable=moves.filter(m=>m.score>0)
  if(search.level==='easy'){
    const wide=search.random()<.55
    const pool=wide?reasonable:reasonable.slice(0,Math.max(2,Math.round(n*.75)))
    return {move:{to:search.pick(pool).to},method:wide?'goPool':'goShortlist'}
  }
  if(!strong){
    const pool=reasonable.filter(m=>m.score>=best.score-Math.max(10,best.score*.2))
    return {move:{to:search.pick(pool,6).to},method:'goTop'}
  }
  let chosen=best,high=-Infinity,answer:Action|undefined
  for(const m of reasonable.slice(0,12)){
    if(m.score<best.score*.4)break
    const reply=rank(m.next,points,true)[0]
    const score=m.score-(reply?.score??0)*.84+search.random()*3
    if(score>high){chosen=m;high=score;answer=reply?{to:reply.to}:undefined}
    if(search.expired())break
  }
  return {move:{to:chosen.to},method:'goReply',reply:answer}
}
