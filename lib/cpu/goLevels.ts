import {goProfile} from './goProfile.ts'
import {goOrder} from './goOrder.ts'
import {stagedLevels} from './stagedLevels.ts'
import catalog from './goCatalog.json' with {type:'json'}

export const {
  at:goAt,rank:goRank,name:goName,history:goHistory,isProfile:isGoProfile,policy:goPolicy
}=stagedLevels(goProfile,goOrder,catalog)
