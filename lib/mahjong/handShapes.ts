import {valueHonor,visibleTiles} from './advice.ts'
import {copies,edge,isRed,kinds,normal,rank,tiles,type Tile} from './tiles.ts'
import type {View} from './view.ts'

// An index is the physical position in the rack. A missing index means
// this face has to be collected, never that it exists in the live wall.
export type Piece={tile:Tile;index?:number}
export type Fit={groups:Piece[][];missing:Tile[];spare:number[]}
export function handStock(v:View){
  const rack=v.own.draw?[...v.own.tiles,v.own.draw]:v.own.tiles.slice()
  const unseen=new Map<Tile,Tile[]>()
  for(const t of kinds)unseen.set(t,copies(t))
  for(const t of visibleTiles(v)){
    const pile=unseen.get(normal(t))!
    const i=pile.indexOf(t)
    if(i>=0)pile.splice(i,1)
    else pile.pop()
  }
  return {rack,unseen}
}
export type Stock=ReturnType<typeof handStock>

export function fitHand(stock:Stock,groups:Tile[][],cut?:number):Fit|undefined{
  const used=new Set<number>()
  const needed=new Map<Tile,number>()
  const missing:Tile[]=[]
  const parts:Piece[][]=[]
  for(const group of groups){
    const pieces:Piece[]=[]
    for(const t of group){
      const kind=normal(t)
      let index=-1
      for(const [i,p] of stock.rack.entries()){
        if(i===cut||used.has(i)||normal(p)!==kind)continue
        if(index<0||isRed(p))index=i
      }
      if(index>=0){
        used.add(index)
        pieces.push({tile:stock.rack[index],index})
      }else{
        const n=needed.get(kind)??0
        const tile=stock.unseen.get(kind)?.[n]
        if(!tile)return
        needed.set(kind,n+1)
        missing.push(tile)
        pieces.push({tile})
      }
    }
    parts.push(pieces)
  }
  return {groups:parts,missing,spare:stock.rack.map((_,i)=>i).filter(i=>!used.has(i))}
}

const ids=new Map(kinds.map((t,i)=>[t,i]))
const id=(t:Tile)=>ids.get(normal(t))!
const pairs=kinds.map((_,i)=>[i,i])
const triples=kinds.map((_,i)=>[i,i,i])
const runs=kinds.flatMap((t,i)=>t[0]!=='z'&&rank(t)<=7?[[i,i+1,i+2]]:[])
const sets=[...runs,...triples]
const ends=kinds.filter(edge).map(id)
type Step={groups:number[][];used:number[];cost:number}
type Family={sets?:number[][];start?:number[][];pair?:(t:Tile)=>boolean;limit?:number}

// Keep a small number of distinct partial hands after each group. Pay
// primarily for missing tiles, then for starting from scratch and asking
// for scarce copies. This is an example generator, not a draw simulator.
function search(own:number[],capacity:number[],size:number,save:(groups:number[][])=>void){
  function add(state:Step,group:number[]){
    const used=state.used.slice()
    let cost=state.cost,kept=0
    for(const i of group){
      if(++used[i]>capacity[i])return
      if(used[i]<=own[i])kept++
      else cost+=1000+4-capacity[i]+used[i]
    }
    return {groups:[...state.groups,group],used,cost:cost+(kept===0?30:0)}
  }
  return ({sets:allowed=sets,start=[],pair=()=>true,limit=4}:Family={})=>{
    if(start.length>size)return
    let first:Step={groups:[],used:kinds.map(()=>0),cost:0}
    for(const group of start){
      const next=add(first,group)
      if(!next)return
      first=next
    }
    let best=[first]
    const options=allowed.filter(g=>g.some(i=>own[i]))
    for(let n=start.length;n<=size;n++){
      const pool=n===size?pairs.filter(([i])=>pair(kinds[i])):options
      const next:Step[]=[]
      for(const prev of best)for(const g of pool){
        const state=add(prev,g)
        if(state)next.push(state)
      }
      best=[]
      const seen=new Set<string>()
      for(const state of next.sort((a,b)=>a.cost-b.cost)){
        const key=state.used.join('')
        if(seen.has(key))continue
        seen.add(key)
        best.push(state)
        if(best.length===(n===size?limit:10))break
      }
    }
    for(const s of best)save(s.groups)
  }
}

export function handShapes(v:View,stock=handStock(v)){
  const own=kinds.map(()=>0)
  for(const p of stock.rack)own[id(p)]++
  const capacity=kinds.map((t,i)=>own[i]+stock.unseen.get(t)!.length)
  const fixed=v.own.melds.map(m=>tiles(m).map(id))
  const size=4-fixed.length
  const shapes=new Map<string,Tile[][]>()
  function save(groups:number[][]){
    const key=groups.flat().sort((a,b)=>a-b).join()
    if(!shapes.has(key))shapes.set(key,groups.map(g=>g.map(i=>kinds[i])))
  }
  const build=search(own,capacity,size,save)
  build({limit:7})
  const simple=(t:Tile)=>!edge(t)
  if(fixed.flat().every(i=>simple(kinds[i])))
    build({sets:sets.filter(g=>g.every(i=>simple(kinds[i]))),pair:simple})
  if(!fixed.length)build({sets:runs,pair:t=>!valueHonor(v,t)})
  for(const [i,t] of kinds.entries()){
    if(own[i]>=2&&valueHonor(v,t))build({start:[triples[i]],limit:2})
  }
  const doubles=pairs.filter(([i])=>own[i]>=2)
  if(fixed.every(g=>g[0]===g[1])&&doubles.length+fixed.length>=2)build({sets:triples})
  if(!fixed.length){
    if(doubles.length>=2||own.filter(Boolean).length>=11){
      const best=pairs.filter(([i])=>capacity[i]>=2).sort(([a],[b])=>
        Math.min(own[b],2)-Math.min(own[a],2)||capacity[b]-capacity[a])
      if(best.length>=7)save(best.slice(0,7))
    }
    if(ends.filter(i=>own[i]).length>=8&&ends.every(i=>capacity[i])){
      const head=ends.find(i=>own[i]>=2)??ends.find(i=>own[i]&&capacity[i]>=2)
      if(head!==undefined)save(ends.map(i=>i===head?pairs[i]:[i]))
    }
  }
  for(const suit of 'mps'){
    const match=(t:Tile)=>t[0]===suit||t[0]==='z'
    if(!fixed.flat().every(i=>match(kinds[i]))||stock.rack.filter(match).length+3*fixed.length<9)continue
    build({sets:sets.filter(g=>match(kinds[g[0]])),pair:match})
    const pure=(t:Tile)=>t[0]===suit
    if(fixed.flat().every(i=>pure(kinds[i]))&&stock.rack.filter(pure).length+3*fixed.length>=9)
      build({sets:sets.filter(g=>pure(kinds[g[0]])),pair:pure})
  }
  function series(target:number[][]){
    const start=target.filter(g=>!fixed.some(f=>g.join()===f.join()))
    if(start.length>size||start.flat().filter(i=>!own[i]).length>3)return
    build({start,limit:2})
  }
  for(let i=0;i<7;i++)series([runs[i],runs[7+i],runs[14+i]])
  for(const i of [0,7,14])series([runs[i],runs[i+3],runs[i+6]])
  return Array.from(shapes.values())
}
