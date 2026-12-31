import {duel} from './match.mjs'
import {writeFileSync} from 'node:fs'
import {cpus} from 'node:os'

export function calibrate(path){
  const samples=[]
  for(const id of ['normal','hard']){
    for(const enemy of ['v1-5200','v1-9000','v1-10000','v1-17000','v1-20000']){
      const moves=[]
      const started=performance.now()
      const games=duel(id,enemy,'real-clock/51/'+enemy,0,null,move=>moves.push(move))
      const seconds=+(0.001*(performance.now()-started)).toFixed(2)
      samples.push({id,enemy,games,seconds,moves})
      console.log({id,enemy,games,seconds})
    }
  }
  // Normal stops at two plies. Keep enough checks for both completed iterations,
  // including passes, even on boards with more moves than our observed sample.
  const timed=samples.filter(s=>s.id==='hard').flatMap(s=>s.moves)
    .filter(m=>m.expired).map(m=>m.checks).sort((a,b)=>a-b)
  if(!timed.length)throw Error('No timed search was measured')
  const limits={normal:1024,hard:timed[Math.floor(timed.length/2)]}
  const env={node:process.version,arch:process.arch,platform:process.platform,cpu:cpus()[0].model}
  writeFileSync(path,JSON.stringify({env,limits,samples})+'\n')
  console.log({env,limits})
}
