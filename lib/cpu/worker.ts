import {decide} from './engine.ts'
import type {Strength} from './level.ts'
import {strategyId,strengthOf} from './opponent.ts'
import type {Position} from '../game.ts'

// The page gives up on a worker after 4.5 seconds. Slow devices stop the
// numbered chess and gomoku levels earlier and use the deepest line that
// they have finished.
const searchTime=2500

self.onmessage=(e:MessageEvent<Strength&{pos:Position;coach?:boolean}>)=>{
  const {pos,coach}=e.data,{level,...strategy}=strengthOf(e.data)
  const timed=strategy.chessId||strategy.gomokuId
  const decision=decide(pos,level,{...strategy,...(timed?{time:searchTime}:{})})
  // A named strategy is returned with its move, so that the page can tell
  // whether this worker knew it.
  self.postMessage(strategyId(strategy)?{...strategy,decision}:coach?decision:decision.move)
}
