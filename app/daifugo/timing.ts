import type {Position} from '../../lib/daifugo/model.ts'
import {latestClear} from '../../lib/daifugo/view.ts'

export function cpuDelay(p:Position,fast:boolean){
  return fast&&!latestClear(p)?120:720
}
