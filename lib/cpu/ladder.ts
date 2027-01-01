import type {Level,Strength} from './level.ts'
import {chessAt,chessHistory,chessName,chessRank} from './chessLevels.ts'
import {chessOrder} from './chessOrder.ts'
import {gomokuAt,gomokuHistory,gomokuName,gomokuRank} from './gomokuLevels.ts'
import {gomokuOrder} from './gomokuOrder.ts'
import {goAt,goHistory,goName,goRank} from './goLevels.ts'
import {goOrder} from './goOrder.ts'
import {historyProfiles,reversiAt,reversiName,reversiRank} from './reversiLevels.ts'
import {reversiOrder} from './reversiOrder.ts'

// Games with numbered levels share one picker, record list and naming rule.
export type Ladder={
  size:number
  // The level that each of the familiar names stands for.
  marks:Record<Level,number>
  at:(n:number)=>Strength
  rank:(cpu:Partial<Strength>)=>number|null
  name:(cpu:Partial<Strength>)=>string
  history:(played:ReadonlySet<string|undefined>)=>Strength[]
}
const tenLevels={easy:1,normal:4,hard:7}
const ladders:Partial<Record<string,Ladder>>={
  reversi:{size:reversiOrder.length,marks:{easy:1,normal:35,hard:70},at:n=>reversiAt(n),rank:cpu=>reversiRank(cpu),name:reversiName,history:historyProfiles},
  chess:{size:chessOrder.length,marks:tenLevels,at:n=>chessAt(n),rank:cpu=>chessRank(cpu),name:cpu=>chessName(cpu),history:chessHistory},
  gomoku:{size:gomokuOrder.length,marks:tenLevels,at:n=>gomokuAt(n),rank:cpu=>gomokuRank(cpu),name:cpu=>gomokuName(cpu),history:gomokuHistory},
  go:{size:goOrder.length,marks:tenLevels,at:n=>goAt(n),rank:cpu=>goRank(cpu),name:cpu=>goName(cpu),history:goHistory}
}
export const ladderOf=(kind:string)=>Object.hasOwn(ladders,kind)?ladders[kind]:undefined
