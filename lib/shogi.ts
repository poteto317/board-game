import {Illegal,other,stone,validIndex,type Side} from './common.ts'
import type {Action,Position} from './game.ts'

export const handOrder=['r','b','g','s','n','l','p'] as const
export type Hand=Record<string,number>
export type ShogiState={hands:[Hand,Hand];history:string[];checks:string}
const blank=():Hand=>Object.fromEntries(handOrder.map(p=>[p,0]))
const zone=(rank:number,side:Side)=>side===0?rank<=2:rank>=6
const rank=(i:number)=>Math.floor(i/9)
const step=(side:Side)=>side===0?-1:1
const owner=(piece:string):Side=>piece[0]==='b'?0:1
export const shogiSquare=(i:number)=>(9-i%9)+'一二三四五六七八九'[rank(i)]
export const symbols:Record<string,string>={k:'玉',g:'金',s:'銀',n:'桂',l:'香',p:'歩',b:'角',r:'飛',S:'全',N:'圭',L:'杏',P:'と',B:'馬',R:'龍'}
export const shogiNames:Record<string,string>={k:'玉将',g:'金将',s:'銀将',n:'桂馬',l:'香車',p:'歩兵',b:'角行',r:'飛車',S:'成銀',N:'成桂',L:'成香',P:'と金',B:'馬',R:'龍'}
const promoted='plnsbr'
const glyphs='plnsgbrkPLNSBR'

// Encode the side, every board square and both hands. History belongs to
// the server position and survives reconnects and undo.
function identity(p:Position){
  const pieces=p.cells.map(v=>v?String.fromCharCode(65+owner(v)*14+glyphs.indexOf(v[1])):'.').join('')
  const hands=p.shogi!.hands.map(h=>handOrder.map(k=>String.fromCharCode(65+(h[k]||0))).join('')).join('')
  return String(p.turn)+pieces.replace(/\.{2,}/g,run=>String(run.length))+hands
}
export function shogiStart():Position{
  const cells:string[]=Array(81).fill('')
  for(const side of [0,1] as const){
    const team=stone(side)
    const index=(i:number)=>side===1?i:80-i
    for(let x=0;x<9;x++){
      cells[index(x)]=team+'lnsgkgsnl'[x]
      cells[index(x+18)]=team+'p'
    }
    cells[index(10)]=team+'r'
    cells[index(16)]=team+'b'
  }
  const pos:Position={kind:'shogi',turn:0,ply:0,cells,shogi:{hands:[blank(),blank()],history:[],checks:''}}
  pos.shogi!.history.push(identity(pos))
  return pos
}
const immobile=(p:string,y:number,side:Side)=>{
  const remaining=side===0?y:8-y
  return ((p==='p'||p==='l')&&remaining===0)||(p==='n'&&remaining<2)
}
export function shogiPromotion(pos:Position,from:number,to:number):'forced'|'choice'|'none'{
  const piece=pos.cells[from]?.[1]
  if(!piece||!promoted.includes(piece)||(!zone(rank(from),pos.turn)&&!zone(rank(to),pos.turn)))return 'none'
  return immobile(piece,rank(to),pos.turn)?'forced':'choice'
}
function targets(cells:string[],from:number){
  const piece=cells[from],s=step(owner(piece)),p=piece[1]
  const dest:number[]=[]
  function add(dx:number,dy:number,slide=false){
    let x=from%9+dx,y=rank(from)+s*dy
    while(x>=0&&x<9&&y>=0&&y<9){
      const i=y*9+x
      if(cells[i][0]!==piece[0])dest.push(i)
      if(!slide||cells[i])break
      x+=dx;y+=s*dy
    }
  }
  function diagonal(slide=false){add(-1,1,slide);add(1,1,slide);add(-1,-1,slide);add(1,-1,slide)}
  function straight(slide=false){add(1,0,slide);add(-1,0,slide);add(0,1,slide);add(0,-1,slide)}
  switch(p){
    case 'p':add(0,1);break
    case 'l':add(0,1,true);break
    case 'n':add(-1,2);add(1,2);break
    case 's':diagonal();add(0,1);break
    case 'g':case 'S':case 'N':case 'P':case 'L':straight();add(-1,1);add(1,1);break
    case 'k':straight();diagonal();break
    case 'b':case 'B':diagonal(true);if(p==='B')straight();break
    case 'r':case 'R':straight(true);if(p==='R')diagonal();break
  }
  return dest
}
function checked(cells:string[],side:Side){
  const king=cells.indexOf(stone(side)+'k'),enemy=stone(other(side))
  return king===-1||cells.some((v,i)=>v[0]===enemy&&targets(cells,i).includes(king))
}
function safe(cells:string[],side:Side,from:number,to:number){
  if(cells[to][1]==='k')return false
  const trial=cells.slice()
  trial[to]=trial[from];trial[from]=''
  return !checked(trial,side)
}
function canMove(cells:string[],side:Side){
  return cells.some((v,i)=>v[0]===stone(side)&&targets(cells,i).some(to=>safe(cells,side,i,to)))
}
function dropAllowed(pos:Position,piece:string,to:number){
  const {cells,turn}=pos,team=stone(turn)
  if(!validIndex(to,81)||cells[to]||!handOrder.some(k=>piece===k)||!pos.shogi!.hands[turn][piece])return false
  if(immobile(piece,rank(to),turn))return false
  if(piece==='p'){
    for(let i=to%9;i<81;i+=9)if(cells[i]===team+'p')return false
  }
  const trial=cells.slice()
  trial[to]=team+piece
  if(checked(trial,turn))return false
  // Direct checks from a dropped pawn have no interposing square. The
  // defending player must be able to capture it or move their king.
  if(piece==='p'&&trial[to+step(turn)*9]===stone(other(turn))+'k'&&!canMove(trial,other(turn)))return false
  return true
}
export function shogiDrops(pos:Position,piece:string){
  const result:number[]=[]
  if(!pos.shogi||pos.outcome||!pos.shogi.hands[pos.turn][piece])return result
  for(let i=0;i<81;i++)if(dropAllowed(pos,piece,i))result.push(i)
  return result
}
export function shogiLegal(pos:Position,from?:number){
  if(pos.outcome||!validIndex(from,81)||pos.cells[from][0]!==stone(pos.turn))return []
  return targets(pos.cells,from).filter(to=>safe(pos.cells,pos.turn,from,to))
}
function canPlay(pos:Position){
  if(canMove(pos.cells,pos.turn))return true
  for(const p of handOrder)if(pos.shogi!.hands[pos.turn][p]){
    for(let i=0;i<81;i++)if(dropAllowed(pos,p,i))return true
  }
  return false
}
export function declarePoints(pos:Position){
  if(!pos.shogi||pos.outcome||pos.ply>=500||checked(pos.cells,pos.turn))return 0
  const side=pos.turn,team=stone(side)
  if(!zone(rank(pos.cells.indexOf(team+'k')),side))return 0
  let count=0,points=0
  const worth=(c:string)=>'br'.includes(c.toLowerCase())?5:1
  for(let i=0;i<81;i++){
    const v=pos.cells[i]
    if(v[0]!==team||v[1]==='k'||!zone(rank(i),side))continue
    count++;points+=worth(v[1])
  }
  for(const p of handOrder)points+=(pos.shogi.hands[side][p]||0)*worth(p)
  return count>=10&&points>=24?points:0
}

