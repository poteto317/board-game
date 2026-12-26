import {games} from '../lib/game.ts'
import {localTurn,surrender,start} from '../lib/local.ts'
import {localResult} from '../lib/results.ts'
import {analyze} from '../lib/review/analyze.ts'
import {collect} from '../lib/drill/questions.ts'

const lines={
  reversi:[19,18,17,9,1],
  chess:[[53,45],[12,28],[54,38],[1,18]],
  gomoku:[0,30,1,45,2,60,3,16,4],
  go:[1,0,33,30,9,71],
  shogi:[[56,47],[24,33],[64,16,'+'],[4,13],[16,6],[3,11],[6,5],[13,12],[5,6]]
}
export function history(kind,line=lines[kind],n,side=kind==='chess'||kind==='go'||kind==='gomoku'?1:0){
  const played=line.reduce((t,a)=>localTurn(t,typeof a==='number'?{to:a}:Array.isArray(a)?{from:a[0],to:a[1],promotion:a[2]}:a),start(kind,n))
  const end=played.pos.outcome?played:surrender(played)
  return localResult({...end,cpu:{human:side,level:'normal'}},Date.now()-games.indexOf(kind)*91000000)
}
export const records=games.map(k=>history(k))
export const own=r=>collect(r,[...analyze(r)])
