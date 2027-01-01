import {goStages,interval} from './goStages.ts'
import {stagedProfile} from './stagedProfile.ts'

export const goProfile=stagedProfile({field:'goId',prefix:'i1-',stages:goStages,interval})
