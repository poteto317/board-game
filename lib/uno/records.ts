import {resultBook} from '../resultBook.ts'
import type {Mode} from '../results.ts'
import {unoPrefix,isUnoResult,parseUno,type UnoResult} from './result.ts'
export {resultFor,unoSummary,type UnoResult} from './result.ts'

const scores=resultBook<UnoResult>(unoPrefix,isUnoResult,parseUno)
export const unoSaveStatus=scores.status
export const saveUno=scores.save

export function readUno(mode?:Mode){
  return scores.read().filter(r=>!mode||r.mode===mode).sort((a,b)=>b.at-a.at)
}
