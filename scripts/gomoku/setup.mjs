import {readFileSync} from 'node:fs'
import {initial,play} from '../../lib/game.ts'
import {gomokuProfile} from '../../lib/cpu/gomokuProfile.ts'
import {searchGomoku} from '../../lib/cpu/gomokuSearch.ts'
import {gomokuStages,interval} from '../../lib/cpu/gomokuStages.ts'
import {fingerprint} from '../levels/fingerprint.mjs'
import {player} from './player.mjs'

const {limits}=JSON.parse(readFileSync(new URL('./clock.json',import.meta.url),'utf8'))
const ids=numbers=>numbers.map(n=>'g1-'+n)

// Each band compares its levels against the same eight opponents, spread
// from its weakest to its strongest level.
const bands=[
  {first:1,last:4,panel:ids([400,800,1200,1600,2000,2400,2800,3200])},
  {first:4,last:7,panel:ids([2800,3200,3600,4000,4400,4800,5200,5600])},
  {first:7,last:10,panel:ids([5300,5800,6300,6800,7300,7800,8300,8800])}
]
// The moves of trial games, from the opening to a crowded middle game.
const positions=[
  [112,160,97,82],
  [112,126,81,110,94,127,113,128,129,97,109,124],
  [112,126,81,110,94,127,113,128,129,97,109,124,125,141,156,114,66,80,138,95,51,96,36,21],
  [112,160,111,145,126,98,127,130,115],
  [112,84,97,82,83,68,69,111,55,41,96,95,100,80,99,98,115]
].map(moves=>moves.reduce((pos,to)=>play(pos,{to}),initial('gomoku')))

export const setup={
  ...player,game:'gomoku',bands,limits,interval,stages:gomokuStages,
  index:gomokuProfile.index,strength:gomokuProfile.strength,batches:new URL('./batches.mjs',import.meta.url),
  fingerprint:()=>fingerprint({...player,positions,stages:gomokuStages,search:searchGomoku,limits})
}