function adjudicate(p:Position){
  const s=p.shogi!
  if(checked(p.cells,p.turn))p.check=p.cells.indexOf(stone(p.turn)+'k')
  if(!canPlay(p)){
    p.outcome={winner:other(p.turn),reason:p.check!==undefined?'詰み':'指せる手がありません'}
    return
  }
  const key=identity(p)
  const previous:number[]=[]
  for(let i=0;i<s.history.length;i++)if(s.history[i]===key)previous.push(i)
  s.history.push(key)
  s.checks+=p.check===undefined?'.':String(other(p.turn))
  if(previous.length>=3){
    const start=previous[previous.length-3]
    for(const side of [0,1] as const){
      let continuous=true
      for(let i=start+(p.turn===side?0:1);i<s.checks.length;i+=2){
        if(s.checks[i]!==String(side)){continuous=false;break}
      }
      if(continuous){
        p.outcome={winner:other(side),reason:'連続王手の千日手'}
        return
      }
    }
    p.outcome={winner:null,reason:'千日手'}
  }else if(p.ply>=500&&p.check===undefined)p.outcome={winner:null,reason:'持将棋'}
}
export function shogiAction(pos:Position,a:Action):Position{
  if(!pos.shogi)throw new Illegal()
  if(a.control!==undefined){
    const points=declarePoints(pos)
    if(a.control!=='declare'||!points||a.to!==-1||a.from!==undefined||a.drop!==undefined)throw new Illegal()
    return {...pos,outcome:{winner:points>=31?pos.turn:null,reason:'入玉宣言（'+points+'点）'}}
  }
  const {from,to,drop,promotion}=a
  if(!validIndex(to,81))throw new Illegal()
  const {turn}=pos,cells=pos.cells.slice()
  const hands:[Hand,Hand]=[{...pos.shogi.hands[0]},{...pos.shogi.hands[1]}]
  const last:Action={to}
  if(drop!==undefined){
    if(typeof drop!=='string'||from!==undefined||promotion!==undefined||!dropAllowed(pos,drop,to))throw new Illegal()
    hands[turn][drop]--
    cells[to]=stone(turn)+drop
    last.drop=drop
  }else{
    if(!validIndex(from,81)||!shogiLegal(pos,from).includes(to))throw new Illegal()
    if(promotion!==undefined&&promotion!=='+')throw new Illegal()
    const mode=shogiPromotion(pos,from,to)
    if(mode==='none'&&promotion)throw new Illegal()
    const promote=mode==='forced'||promotion==='+'
    if(cells[to]){
      const taken=cells[to][1].toLowerCase()
      hands[turn][taken]=(hands[turn][taken]||0)+1
    }
    cells[to]=stone(turn)+(promote?cells[from][1].toUpperCase():cells[from][1])
    cells[from]='';last.from=from
    if(promote)last.promotion='+'
  }
  const history=pos.shogi.history.length?[...pos.shogi.history]:[identity(pos)]
  const next:Position={kind:'shogi',cells,turn:other(turn),ply:pos.ply+1,last,shogi:{hands,history,checks:pos.shogi.checks}}
  adjudicate(next)
  return next
}

