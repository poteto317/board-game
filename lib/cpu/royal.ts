import {Chess,type Move} from 'chess.js'
import {type Position,type Action,play} from '../game.ts'
import {declarePoints,handOrder,shogiLegal,shogiPromotion,shogiDrops} from '../shogi.ts'
import type {Decision,Variation} from './decision.ts'
import type {Search} from './search.ts'

export const mate=1_000_000
type Node={
  action:Action
  fen?:string
  shogi?:Position
  value:number  // material and shape, in the moving player's perspective
  order:number
  check:boolean
  tactical:boolean
  final?:number
}
const idx=(name:string)=>(8-Number(name[1]))*8+name.charCodeAt(0)-97
export const chessWorth:Record<string,number>={k:0,p:100,n:320,b:335,r:510,q:930}
function chessValue(fen:string,white:boolean){
  let i=0,score=0,material=0,whiteKing=0,blackKing=0,whiteBishops=0,blackBishops=0
  const files=new Int8Array(16)
  for(const c of fen){
    if(c===' ')break
    if(c==='/')continue
    if(c>='1'&&c<='8'){i+=Number(c);continue}
    const p=c.toLowerCase(),us=p!==c,x=i%8,y=us?7-(i>>3):i>>3
    const centre=7-Math.abs(x-3.5)-Math.abs(y-3.5)
    let v=chessWorth[p]
    if(p==='p'){
      v+=y*6+centre*3+((x===3||x===4)&&y>=3?13:0)+(y===6?46:0)
      files[(us?0:8)+x]++
    }else if(p==='k'){
      if(us)whiteKing=i
      else blackKing=i
    }else {
      material+=v
      if(p==='n'||p==='b'){
        v+=centre*(p==='n'?8:5)-(y===0?10:0)
        if(p==='b'){if(us)whiteBishops++;else blackBishops++}
      }else if(p==='r')v+=(y===6?22:0)+centre*1.3
      else if(p==='q')v+=centre*1.7
    }
    score+=us?v:-v
    i++
  }
  for(let f=0;f<16;f++)if(files[f]){
    const isolated=(f%8===0||!files[f-1])&&(f%8===7||!files[f+1])
    score+=(f<8?-1:1)*((files[f]-1)*16+(isolated?9:0))
  }
  function safety(sq:number,light:boolean){
    const x=sq%8,y=light?7-(sq>>3):sq>>3
    if(material<2300)return (7-Math.abs(x-3.5)-Math.abs(y-3.5))*9
    return (y===0&&(x===6||x===2)?36:0)-y*12
  }
  score+=safety(whiteKing,true)-safety(blackKing,false)+(whiteBishops>1?22:0)-(blackBishops>1?22:0)
  return white?score:-score
}
export function chessMoves(fen:string,repeats?:Record<string,number>):Node[]{
  const game=new Chess(fen,{skipValidation:true})
  const white=game.turn()==='w'
  return game.moves({verbose:true}).map((m:Move)=>{
    const action:Action={from:idx(m.from),to:idx(m.to)}
    if(m.promotion)action.promotion=m.promotion
    const check=m.san.endsWith('+'),won=m.san.endsWith('#')
    const value=chessValue(m.after,white)
    const capture=m.captured?chessWorth[m.captured]:0,promote=m.promotion?chessWorth[m.promotion]:0
    const repeat=repeats?.[m.after.split(' ').slice(0,4).join(' ')]??0
    const draw=repeat>=2||Number(m.after.split(' ')[4])>=100
    return {action,fen:m.after,check,value,order:value+capture*.6+promote*.5+(check?64:0)-(capture?chessWorth[m.piece]*.05:0),
      tactical:!!(capture||promote||check),final:won?mate:draw?0:undefined}
  })
}

