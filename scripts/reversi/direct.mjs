import assert from 'node:assert/strict'

// This cross-table is descriptive. The two games in one cell must never be
// counted again in the paired confirmation experiment.
export function directTasks(players,plan){
  const tasks=[]
  for(let j=players.length-1;j>0;j--)for(let i=0;i<j;i++){
    tasks.push({kind:'direct',plan,pair:[players[i],players[j]],i,j})
  }
  return tasks
}

export function directResults(players,tasks,games){
  const matrix=players.map(()=>players.map(()=>null))
  assert.equal(games.length,players.length*(players.length-1)/2)
  tasks.forEach(({i,j},k)=>{
    assert.ok(i<j&&matrix[i][j]===null)
    const scores=games[k]
    assert.ok(scores.length===2&&scores.every(s=>[0,1,2].includes(s)))
    matrix[i][j]=scores
    matrix[j][i]=scores.toReversed().map(score=>2-score)
  })
  return matrix
}
