import {isUnoRecordKey,isUnoSeatAllowed,validUnoRecordEntry} from '../uno/serverBridge.ts'
import {bowlingPrefix,validBowlingEntry} from '../bowling/result.ts'
import {billiardsPrefix,validBilliardsEntry} from '../billiards/result.ts'
import {memoryPrefix,validMemoryEntry} from '../memory/result.ts'
import {speedPrefix,validSpeedEntry} from '../speed/result.ts'
import {tagPrefix,validTagEntry} from '../tag/result.ts'
import {hockeyPrefix,validHockeyEntry} from '../hockey/result.ts'
import {filmPrefix,filmRequirement,validFilmEntry} from '../hockey/archive.ts'
import {practicePrefix,validPracticeEntry} from '../poker/practice.ts'
import {replayRequirement,validPokerEntry,validReplayEntry,replayPrefix,resultPrefix as pokerPrefix} from '../poker/records.ts'
import {validDaifugoEntry,dfPrefix} from '../daifugo/records.ts'
import {mahjongEntry,prefix as mahjongPrefix} from '../mahjong/validation.ts'
import {validId} from '../friends/types.ts'
import {games,type Kind} from '../game.ts'
import {validResult} from '../results.ts'
import {isOpponent} from '../cpu/opponent.ts'
import {tutorialPrefix,validProgress} from '../tutorial/progress.ts'
import {parseTrack} from '../training/track.ts'
import {parseJournal} from '../training/daily.ts'
import {suspendedKey,validSave} from './suspended.ts'
import type {Entry} from './identity.ts'

export function prerequisite(e:Entry){
  return e.key.startsWith(filmPrefix)?filmRequirement(e):replayRequirement(e)
}
export const resultPrefix='banbiyori-result-v1-'
const question=/^banbiyori-drill-(stats-)?v1-[a-f0-9]{32}-[01]-\d{1,9}$/
const kinds='(?:reversi|chess|gomoku|go|shogi)'
const gameSetting=new RegExp('^banbiyori-settings-v1-'+kinds+'$')
const tutorial=new RegExp('^'+tutorialPrefix+kinds+'$')
const daily=new RegExp('^banbiyori-drill-daily-v1-'+kinds+'$')
const chosenSeat=/^banbiyori-drill-seat-v1-[a-f0-9]{32}$/
const result=/^banbiyori-result-v1-[a-f0-9]{32}$/

export function validEntry(item:Entry){
  if(!item||typeof item.key!=='string'||item.key.length>96||
    !Number.isSafeInteger(item.revision)||item.revision<0||item.revision>=Number.MAX_SAFE_INTEGER)return false
  const {key,value}=item
  if(isUnoRecordKey(key))return validUnoRecordEntry(item)
  if(key.startsWith(bowlingPrefix))return validBowlingEntry(item)
  if(key.startsWith(billiardsPrefix))return validBilliardsEntry(item)
  if(key.startsWith(memoryPrefix))return validMemoryEntry(item)
  if(key.startsWith(speedPrefix))return validSpeedEntry(item)
  if(key.startsWith(tagPrefix))return validTagEntry(item)
  if(key.startsWith(filmPrefix))return validFilmEntry(item)
  if(key.startsWith(hockeyPrefix))return validHockeyEntry(item)
  if(key.startsWith(practicePrefix))return validPracticeEntry(item)
  if(key.startsWith(replayPrefix))return validReplayEntry(item)
  if(key.startsWith(pokerPrefix))return validPokerEntry(item)
  if(key.startsWith(dfPrefix))return validDaifugoEntry(item)
  if(key.startsWith(mahjongPrefix))return mahjongEntry(item)
  if(value===null)return key==='banbiyori-seat-v1'||chosenSeat.test(key)||suspendedKey(key)
  if(typeof value!=='string'||value.length>262144)return false
  if(key==='banbiyori-drill-daily-v1-last')return value==='mahjong'||games.includes(value as Kind)
  if(chosenSeat.test(key))return value==='0'||value==='1'
  if(question.test(key))return key.startsWith('banbiyori-drill-stats-')?!!parseTrack(value):value==='solved'||value==='review'
  if(daily.test(key))return value.length<=50000&&parseJournal(value).days.length>0
  try{
    const data=JSON.parse(value)
    if(tutorial.test(key)||key===tutorialPrefix+'daifugo'||key===tutorialPrefix+'poker')return validProgress(data)
    if(gameSetting.test(key))return isOpponent(data,key.slice('banbiyori-settings-v1-'.length))
    if(suspendedKey(key))return validSave(key,data)
    if(result.test(key))return item.revision===0&&validResult(data)&&resultPrefix+data.id===key&&
      (data.line===undefined||data.line?.version===1&&Array.isArray(data.line.steps))
    if(key==='banbiyori-seat-v1'&&(isUnoSeatAllowed(data?.game?.kind)||['mahjong','daifugo','poker','memory','billiards','bowling','speed','tag','hockey'].includes(data?.game?.kind)))return typeof data.code==='string'&&/^\d{6}$/.test(data.code)&&
      typeof data.table==='string'&&/^[a-f0-9]{32}$/.test(data.table)&&Number.isSafeInteger(data.expires)&&
      Object.keys(data.game).length===1&&Object.keys(data).every(k=>['game','table','code','expires','inviteId'].includes(k))&&
      (data.inviteId===undefined||validId(data.inviteId))
    if(key==='banbiyori-seat-v1')return !!data&&typeof data.code==='string'&&/^\d{6}$/.test(data.code)&&
      Number.isSafeInteger(data.expires)&&games.includes(data.game?.kind)&&Object.keys(data.game).length===1&&
      (Object.keys(data).length===3||Object.keys(data).length===4&&validId(data.inviteId))
  }catch{}
  return false
}
