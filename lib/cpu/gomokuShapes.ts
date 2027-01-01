// What one line becomes when a player adds a stone at its centre. Each step
// up is one stone closer to five. "Open" means that the next stone can turn
// it into the stronger shape on two sides.
export const shape={none:0,one:1,two:2,openTwo:3,three:4,openThree:5,four:6,openFour:7,five:8} as const
// The strongest meaning of all four lines through one empty square.
export const threat={none:0,three:1,doubleThree:2,four:3,fourThree:4,wins:5,five:6} as const

// Classify the eight squares around the centre: 0 empty, 1 own, 2 blocked.
export const shapes=(()=>{
  const memo=new Int8Array(3**9).fill(-1)
  const power=Array.from({length:9},(_,i)=>3**i)
  const line=new Uint8Array(9)
  function classify(key:number):number{
    if(memo[key]>=0)return memo[key]
    for(let i=0,k=key;i<9;i++,k=Math.floor(k/3))line[i]=k%3
    let low=4,high=4
    while(low>0&&line[low-1]===1)low--
    while(high<8&&line[high+1]===1)high++
    let result:number=shape.none
    if(high-low>=4)result=shape.five
    else{
      // Every empty square is tried, and the result never counts a line that
      // does not use the stone in the centre.
      const empty=[...line.keys()].filter(i=>line[i]===0)
      let fives=0,best=-1
      for(const i of empty){
        const next=classify(key+power[i])
        if(next===shape.five)fives++
        best=Math.max(best,next)
      }
      if(fives)result=fives>1?shape.openFour:shape.four
      else if(best===shape.openFour)result=shape.openThree
      else if(best===shape.four)result=shape.three
      else if(best===shape.openThree)result=shape.openTwo
      else if(best===shape.three)result=shape.two
      else if(best>=shape.two)result=shape.one
    }
    return memo[key]=result
  }
  // Two bits per square: 0 empty, 1 black, 2 white, 3 outside the board.
  const tables=[new Uint8Array(65536),new Uint8Array(65536)]
  for(let bits=0;bits<65536;bits++)for(let player=0;player<2;player++){
    let key=power[4]
    for(let j=0;j<8;j++){
      const v=bits>>>2*j&3
      key+=power[j<4?j:j+1]*(!v?0:v===player+1?1:2)
    }
    tables[player][bits]=classify(key)
  }
  return tables
})()

// How useful a square looks when sorting moves, and how much it adds to the
// value of a position. The values follow a fit to the results of trial games.
// Both tables decide the moves of published IDs.
const order=[0,2,6,16,20,60,70,400,2000],gauge=[0,0,1,5,10,24,24,30,30]
export const pack=(a:number,b:number,c:number,d:number)=>a|b<<4|c<<8|d<<12
export const kinds=new Uint8Array(65536),orders=new Int16Array(65536),gauges=new Int16Array(65536)
for(let a=0;a<9;a++)for(let b=0;b<9;b++)for(let c=0;c<9;c++)for(let d=0;d<9;d++){
  const all=[a,b,c,d],key=pack(a,b,c,d),count=(s:number)=>all.filter(x=>x===s).length
  const fours=count(shape.four),threes=count(shape.openThree)
  const kind=count(shape.five)?threat.five:count(shape.openFour)||fours>1?threat.wins:
    fours&&threes?threat.fourThree:fours?threat.four:threes>1?threat.doubleThree:threes?threat.three:threat.none
  kinds[key]=kind
  orders[key]=all.reduce((s,x)=>s+order[x],0)+[0,0,120,0,250,400,4000][kind]
  gauges[key]=all.reduce((s,x)=>s+gauge[x],0)+[0,0,20,0,45,30,0][kind]
}
