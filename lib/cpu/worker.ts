import {decide} from './engine.ts'
import type {Strength} from './level.ts'
import type {Position} from '../game.ts'

self.onmessage=(e:MessageEvent<Strength&{pos:Position;coach?:boolean}>)=>{
  const {pos,level,reversiId}=e.data
  const decision=decide(pos,level,{reversiId})
  self.postMessage(reversiId?{reversiId,decision}:e.data.coach?decision:decision.move)
}
