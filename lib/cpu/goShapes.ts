import type {GoBoard} from './goBoard.ts'

// Shapes that are usually worth answering next to the last move: hane, cuts
// and moves along the edge. X is the player to move, x is anyone but X.
const shapes=[
  'XOX...???','XO....?.?','XO?X..x.?','.O.X.....','XO?O.o?o?','XO?O.X???','?X?O.Oooo','OX?o.O???',
  'X.?O.?   ','OX?X.O   ','?X?x.O   ','?XOx.x   ','?OXX.O   '
]
// Eight neighbours with two bits each, in reading order without the centre.
const table=(()=>{
  const sets=[new Uint8Array(65536),new Uint8Array(65536)]
  const turnRight=(s:string)=>[6,3,0,7,4,1,8,5,2].map(i=>s[i]).join('')
  const flip=(s:string)=>[2,1,0,5,4,3,8,7,6].map(i=>s[i]).join('')
  const swap=(s:string)=>s.replace(/[XOxo]/g,c=>({X:'O',O:'X',x:'o',o:'x'} as Record<string,string>)[c])
  const values:Record<string,number[]>={X:[1],O:[2],'.':[0],x:[0,2,3],o:[0,1,3],'?':[0,1,2,3],' ':[3]}
  for(const shape of shapes)for(const mirrored of [shape,flip(shape)])for(const both of [mirrored,swap(mirrored)]){
    let s=both
    for(let r=0;r<4;r++){
      s=turnRight(s)
      const sides=[0,1,2,3,5,6,7,8].map(i=>values[s[i]])
      const fill=(k:number,bits:number)=>{
        if(k===8){
          sets[0][bits]=1
          // The same shape with the colours exchanged, for White to move.
          let other=0
          for(let j=0;j<8;j++){const v=bits>>2*j&3;other|=(v===1?2:v===2?1:v)<<2*j}
          sets[1][other]=1
          return
        }
        for(const v of sides[k])fill(k+1,bits|v<<2*k)
      }
      fill(0,0)
    }
  }
  return sets
})()
export function shaped(b:GoBoard,p:number){
  const {color,shape:{w}}=b
  return table[b.turn-1][color[p-w-1]|color[p-w]<<2|color[p-w+1]<<4|color[p-1]<<6|color[p+1]<<8|color[p+w-1]<<10|color[p+w]<<12|color[p+w+1]<<14]===1
}
