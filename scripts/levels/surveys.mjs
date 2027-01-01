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
