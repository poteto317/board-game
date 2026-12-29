import {height,radius,width,type Course,type Point} from './catalog.ts'
import {clearPath,distance,open} from './motion.ts'

export function gap(p:Point,a:Point,b:Point){
  const x=b.x-a.x,y=b.y-a.y
  const t=Math.max(0,Math.min(1,((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y||1)))
  return Math.hypot(p.x-a.x-x*t,p.y-a.y-y*t)
}

function cost(c:Course,a:Point,b:Point,avoid:boolean){
  if(!clearPath(a,b,c))return Infinity
  let length=distance(a,b)
  if(!avoid)return length
  for(const t of c.traps){
    if(distance(t,a)<=t.r)continue
    const d=gap(t,a,b)
    if(d<t.r+9)length+=d<t.r?265:62
  }
  return length
}

function build(c:Course,avoid:boolean){
  const nodes:Point[]=[]
  function add(x:number,y:number){
    const p={x,y}
    if(!open(p,c,radius+3)||c.traps.some(t=>distance(t,p)<t.r+7))return
    if(!nodes.some(q=>distance(p,q)<17))nodes.push(p)
  }
  const margin=radius+17
  for(const w of c.walls){
    for(const x of [w.x-margin,w.x+w.w+margin])for(const y of [w.y-margin,w.y+w.h+margin])add(x,y)
  }
  for(const t of c.traps){
    for(const sign of [-1,1]){
      add(t.x+sign*(t.r+20),t.y)
      add(t.x,t.y+sign*(t.r+20))
    }
  }
  for(const x of [88,width/2,width-88])for(const y of [88,height/2,height-88])add(x,y)
  const paths=nodes.map(a=>nodes.map(b=>cost(c,a,b,avoid)))
  for(let k=0;k<nodes.length;k++)for(let i=0;i<nodes.length;i++){
    const to=paths[i][k]
    if(!Number.isFinite(to))continue
    for(let j=0;j<nodes.length;j++)paths[i][j]=Math.min(paths[i][j],to+paths[k][j])
  }
  return {nodes,paths}
}

const safe=new WeakMap<Course,ReturnType<typeof build>>()
const direct=new WeakMap<Course,ReturnType<typeof build>>()
export function routes(c:Course,from:Point,avoid=true){
  const maps=avoid?safe:direct
  if(!maps.has(c))maps.set(c,build(c,avoid))
  const {nodes,paths}=maps.get(c)!
  const visible=nodes.map((p,i)=>({p,i,cost:cost(c,from,p,avoid)})).filter(n=>Number.isFinite(n.cost))
  // Update only the first and last legs as the players move. The routes
  // between permanent corners are the same for the entire match.
  function to(goal:Point){
    let length=cost(c,from,goal,avoid),waypoint=goal
    if(length<=distance(from,goal)+1)return {length,waypoint}
    for(let j=0;j<nodes.length;j++){
      const end=cost(c,nodes[j],goal,avoid)
      if(end>=length)continue
      for(const n of visible){
        const path=n.cost+paths[n.i][j]+end
        if(path+0.1<length&&n.cost>10){
          waypoint=n.p
          length=path
        }
      }
    }
    return {length,waypoint}
  }
  return {to,visible}
}
