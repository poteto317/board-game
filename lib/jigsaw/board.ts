export type Puzzle={side:number,order:number[],placed:number[]}

export function createPuzzle(side:number,random:()=>number=Math.random):Puzzle{
  if(!Number.isInteger(side)||side<3||side>6)throw new RangeError('ピース数を選び直してください')
  const order=Array.from({length:side*side},(_,i)=>i)
  for(let i=order.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1))
    const saved=order[i]
    order[i]=order[j]
    order[j]=saved
  }
  if(order.every((id,i)=>id===i))order.reverse()
  return {side,order,placed:[]}
}

export function place(game:Puzzle,piece:number,slot:number):Puzzle{
  if(piece!==slot||!game.order.includes(piece)||game.placed.includes(piece))return game
  return {...game,placed:[...game.placed,piece]}
}

export function trayPage(game:Puzzle,index:number){
  const remaining=game.order.filter(id=>!game.placed.includes(id))
  const count=remaining.length,capacity=9,pages=Math.ceil(count/capacity)
  const page=Math.max(0,Math.min(index,pages-1))
  return {count,pages,page,visible:remaining.slice(page*capacity,(page+1)*capacity)}
}

type Bounds={left:number,top:number,width:number,height:number}
export function hit(side:number,rect:Bounds,x:number,y:number){
  const col=(x-rect.left)/rect.width,row=(y-rect.top)/rect.height
  return col>=0&&col<1&&row>=0&&row<1?Math.floor(row*side)*side+Math.floor(col*side):-1
}

// Share one signed depth per seam. Each neighbour traverses it in reverse.
function seam(key:number){
  const value=(key*key*19+key*23+7)%97
  return (value%2?1:-1)*(value%3?21:18)
}
export function edges(side:number,id:number){
  return [
    id<side?0:-seam((id-side)*2),
    id%side===side-1?0:seam(id*2+1),
    id>=side*(side-1)?0:seam(id*2),
    id%side===0?0:-seam((id-1)*2+1)
  ]
}

export function piecePath(side:number,id:number){
  let path='M0 0'
  const sides=[[0,0,1,0],[100,0,0,1],[100,100,-1,0],[0,100,0,-1]]
  edges(side,id).forEach((depth,i)=>{
    const [x,y,dx,dy]=sides[i]
    // Local tangent and outward normal keep the profile symmetric around t = 50.
    const at=(t:number,h=0)=>(x+dx*t+dy*h)+' '+(y+dy*t-dx*h)
    if(depth){
      const neck=depth/2
      path+='L'+at(36)+'C'+at(44)+' '+at(39,neck/2)+' '+at(39,neck)
      path+='C'+at(39,depth)+' '+at(46,depth)+' '+at(50,depth)
      path+='C'+at(54,depth)+' '+at(61,depth)+' '+at(61,neck)
      path+='C'+at(61,neck/2)+' '+at(56)+' '+at(64)
    }
    path+='L'+at(100)
  })
  return path+'Z'
}
