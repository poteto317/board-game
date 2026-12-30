import {hz} from '../../lib/tag/catalog.ts'
import type {Match,PlayerState} from '../../lib/tag/match.ts'

type Status=Pick<Match,'tick'|'it'|'lock'>&Pick<PlayerState,'stuck'|'freeze'>

export function tagMessage({tick,it,lock,stuck,freeze}:Status,seat:number,trap:string){
  if(stuck||freeze){
    const seconds=Math.ceil(Math.max(stuck,freeze)*10/hz)/10
    return (freeze>stuck?'足止め':trap)+' あと'+seconds.toFixed(1)+'秒'
  }
  if(it!==seat)return '鬼から逃げよう'
  if(tick<0)return 'あなたが最初の鬼'
  return lock?'移動OK・タッチ待ち':'相手にタッチ！'
}
