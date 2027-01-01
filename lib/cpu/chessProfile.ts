import {chessStages,interval} from './chessStages.ts'
import {stagedProfile} from './stagedProfile.ts'

export const chessProfile=stagedProfile({field:'chessId',prefix:'c1-',stages:chessStages,interval})
export const {index:profileIndex,strength:profileStrength,stageOf}=chessProfile
