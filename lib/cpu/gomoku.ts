import type {Action,Position} from '../game.ts'
import type {Search} from './search.ts'

// Windows that include the candidate square, indexed by direction.
// Looking at every window catches broken lines as well as straight ones.
const lines=Array.from({length:225},(_,i)=>[[1,0],[0,1],[1,1],[1,-1]].map(([dx,dy])=>{
  const windows:number[][]=[]
  for(let j=-4;j<=0;j++){
    const line:number[]=[]
    for(let k=j;k<j+5;k++){
      if(!k)continue
      const x=i%15+k*dx,y=Math.floor(i/15)+k*dy
      if(x>=0&&x<15&&y>=0&&y<15)line.push(y*15+x)
    }
    if(line.length===4)windows.push(line)
  }
  return windows
}))
export const win=1_000_000,forced=125_000
export function rate(board:Int8Array,i:number,player:number){
  let total=0,fours=0,threes=0,last=-1
  for(const axis of lines[i]){
    let two=0,three=0
    for(const window of axis){
      let count=0,blank=0
      for(const p of window){
        if(board[p]===-player){count=-1;break}
        if(board[p])count++
        else blank=p
      }
      if(count===4)return win
      if(count===3&&blank!==last){last=blank;fours++}
      if(count===2)three++
      if(count===1)two++
    }
    if(three>=2)threes++
    total+=two*7+three*75
  }
  if(fours>=2)return forced+total
  if(fours&&threes)return 52000+total
  if(threes>=2)return 17000+total
  return total+fours*4800+threes*840
}

export function gomoku(pos:Position,search:Search):Action{
  const board=Int8Array.from(pos.cells,v=>v==='b'?1:v==='w'?-1:0)
  const who=pos.turn===0?1:-1
  if(!board.some(Boolean))return {to:search.level==='easy'?search.pick([112,111,113,97,127]):112}
  function list(s:number){
    const seen=new Uint8Array(225)
    for(let i=0;i<225;i++)if(board[i]){
      const x=i%15,y=Math.floor(i/15)
      for(let r=Math.max(0,y-2);r<=Math.min(14,y+2);r++)
        for(let c=Math.max(0,x-2);c<=Math.min(14,x+2);c++)seen[r*15+c]=1
    }
    const result=[]
    for(let i=0;i<225;i++)if(!board[i]&&seen[i]){
      const a=rate(board,i,s),b=rate(board,i,-s)
      const center=14-Math.abs(i%15-7)-Math.abs(Math.floor(i/15)-7)
      const score=a===win?win*3:b===win?win*2:a>=forced?win:a+b*.89+center
      result.push({to:i,a,b,score})
    }
    return result.sort((a,b)=>b.score-a.score)
  }
  const root=list(who)
  const top=root[0]
  if(!top)throw Error('No free intersection')
  if(top.a===win)return {to:top.to}
  if(search.level==='easy'){
    const chance=search.random()
    return {to:chance<.29?top.to:chance<.84?search.pick(root,10).to:search.pick(root).to}
  }
  if(top.b===win||top.a>=forced||root.length===1)return {to:top.to}
  if(search.level==='normal'){
    const picks=root.filter(m=>m.score>=top.score*.75)
    return {to:search.pick(picks,3).to}
  }
  function solve(side:number,depth:number,alpha:number,beta:number,distance:number):number{
    search.check()
    const options=list(side)
    const best=options[0]
    if(!best)return 0
    if(best.a===win)return win-distance
    const block=best.b===win
    if(!block&&best.a>=forced)return win-distance-2
    if(depth<=0&&(!block||depth<=-3)){
      // Evaluate the most pressing attack and defence separately.
      let attack=0,defence=0
      for(const m of options){attack=Math.max(attack,m.a);defence=Math.max(defence,m.b)}
      return attack*1.15-defence*.86
    }
    let value=-Infinity
    for(const m of options.slice(0,block?1:depth>=3?8:6)){
      board[m.to]=side
      const v=-solve(-side,depth-1,-beta,-alpha,distance+1)
      board[m.to]=0
      value=Math.max(v,value);alpha=Math.max(alpha,value)
      if(alpha>=beta)break
    }
    return value
  }
  const pick=search.deepen(search.pick(root.filter(m=>m.score>=top.score*.96),3),2,6,(depth,previous)=>{
    const order=[previous,...root.slice(0,12).filter(m=>m!==previous)]
    let value=-Infinity,chosen=previous
    for(const m of order){
      board[m.to]=who
      const bonus=m.score*.018
      const v=-solve(-who,depth-1,-Infinity,-value+bonus,1)+bonus
      board[m.to]=0
      if(v>value){value=v;chosen=m}
    }
    return chosen
  })
  return {to:pick.to}
}
