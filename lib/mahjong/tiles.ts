export type Tile=string
export const winds=['東','南','西','北']
export const honors=[...winds,'白','發','中']
export const suits=['萬','筒','索']
export const numbers='一二三四五六七八九'
export const normal=(tile:Tile)=>tile[1]==='0'?tile[0]+'5':tile
export const isRed=(tile:Tile)=>tile[1]==='0'
export const rank=(tile:Tile)=>Number(tile[1])||5
export const edge=(tile:Tile)=>tile[0]==='z'||rank(tile)===1||rank(tile)===9
export const name=(tile:Tile)=>tile[0]==='z'?honors[rank(tile)-1]:
  (isRed(tile)?'赤':'')+numbers[rank(tile)-1]+suits['mps'.indexOf(tile[0])]
export const validTile=(v:unknown):v is Tile=>typeof v==='string'&&/^(?:[mps][0-9]|z[1-7])$/.test(v)
export const nextDora=(tile:Tile)=>{
  const n=rank(tile)
  return tile[0]+(tile[0]==='z'?(n<=4?n%4+1:(n-4)%3+5):n%9+1)
}

export function tiles(text:string):Tile[]{
  let suit=''
  const result:Tile[]=[]
  for(const c of text){
    if('mpsz'.includes(c))suit=c
    if(validTile(suit+c))result.push(suit+c)
  }
  return result
}

export function meldName(meld:string){
  const faces=tiles(meld)
  if(faces.length===4)return /[+=-]/.test(meld)?'カン':'暗槓'
  return normal(faces[0])===normal(faces[2])?'ポン':'チー'
}

export const kinds=tiles('m123456789p123456789s123456789z1234567')
export const copies=(t:Tile)=>[t,t,t,t[1]==='5'&&t[0]!=='z'?t[0]+'0':t]
const pack=kinds.flatMap(copies)
const signature=pack.slice().sort().join('')
export const validWall=(p:unknown):p is Tile[]=>Array.isArray(p)&&p.length===136&&
  p.every(validTile)&&p.slice().sort().join('')===signature
export const order=(a:Tile,b:Tile)=>'mpsz'.indexOf(a[0])-'mpsz'.indexOf(b[0])||
  rank(a)-rank(b)||Number(b[1])-Number(a[1])
export const sorted=(ts:Tile[])=>ts.slice().sort(order)

export function wall():Tile[]{
  const p=pack.slice()
  const bytes=new Uint8Array(256)
  let pos=bytes.length
  for(let i=p.length-1;i>0;i--){
    const limit=256-256%(i+1)
    let b
    do{
      if(pos===bytes.length){crypto.getRandomValues(bytes);pos=0}
      b=bytes[pos++]
    }while(b>=limit)
    const j=b%(i+1)
    const temp=p[i]
    p[i]=p[j]
    p[j]=temp
  }
  return p
}
