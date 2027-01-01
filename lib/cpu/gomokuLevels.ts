import {gomokuProfile} from './gomokuProfile.ts'
import {gomokuOrder} from './gomokuOrder.ts'
import {stagedLevels} from './stagedLevels.ts'
import catalog from './gomokuCatalog.json' with {type:'json'}

export const {
  at:gomokuAt,rank:gomokuRank,name:gomokuName,history:gomokuHistory,isProfile:isGomokuProfile,policy:gomokuPolicy
}=stagedLevels(gomokuProfile,gomokuOrder,catalog)
