import {initial,play} from '../../lib/game.ts'
import {goProfile} from '../../lib/cpu/goProfile.ts'
import {searchGo} from '../../lib/cpu/goSearch.ts'
import {boardRate,goStages,interval} from '../../lib/cpu/goStages.ts'
import {goSizes} from '../../lib/go.ts'
import {fingerprint} from '../levels/fingerprint.mjs'
import {hash} from '../levels/plan.mjs'
import {player} from './player.mjs'
import {deadStones,referee} from './referee.mjs'

// The old "Strong" reads the clock, but never this often.
const limits={hard:1e9}
const ids=numbers=>numbers.map(n=>'i1-'+n)

// Each band compares its levels against the same eight opponents, spread
// from its weakest to its strongest level. These games are played on 9x9.
const bands=[
  {first:1,last:4,panel:ids([0,400,800,1200,1600,2000,2500,3000])},
  {first:4,last:7,panel:ids([2500,3000,3500,4000,4500,5000,5500,6000])},
  {first:7,last:10,panel:ids([5000,5500,6000,6500,7000,7500,8000,8500])}
]
const board=(rows,turn)=>({...initial('go',rows.length),turn,ply:rows.join('').replaceAll('.','').length,
  cells:rows.join('').split('').map(c=>c==='X'?'b':c==='O'?'w':'')})
const line=(size,moves)=>moves.reduce((pos,to)=>play(pos,{to}),initial('go',size))
// An opening on every board size, a fight, and a nearly finished game.
const positions=[
  line(9,[40,24,56]),
  line(13,[42,126,120,36,49]),
  line(19,[72,288,300,60,61,79,41]),
  board(['.........','.........','..OXX....','.OXOO....','..XOOX...','..OXX....','.........','..O...X..','.........'],0),
  board(['.X.XO.O..','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','.X.XO.O.O','XXX..OOOO','.X....O..','XXXXXOOOO','.X.X.XO..'],1)
]
// Living and dead stones, and a shared life that random moves misjudge.
const endings=[
  board(['.X.XO.O..','XXXXOOOOO','.X.XO.OX.','XXXXOOOOO','.X.XO.O.O','XXXXOOOOO','XO.XO.O.O','XXXXOOOOO','.X.XO.O.O'],0),
  board(['.X.O.OX..','XXXOOOXXX','OOOXXXX.X','OOOOXXXXX','.O.OX.X.X','OOOOXXXXX','.O.OX.X.X','OOOOXXXXX','.O.OX.X.X'],0)
]

export const setup={
  ...player,game:'go',bands,limits,interval,stages:goStages,
  index:goProfile.index,strength:goProfile.strength,batches:new URL('./batches.mjs',import.meta.url),
  // Level 7 is a new CPU. The old "Strong" is no stronger than "Normal".
  fixed:{1:'easy',4:'normal'},retired:['hard'],rival:{level:7,id:'hard'},
  extra:{boards:goSizes,boardRate,referee},
  fingerprint:()=>hash([
    fingerprint({...player,positions,stages:goStages,search:searchGo,limits}),
    endings.map(pos=>deadStones(pos))
  ])
}
