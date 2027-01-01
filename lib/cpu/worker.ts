import {decide} from './engine.ts'
import type {Strength} from './level.ts'
import {strategyId,strengthOf} from './opponent.ts'
import {workerTime} from './search.ts'
import type {Position} from '../game.ts'

self.onmessage=(e:MessageEvent<Strength&{pos:Position;coach?:boolean}>)=>{
  const {pos,coach}=e.data,{level,...strategy}=strengthOf(e.data)
  const timed=strategy.chessId||strategy.gomokuId||strategy.goId
  const decision=decide(pos,level,{...strategy,...(timed?{time:workerTime}:{})})
  // A named strategy is returned with its move, so that the page can tell
  // whether this worker knew it.
  self.postMessage(strategyId(strategy)?{...strategy,decision}:coach?decision:decision.move)
}
