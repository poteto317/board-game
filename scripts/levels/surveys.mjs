import {parallel} from '../reversi/parallel.mjs'

// Games that help to choose or describe the levels. They never count as
// evidence for a ranking, and their random keys differ from those games.

// Points of each candidate against every common opponent of one band.
export async function runPilot({label,limits,batches,bands},{ids,band,trials,jobs}){
  const {panel}=bands[band-1],tasks=[]
  for(const id of ids)panel.forEach((op,i)=>{
    for(let from=0;from<trials;from+=2)tasks.push({type:'direct',pair:[id,op],key:label+'/pilot/'+band+'/'+i,limits,from,count:Math.min(2,trials-from)})
  })
  const sums=new Map(ids.map(id=>[id,panel.map(()=>0)]))
  await parallel(tasks,jobs,(rows,i)=>{
    const {pair}=tasks[i]
    sums.get(pair[0])[panel.indexOf(pair[1])]+=rows.flat().reduce((a,b)=>a+b,0)
  },batches)
  return [...sums].map(([id,points])=>({band,id,trials,points}))
}

// Neighbouring levels directly, to choose the settings for a board size.
export async function runNeighbours({label,limits,batches},{levels,board,trials,jobs}){
  const pairs=levels.slice(1).map((id,i)=>({pair:[id,levels[i]],points:0,seconds:0}))
  const tasks=pairs.flatMap(({pair},i)=>Array.from({length:trials},(_,from)=>
    ({type:'direct',pair,key:[label,'neighbours',board,...pair].join('/'),limits,from,count:1,board,timed:true,i})))
  await parallel(tasks,jobs,({rows,seconds},n)=>{
    const row=pairs[tasks[n].i]
    row.points+=rows.flat().reduce((a,b)=>a+b,0)
    row.seconds+=seconds
  },batches)
  return pairs.map(({pair:[higher,lower],points,seconds})=>({board,pair:[lower,higher],trials,points,seconds:Math.round(seconds/trials*50)/100}))
}

// One level against a CPU outside the ranking, on every board size.
export async function runRival({label,limits,batches,rival,extra},{levels,round,trials,jobs}){
  const games=extra.boards.map(board=>({board,win:0,draw:0,loss:0}))
  const tasks=games.flatMap(({board})=>Array.from({length:trials},(_,from)=>
    ({type:'direct',pair:[levels[rival.level-1],rival.id],key:[label,'rival',round,board].join('/'),limits,from,count:1,board})))
  await parallel(tasks,jobs,(answer,n)=>{
    const row=games.find(g=>g.board===tasks[n].board)
    for(const score of answer.flat())row[['loss','draw','win'][score]]++
  },batches)
  return games
}

// Every pair of levels, counted for the higher one.
export async function runTable({label,limits,batches},{levels,round,trials,jobs}){
  const tasks=[],games=[]
  for(let b=1;b<levels.length;b++)for(let a=0;a<b;a++){
    const row={higher:b+1,lower:a+1,win:0,draw:0,loss:0}
    games.push(row)
    for(let n=0;n<trials;n++)
      tasks.push({type:'direct',pair:[levels[b],levels[a]],key:label+'/table/'+round+'/'+(a+1)+'/'+(b+1),limits,from:n,count:1,row})
  }
  await parallel(tasks.map(({row:_,...task})=>task),jobs,(answer,i)=>{
    for(const score of answer.flat())tasks[i].row[['loss','draw','win'][score]]++
  },batches)
  return games
}
