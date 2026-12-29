import type {Entry} from '../player/identity.ts'
import type {Side} from './physics.ts'
import {hockeyPrefix,parse,sameResult,valid,type HockeyResult} from './result.ts'
import {timeline} from './timeline.ts'

export const filmPrefix='banbiyori-hk-film-v1-'
export const remoteFilm='@'
type Archive={v:1;result:HockeyResult;side:Side;data:string}

function decode(raw:string|null,expected?:HockeyResult){
  if(typeof raw!=='string'||raw.length>200000||!raw||raw===remoteFilm)return null
  try{
    const item:Archive=JSON.parse(raw)
    if(item?.v!==1||!valid(item.result)||Object.keys(item).length!==4||
      (item.result.level!=='online'&&item.side!==0)||expected&&!sameResult(expected,item.result))return null
    const {result,side,data}=item
    if(side!==0&&side!==1||typeof data!=='string'||JSON.stringify(item)!==raw)return null
    const film=timeline(data,side)
    if(!film)return null
    const [blue,red]=film.frames[film.frames.length-1].score
    if(blue!==result.blue||red!==result.red)return null
    return {result,film}
  }catch{return null}
}

export function parseFilm(raw:string|null,result?:HockeyResult){
  return decode(raw,result)?.film??null
}

export function validFilmEntry(e:Entry){
  const archive=e.revision===0&&decode(e.value)
  return !!archive&&e.key===filmPrefix+archive.result.id
}

// The caller has already validated the entire entry, including the final score.
export function filmRequirement(e:Entry){
  const {result}=JSON.parse(e.value!) as Archive
  return {key:hockeyPrefix+result.id,matches:(raw:string)=>sameResult(parse(raw),result)}
}
