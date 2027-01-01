import {chessProfile} from './chessProfile.ts'
import {chessOrder} from './chessOrder.ts'
import {stagedLevels} from './stagedLevels.ts'
import catalog from './chessCatalog.json' with {type:'json'}

export const {
  at:chessAt,rank:chessRank,name:chessName,history:chessHistory,isProfile:isChessProfile,policy:chessPolicy
}=stagedLevels(chessProfile,chessOrder,catalog)
