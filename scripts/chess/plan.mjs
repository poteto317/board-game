import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Chess} from 'chess.js'
import {initial} from '../../lib/game.ts'
import {profileIndex,profileStrength} from '../../lib/cpu/chessProfile.ts'
import {searchChess} from '../../lib/cpu/chessSearch.ts'
import {chessStages,interval} from '../../lib/cpu/chessStages.ts'
import {decideMove,trialRandom} from './match.mjs'

export const limits=JSON.parse(readFileSync(new URL('./clock.json',import.meta.url),'utf8')).limits
const ids=numbers=>numbers.map(n=>'c1-'+n)

// Each band compares its levels against the same eight opponents, spread
// from its weakest to its strongest level.
export const bands=[
  {first:1,last:4,panel:ids([0,400,800,1200,1600,2000,2400,2800])},
  {first:4,last:7,panel:ids([2200,2500,2800,3100,3400,3700,4000,4300])},
  {first:7,last:10,panel:ids([4100,4700,5300,5900,6500,7100,7700,8300])}
]
export const fixed={1:'easy',4:'normal',7:'hard'}
export const categories=['easy','easy','easy','normal','normal','normal','hard','hard','hard','hard']

const hash=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const positions=[
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQK2R w KQkq - 2 7',
  'r2q1rk1/pb1nbppp/1p2pn2/2p5/2BP4/P1N1PN2/1PQ2PPP/R1B2RK1 b - - 1 11',
  '2r2rk1/1p1n1pp1/p2qp2p/3p4/3P4/2PB1R2/PP3PPP/R3Q1K1 b - - 5 20',
  '8/5pk1/6p1/2p1P2p/2P4P/1r3KP1/4R3/8 w - - 3 41'
]
function position(fen){
  const rules=new Chess(fen)
  return {...initial('chess'),fen,turn:rules.turn()==='w'?0:1,ply:2*Number(fen.split(' ')[5]),repeats:{},
    cells:rules.board().flat().map(p=>p?p.color+p.type:'')}
}

// Describe what each strategy actually does. Tidying the code keeps the
// fingerprint, while any change to a choice, value or node count alters it.
export function fingerprint(){
  const rows=[]
  for(const [i,fen] of positions.entries()){
    const pos=position(fen)
    chessStages.forEach((stage,s)=>{
      const d=searchChess(pos,stage,{random:trialRandom('fingerprint',i,0)(s,0)})
      rows.push([d.move,d.method,d.reply,d.depth,d.nodes,d.value])
    })
    for(const id of ['easy','normal','hard']){
      const d=decideMove(pos,id,trialRandom('fingerprint',i,1)(0,0),limits)
      rows.push([d.move,d.method,d.reply])
    }
  }
  return hash(rows)
}

export function checkPanels(){
  for(const {panel} of bands){
    assert.equal(panel.length,8)
    assert.equal(new Set(panel).size,8,'An opponent appears twice')
    panel.forEach(profileIndex)
  }
}

export function checkLevels(levels){
  assert.equal(levels.length,10)
  assert.equal(new Set(levels).size,10,'A strategy appears twice')
  for(const [n,id] of Object.entries(fixed))assert.equal(levels[n-1],id,'Level '+n+' must stay '+id)
  levels.forEach((id,i)=>assert.equal(profileStrength(id).level,categories[i],'Category of level '+(i+1)))
  checkPanels()
}

export function makePlan(levels){
  checkLevels(levels)
  return {levels,bands,limits,interval,stages:chessStages,behaviour:fingerprint()}
}
export const planHash=plan=>hash(plan)

// Pilot games only depend on the CPUs and opponents, not on any ranking.
export function pilotSetting(){
  checkPanels()
  return hash({behaviour:fingerprint(),stages:chessStages,bands,limits})
}
