import {decide} from './engine.ts'
import type {Strength} from './level.ts'
import type {Position} from '../game.ts'

// The page gives up on a worker after 4.5 seconds. Slow devices stop the
// chess search earlier and use the deepest line they have finished.
const chessTime=2500

self.onmessage=(e:MessageEvent<Strength&{pos:Position;coach?:boolean}>)=>{
  const {pos,level,reversiId,chessId}=e.data
  const decision=decide(pos,level,{reversiId,chessId,...(chessId?{time:chessTime}:{})})
  self.postMessage(reversiId?{reversiId,decision}:chessId?{chessId,decision}:e.data.coach?decision:decision.move)
}