export const shogiWorth:Record<string,number>={p:100,l:295,n:330,s:455,g:540,b:830,r:990,P:570,L:552,N:550,S:565,B:1100,R:1270,k:0}
function shogiValue(pos:Position){
  let score=0
  const bk=pos.cells.indexOf('bk'),wk=pos.cells.indexOf('wk')
  function dist(a:number,b:number){return Math.max(Math.abs(a%9-b%9),Math.abs(Math.floor(a/9)-Math.floor(b/9)))}
  for(let i=0;i<81;i++){
    const c=pos.cells[i]
    if(!c)continue
    const p=c[1],black=c[0]==='b',x=i%9,y=black?8-Math.floor(i/9):Math.floor(i/9)
    const centre=4-Math.abs(x-4)
    const own=black?bk:wk,enemy=black?wk:bk
    let v=shogiWorth[p]
    if(p==='k')v-=y*11+centre*3
    else{
      if('gs'.includes(p))v+=Math.max(0,3-dist(i,own))*14
      if(p==='p')v+=y*6+centre*2+(y>4?26:0)
      if(p==='p'&&y>2&&(black?x===2||x===7:x===6||x===1))v+=27
      if(p==='r'||p==='b')v+=centre*2+(y>=5?19:0)
      if(p==='s'||p==='n')v+=Math.min(3,y)*7+centre*3
      if(p===p.toUpperCase())v+=Math.max(0,8-dist(i,enemy))*7
      v+=Math.max(0,3-dist(i,enemy))*21
    }
    score+=black?v:-v
  }
  const hands=pos.shogi!.hands
  for(const p of handOrder)score+=(hands[0][p]-hands[1][p])*shogiWorth[p]*1.04
  return pos.turn===1?score:-score
}
export function shogiMoves(pos:Position):Node[]{
  const list:Node[]=[]
  function add(action:Action){
    const next=play(pos,action)
    const check=next.check!==undefined,cap=pos.cells[action.to]
    const value=shogiValue(next)
    const capture=cap?shogiWorth[cap[1]]:0
    const final=next.outcome?next.outcome.winner===null?0:next.outcome.winner===pos.turn?mate:-mate:undefined
    list.push({action,shogi:next,check,value,final,
      order:value+capture*.45+(check?84:0),tactical:!!(capture||check||next.last?.promotion)})
  }
  const declaration=declarePoints(pos)
  if(declaration)add({control:'declare',to:-1})
  for(let from=0;from<81;from++)for(const to of shogiLegal(pos,from)){
    const mode=shogiPromotion(pos,from,to)
    if(mode!=='forced')add({from,to})
    if(mode!=='none')add({from,to,promotion:'+'})
  }
  for(const drop of handOrder)for(const to of shogiDrops(pos,drop))add({drop,to})
  return list
}

// Both games use their normal legal move generators. Search can be
// interrupted between nodes without changing the user's position.
export function royal(pos:Position,search:Search):Decision{
  const hard=search.level==='hard'
  const root=pos.shogi?shogiMoves(pos):chessMoves(pos.fen!,pos.repeats)
  if(!root.length)throw Error('No legal move')
  if(root.length===1)return {move:root[0].action,method:'only'}
  const compare=(a:Node,b:Node)=>(b.final??b.order)-(a.final??a.order)
  root.sort(compare)
  if(search.level==='easy'){
    const pool=root.filter(n=>n.final!==-mate)
    const options=pool.length?pool:root
    const shortlist=search.random()<.44
    const move=search.pick(options,shortlist?5:options.length).action
    return {move,method:shortlist?'shortlist':'random'}
  }
  if(root[0].final===mate)return {move:root[0].action,method:'win'}
  const children=new Map<Node,Node[]>()
  function opponent(node:Node,depth:number,alpha:number,beta:number,ply:number,extra:number,line?:Variation):number{
    search.check()
    const quiet=depth<=0
    if(quiet&&(extra<=0||!node.tactical))return -node.value
    let options=children.get(node)
    if(!options){
      options=node.shogi?shogiMoves(node.shogi):chessMoves(node.fen!)
      if(!options.length)return node.check?-mate+ply:0
      options.sort(compare)
      if(ply===1)children.set(node,options)
    }
    if(options[0].final===mate){
      if(line)line.reply=options[0].action
      return mate-ply
    }
    let high=-Infinity,seen=0
    if(quiet&&!node.check){
      high=-node.value
      if(high>=beta)return high
      alpha=Math.max(alpha,high)
    }
    for(const m of options){
      if(quiet&&!node.check&&!m.tactical)continue
      // Limit quiet branches with many shogi drops. All legal escapes,
      // checks and immediate mate threats still receive consideration.
      if(!node.check&&!m.tactical&&seen++>=(quiet?5:depth>=2?20:36))continue
      let value=m.final
      if(value===undefined){
        if(depth<=1&&(!extra||!m.tactical))value=m.value
        else value=-opponent(m,depth-1,-beta,-alpha,ply+1,quiet?extra-1:extra)
      }
      if(line&&value>high)line.reply=m.action
      high=Math.max(high,value)
      alpha=Math.max(alpha,value)
      if(alpha>=beta)break
    }
    return high
  }
  const noise=new Map(root.map(m=>[m,search.random()*(hard?7:52)]))
  const candidates=root.filter((m,i)=>i<42||m.check||m.final!==undefined||pos.check!==undefined)
  const first=hard?root[0]:search.pick(root.filter(m=>m.order>=root[0].order-36),3)
  let reply:Action|undefined
  const choice=search.deepen(first,2,hard?6:2,(depth,prior)=>{
    let high=-Infinity,best=prior,bestLine:Variation={}
    const ordered=[prior,...candidates.filter(m=>m!==prior)]
    for(const m of ordered){
      const bias=(noise.get(m)??0)+(m.check?4:0)
      const ext=hard&&depth>=3?2:0
      const line:Variation={}
      const value=m.final??(-opponent(m,depth-1,-Infinity,-high+bias,1,ext,line)+bias)
      if(value>high){best=m;high=value;bestLine=line}
    }
    reply=bestLine.reply
    return best
  })
  return {move:choice.action,reply,method:search.completed?'search':'quick'}
}
