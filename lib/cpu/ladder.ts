import type {Strength} from './level.ts'
import {chessAt,chessHistory,chessName,chessRank} from './chessLevels.ts'
import {chessOrder} from './chessOrder.ts'
import {gomokuAt,gomokuHistory,gomokuName,gomokuRank} from './gomokuLevels.ts'
import {gomokuOrder} from './gomokuOrder.ts'
import {historyProfiles,reversiAt,reversiName,reversiRank} from './reversiLevels.ts'
import {reversiOrder} from './reversiOrder.ts'

// Games with numbered levels share one picker, record list and naming rule.
export type Ladder={
  size:number
  at:(n:number)=>Strength
  rank:(cpu:Partial<Strength>)=>number|null
  name:(cpu:Partial<Strength>)=>string
  history:(played:ReadonlySet<string|undefined>)=>Strength[]
}
const ladders:Partial<Record<string,Ladder>>={
  reversi:{size:reversiOrder.length,at:n=>reversiAt(n),rank:cpu=>reversiRank(cpu),name:reversiName,history:historyProfiles},
  chess:{size:chessOrder.length,at:n=>chessAt(n),rank:cpu=>chessRank(cpu),name:cpu=>chessName(cpu),history:chessHistory},
  gomoku:{size:gomokuOrder.length,at:n=>gomokuAt(n),rank:cpu=>gomokuRank(cpu),name:cpu=>gomokuName(cpu),history:gomokuHistory}
}
export const ladderOf=(kind:string)=>Object.hasOwn(ladders,kind)?ladders[kind]:undefined
