import {writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {duel} from './match.mjs'

// Measure the original CPUs with their real clock, one game at a time on an
// otherwise idle machine. Matches then replay the median number of checks.
// Write elsewhere first: new limits change the plan and need a new round.
const file=process.argv[2]
if(!file)throw Error('Give the output file, for example work/chess/clock.json')
const rows=[]
for(let i=0;i<4;i++)duel('hard','normal','chess-55/clock',i,undefined,r=>rows.push(r))
const median=list=>list.sort((a,b)=>a-b)[Math.floor(list.length/2)]
const stopped=rows.filter(r=>r.id==='hard'&&r.expired).map(r=>r.checks)
const finished=rows.filter(r=>r.id==='normal'&&!r.expired).map(r=>r.checks)
const speed=median(stopped)
const depths=id=>Object.fromEntries(Object.entries(Object.groupBy(rows.filter(r=>r.id===id),r=>r.depth)).map(([d,l])=>[d,l.length]))
const data={
  env:{node:process.version,arch:process.arch,platform:process.platform,cpu:cpus()[0].model},
  // "Normal" gets the same speed for its shorter time (255 of 840 ms).
  limits:{normal:Math.round(speed*255/840),hard:speed},
  hard:{moves:rows.filter(r=>r.id==='hard').length,stopped:stopped.length,depths:depths('hard')},
  normal:{moves:rows.filter(r=>r.id==='normal').length,finished:finished.length,depths:depths('normal')}
}
writeFileSync(file,JSON.stringify(data,null,2)+'\n')
console.log(data)
