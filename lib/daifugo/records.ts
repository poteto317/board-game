import {levels,type Level} from '../cpu/level.ts'
import {activeBook} from '../player/book.ts'
import type {Entry} from '../player/identity.ts'
import type {Finish} from '../results.ts'
import {validCount} from './round.ts'
import {presets,validRules,type Rules} from './rules.ts'

export const dfPrefix='banbiyori-daifugo-v1-'
export const settingsKey=dfPrefix+'settings'
export const resultPrefix=dfPrefix+'result-'
export type DaifugoResult=Finish&{
  mode:'cpu'|'online'; rules:Rules; count:number; level:Level; place:number|null; quit:boolean
}
function result(data:unknown):data is DaifugoResult{
  const d=data as DaifugoResult
  return !!d&&typeof d.id==='string'&&/^[0-9a-f]{32}$/.test(d.id)&&Number.isSafeInteger(d.at)&&d.at>0&&d.at<=8640000000000000&&
    (d.mode==='cpu'||d.mode==='online')&&validCount(d.count)&&levels.includes(d.level)&&validRules(d.rules)&&
    typeof d.quit==='boolean'&&(d.place===null?d.quit:Number.isInteger(d.place)&&d.place>=(d.quit?2:1)&&d.place<=d.count)&&
    Object.keys(d).every(k=>['id','at','mode','rules','count','level','place','quit'].includes(k))
}
export function validDaifugoEntry(e:Entry){
  if(typeof e.value!=='string'||e.value.length>4096)return false
  try{
    const value=JSON.parse(e.value)
    if(e.key===settingsKey)return validRules(value)
    return e.revision===0&&result(value)&&e.key===resultPrefix+value.id
  }catch{return false}
}
export function readRules(){
  try{
    const rules=JSON.parse(activeBook()?.read(settingsKey)??'null')
    if(validRules(rules))return rules
  }catch{}
  return presets.party
}
export function saveRules(rules:Rules){
  const book=activeBook()
  return validRules(rules)&&(!book||book.write(settingsKey,JSON.stringify(rules)))
}
export function recordResult(row:DaifugoResult){
  const book=activeBook()
  if(!book)return true
  if(!result(row))return false
  const key=resultPrefix+row.id
  return !!book.read(key)||book.write(key,JSON.stringify(row))
}
export function readResults():DaifugoResult[]{
  const book=activeBook()
  if(!book)return []
  return book.values(resultPrefix).flatMap(raw=>{
    try{
      const value=JSON.parse(raw??'null')
      if(result(value)&&book.read(resultPrefix+value.id)===raw)return [value]
    }catch{}
    return []
  }).sort((a,b)=>b.at-a.at)
}
