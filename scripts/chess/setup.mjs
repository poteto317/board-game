import {readFileSync} from 'node:fs'
import {Chess} from 'chess.js'
import {initial} from '../../lib/game.ts'
import {profileIndex,profileStrength} from '../../lib/cpu/chessProfile.ts'
import {searchChess} from '../../lib/cpu/chessSearch.ts'
import {chessStages,interval} from '../../lib/cpu/chessStages.ts'
import {fingerprint} from '../levels/fingerprint.mjs'
import {player} from './player.mjs'

const {limits}=JSON.parse(readFileSync(new URL('./clock.json',import.meta.url),'utf8'))
const ids=numbers=>numbers.map(n=>'c1-'+n)

// Each band compares its levels against the same eight opponents, spread
// from its weakest to its strongest level.
const bands=[
  {first:1,last:4,panel:ids([0,400,800,1200,1600,2000,2400,2800])},
  {first:4,last:7,panel:ids([2200,2500,2800,3100,3400,3700,4000,4300])},
  {first:7,last:10,panel:ids([4100,4700,5300,5900,6500,7100,7700,8300])}
]
const positions=[
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  'r1bqk2r/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQK2R w KQkq - 2 7',
  'r2q1rk1/pb1nbppp/1p2pn2/2p5/2BP4/P1N1PN2/1PQ2PPP/R1B2RK1 b - - 1 11',
  '2r2rk1/1p1n1pp1/p2qp2p/3p4/3P4/2PB1R2/PP3PPP/R3Q1K1 b - - 5 20',
  '8/5pk1/6p1/2p1P2p/2P4P/1r3KP1/4R3/8 w - - 3 41'
].map(position)
function position(fen){
  const rules=new Chess(fen)
  return {...initial('chess'),fen,turn:rules.turn()==='w'?0:1,ply:2*Number(fen.split(' ')[5]),repeats:{},
    cells:rules.board().flat().map(p=>p?p.color+p.type:'')}
}

export const setup={
  ...player,game:'chess',bands,limits,interval,stages:chessStages,
  index:profileIndex,strength:profileStrength,batches:new URL('./batches.mjs',import.meta.url),
  fingerprint:()=>fingerprint({...player,positions,stages:chessStages,search:searchChess,limits})
}
