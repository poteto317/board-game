import { Illegal,other,stone,validIndex,type Side } from './common.ts'
import type { Action,Position } from './game.ts'

export const goSizes=[9,13,19] as const
export type GoSize=typeof goSizes[number]
export const komi=6.5
export type Review={dead:number[];neutral:number[];agreed:Side[]}
export type GoState={
  n:GoSize
  captures:[number,number]
  passes:number
  previous?:string
  review?:Review
}
type Pair=[number,number]
export function goStart(n:GoSize=9):Position{
  if(!goSizes.includes(n))throw new Illegal()
  return {kind:'go',turn:0,cells:Array(n*n).fill(''),ply:0,go:{n,captures:[0,0],passes:0}}
}
function edges(n:number){
  return Array.from({length:n*n},(_,i)=>{
    const result:number[]=[]
    if(i>=n)result.push(i-n)
    if(i<n*(n-1))result.push(i+n)
    if(i%n>0)result.push(i-1)
    if(i%n!==n-1)result.push(i+1)
    return result
  })
}
const adjacency={9:edges(9),13:edges(13),19:edges(19)}
function group(cells:string[],i:number,n:GoSize){
  const points=new Set([i]),edges=new Set<string>()
  for(const point of points){
    for(const neighbor of adjacency[n][point]){
      if(cells[neighbor]===cells[i])points.add(neighbor)
      else edges.add(cells[neighbor])
    }
  }
  return {points,edges}
}
const signature=(cells:string[])=>cells.map(c=>c||'.').join('')
// Empty points surrounded by one colour count as territory. A player's
// prisoners include the opponent's stones marked dead during review.
export function countGo(pos:Position){
  const go=pos.go!,cells=pos.cells.slice()
  const prisoners:Pair=[...go.captures],territory:Pair=[0,0]
  const neutral=new Set(go.review?.neutral),seen=new Set<number>()
  const owner:string[]=Array(cells.length).fill('')
  for(const i of go.review?.dead||[]){
    prisoners[cells[i]==='w'?0:1]++
    cells[i]=''
  }
  for(let i=0;i<cells.length;i++){
    if(cells[i]||seen.has(i))continue
    const region=group(cells,i,go.n)
    for(const point of region.points)seen.add(point)
    if(region.edges.size!==1||neutral.has(i))continue
    const side=region.edges.has('b')?0:1
    territory[side]+=region.points.size
    for(const point of region.points)owner[point]=stone(side)
  }
  const totals:Pair=[territory[0]+prisoners[0],territory[1]+prisoners[1]+komi]
  return {owner,prisoners,territory,totals}
}
export function goResult(pos:Position){
  const {totals}=countGo(pos)
  const margin=Math.abs(totals[0]-totals[1])
  const gap=margin===.5?'半目':Math.floor(margin)+'目半'
  return {winner:(totals[0]>totals[1]?0:1) as Side,reason:gap+'勝ち'}
}
function afterPass(pos:Position):Position{
  const g=pos.go!,passes=g.passes+1
  const review=passes===2?{dead:[],neutral:[],agreed:[]}:undefined
  return {...pos,go:{n:g.n,captures:g.captures,passes,review},turn:other(pos.turn),ply:pos.ply+1,last:{control:'pass',to:-1}}
}
function reviewAction(pos:Position,{control,to}:Action,actor:Side):Position{
  const g=pos.go!,r=g.review!
  if(control==='resume'&&to===-1){
    return {...pos,go:{n:g.n,captures:g.captures,passes:0},turn:other(actor),last:undefined}
  }
  if(control==='accept'&&to===-1&&!r.agreed.includes(actor)){
    const agreed=[...r.agreed,actor]
    return {...pos,go:{...g,review:{...r,agreed}},turn:other(actor),
      outcome:agreed.length===2?goResult(pos):undefined}
  }
  if(control!=='mark'||!validIndex(to,pos.cells.length))throw new Illegal()
  const dead=new Set(r.dead),neutral=new Set(r.neutral)
  if(pos.cells[to]){
    const remove=dead.has(to)
    for(const i of group(pos.cells,to,g.n).points){
      if(remove)dead.delete(i)
      else dead.add(i)
    }
    // The edit can merge a pair of regions. Recalculate their boundaries.
    neutral.clear()
  }else{
    const cells=pos.cells.map((c,i)=>dead.has(i)?'':c)
    const region=group(cells,to,g.n)
    if(region.edges.size!==1)throw new Illegal('ここはすでにどちらの地にもなりません。')
    const remove=neutral.has(to)
    for(const i of region.points){
      if(remove)neutral.delete(i)
      else neutral.add(i)
    }
  }
  return {...pos,go:{...g,review:{dead:[...dead],neutral:[...neutral],agreed:[]}}}
}

export function placeGo(pos:Position,to:number):Position{
  const g=pos.go!,n=g.n
  if(!validIndex(to,n*n)||pos.cells[to])throw new Illegal('空いている交点を選んでください。')
  const cells=pos.cells.slice(),captures:Pair=[...g.captures]
  const enemy=stone(other(pos.turn))
  cells[to]=stone(pos.turn)
  // Opposing groups are removed first, even when the new stone appears surrounded.
  for(const i of adjacency[n][to]){
    if(cells[i]!==enemy)continue
    const adjacent=group(cells,i,n)
    if(adjacent.edges.has(''))continue
    for(const p of adjacent.points)cells[p]=''
    captures[pos.turn]+=adjacent.points.size
  }
  if(!group(cells,to,n).edges.has(''))throw new Illegal('自分の石が取られる場所には打てません。')
  if(g.previous&&signature(cells)===g.previous)throw new Illegal('コウです。別の場所に一手打ってから取り返せます。')
  const previous=captures[pos.turn]-g.captures[pos.turn]===1?signature(pos.cells):undefined
  return {kind:'go',turn:other(pos.turn),ply:pos.ply+1,last:{to},cells,go:{n,captures,passes:0,previous}}
}
export function goAction(pos:Position,a:Action,actor:Side){
  if(!pos.go||a.drop!==undefined||a.promotion!==undefined||a.from!==undefined)throw new Illegal()
  if(pos.go.review)return reviewAction(pos,a,actor)
  if(pos.turn!==actor)throw new Illegal()
  if(a.control==='pass'&&a.to===-1)return afterPass(pos)
  if(a.control!==undefined)throw new Illegal()
  return placeGo(pos,a.to)
}
export function goLegal(pos:Position){
  const points:number[]=[]
  if(pos.outcome||pos.go?.review)return points
  for(let i=0;i<pos.cells.length;i++)if(!pos.cells[i]){
    try{placeGo(pos,i);points.push(i)}catch(e){if(!(e instanceof Illegal))throw e}
  }
  return points
}

