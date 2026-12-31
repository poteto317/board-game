import {Board,count} from './reversiBits.ts'

// Count a stable run from each occupied corner. A full edge is stable even
// when its colours alternate. With an open corner, leaving a gap next to
// our edge discs is usually better than playing the adjacent square first.
function edgeValue(mine:number,other:number){
  if((mine|other)===255)return 30*count(mine)
  let score=0
  for(let m=1;m&mine;m<<=1)score+=30
  for(let m=128;m&mine;m>>=1)score+=30
  if(!((mine|other)&1)&&(mine&2))score-=(mine&4)?9:45
  if(!((mine|other)&128)&&(mine&64))score-=(mine&32)?9:45
  if((mine&0x7c)===0x7c|| (mine&0x3e)===0x3e)score-=20
  return score
}

// The shared CPU worker also runs other games. Build this table only
// for a search that actually evaluates a Reversi position.
function buildEdges(){
  const edges=new Int16Array(65536)
  for(let i=0;i<edges.length;i++){
    const a=i&255,b=i>>>8
    if(!(a&b))edges[i]=edgeValue(a,b)-edgeValue(b,a)
  }
  return edges
}
let edgeTable:Int16Array|undefined

// Gather one file from four bytes into one nibble.
function file(word:number){
  return Math.imul(word&0x01010101,0x01020408)>>>24
}
function edgeDiff(p:number,q:number,o:number,r:number){
  const edges=edgeTable??=buildEdges()
  return edges[(p&255)|((o&255)<<8)]+edges[(q>>>24)|((r>>>24)<<8)]
    +edges[file(p)|(file(q)<<4)|(file(o)<<8)|(file(r)<<12)]
    +edges[file(p>>>7)|(file(q>>>7)<<4)|(file(o>>>7)<<8)|(file(r>>>7)<<12)]
}

function horizontal(bits:number){
  return ((bits&0x7f7f7f7f)<<1)|((bits&0xfefefefe)>>>1)
}

function neighbours(low:number,high:number){
  const l=horizontal(low),row=l|low
  return l|(row<<8)|(row>>>8)|((high|horizontal(high))<<24)
}

function reverseNeighbours(low:number,high:number){
  const h=horizontal(high),row=h|high
  return h|(row<<8)|(row>>>8)|((low|horizontal(low))>>>24)
}

function mobility(a:number,b:number){
  return count(a)+count(b)+5*(count(a&0x81)+count(b&0x81000000))
}

// The scratch position is consumed synchronously without recursion.
const reply=new Board()
export function heuristic(board:Board,empty:number){
  const {p,q,o,r,low,high}=board
  reply.set(o,r,p,q)
  const moves=mobility(low,high)-mobility(reply.low,reply.high)
  const a=~(p|o),b=~(q|r)
  const near=neighbours(a,b),far=reverseNeighbours(a,b)
  const frontier=count(o&near)+count(r&far)-count(p&near)-count(q&far)
  const potential=count(neighbours(o,r)&a)+count(reverseNeighbours(o,r)&b)
    -count(neighbours(p,q)&a)-count(reverseNeighbours(p,q)&b)
  const corner=count(p&129)+count(q&0x81000000)-count(o&129)-count(r&0x81000000)
  const x=((a&1)<<9)|((a&128)<<7),y=((b>>>9)&0x00400000)|((b>>>7)&0x00020000)
  const danger=count(p&x)+count(q&y)-count(o&x)-count(r&y)
  const material=count(p)+count(q)-count(o)-count(r)
  const discWeight=empty<9?15:empty<14?5:empty<22?1:-2
  return corner*218+edgeDiff(p,q,o,r)+(empty<16?14:23)*moves
    +(empty<16?3:8)*potential+frontier*5-danger*122+discWeight*material
}
