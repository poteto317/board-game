import {decide} from './engine.ts'
import type {Level} from './level.ts'
import type {Position} from '../game.ts'

self.onmessage=(e:MessageEvent<{pos:Position;level:Level;coach?:boolean}>)=>{
  const {pos,level}=e.data
  const decision=decide(pos,level)
  self.postMessage(e.data.coach?decision:decision.move)
}
