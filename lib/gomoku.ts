const axes=[[1,0,'横'],[0,1,'縦'],[1,1,'右下がりの斜め'],[1,-1,'右上がりの斜め']] as const

// Use the line highlighted by the rules when a single move wins on two axes.
export function fiveDirection(line:number[]){
  const step=Math.abs(line[1]-line[0])
  return axes.find(([dx,dy])=>Math.abs(dx+15*dy)===step)![2]
}

// Count the uninterrupted run through one stone, retaining any open ends.
export function fiveLines(cells:string[],to:number,team:string){
  return axes.map(([dx,dy,label])=>{
    let count=1
    const ends:number[]=[]
    for(const direction of [-1,1]){
      for(let j=1;j<15;j++){
        const x=to%15+j*dx*direction,y=Math.floor(to/15)+j*dy*direction
        if(x<0||x>=15||y<0||y>=15)break
        const i=y*15+x
        if(cells[i]===team){count++;continue}
        if(!cells[i])ends.push(i)
        break
      }
    }
    return {label,count,ends}
  }).sort((a,b)=>b.count-a.count||b.ends.length-a.ends.length)
}
