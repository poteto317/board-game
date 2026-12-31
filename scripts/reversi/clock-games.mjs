import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {cpus} from 'node:os'
import {initial,play} from '../../lib/game.ts'
import {decide} from '../../lib/cpu/engine.ts'
import {reversiAt} from '../../lib/cpu/reversiLevels.ts'
import {reversiOrder} from '../../lib/cpu/reversiOrder.ts'
import {trialRandom} from './match.mjs'
import {formatResults} from './publication.mjs'

const {plan}=JSON.parse(readFileSync(new URL('./results/evidence.json',import.meta.url)))
assert.deepEqual(plan.order,reversiOrder,'The measured ranking must match its release')

// Exercise the regular client engine with its actual wall clock. These
// results never participate in choosing a strategy or in the significance test.
function playTimed(level,n,seat){
  const id=reversiOrder[level-1]
  const key=plan.seed+'/live/'+id+'/hard'
  let pos=initial('reversi')
  const tape=trialRandom(key,n,seat)
  const moves=[],elapsed=[[],[]]
  while(!pos.outcome){
    const role=pos.turn===seat?0:1
    const cpu=reversiAt(role?70:level)
    const time=performance.now()
    const action=decide(pos,cpu.level,{...cpu,random:tape.at(pos.ply,role)})
    elapsed[role].push(Math.round((performance.now()-time)*10)/10)
    moves.push(action.move.to)
    pos=play(pos,action.move)
  }
  const score=pos.outcome.winner===null?.5:Number(pos.outcome.winner===seat)
  return {level,id,seat,n,key,moves,elapsed,score}
}

assert.equal(reversiOrder[69],'hard')
const env={node:process.version,arch:process.arch,cpu:cpus()[0].model,platform:process.platform}
const games=[],start=Date.now()
for(let n=0;n<8;n++){
  for(const level of [71,85,100]){
    for(const seat of [0,1])games.push(playTimed(level,n,seat))
  }
  console.log(games.length,'games')
}
const finish=Date.now()
for(const level of [71,85,100]){
  const group=games.filter(g=>g.level===level)
  console.log('Lv.',level,'W/D/L',[1,.5,0].map(s=>group.filter(g=>g.score===s).length))
}
if(process.argv[2])writeFileSync(process.argv[2],formatResults({round:plan.round,env,start,finish,games}))
