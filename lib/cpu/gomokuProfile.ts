import {gomokuStages,interval} from './gomokuStages.ts'
import {stagedProfile} from './stagedProfile.ts'

export const gomokuProfile=stagedProfile({field:'gomokuId',prefix:'g1-',stages:gomokuStages,interval})
