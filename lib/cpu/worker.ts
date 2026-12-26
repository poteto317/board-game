import {choose} from './engine.ts'
import type {Level} from './level.ts'
import type {Position} from '../game.ts'

self.onmessage=(e:MessageEvent<{pos:Position;level:Level}>)=>{
  const {pos,level}=e.data
  self.postMessage(choose(pos,level))
}
