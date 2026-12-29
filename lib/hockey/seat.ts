import {activeBook} from '../player/book.ts'
import {clearRoom,keepHockeySeat,rememberRoom} from '../roomResume.ts'
import {onlineHockeyResult,saveHockey} from './records.ts'
import type {HockeySnapshot} from './room.ts'

type Seat=HockeySnapshot&{token:string}
export type SeatState={roomFailed:boolean;saved?:string|null}

// A single arena owns this seat from pairing through rematches. Input
// responses may arrive many times per second. Persist only transitions.
export function hockeySeat(){
  const state:SeatState={roomFailed:false}
  let round:number|undefined,status:Seat['status']|undefined
  let voting=false
  function retry(room:Seat){
    state.roomFailed=!(voting?keepHockeySeat(room):rememberRoom(room))
  }
  function vote(room:Seat){
    voting=true
    retry(room)
  }
  function receive(room:Seat){
    const fresh=room.round!==round
    const end=room.status!==status&&(room.status==='over'||room.status==='closed')
    if(fresh)state.saved=undefined
    if(fresh||end){
      voting=room.status==='over'&&room.votes.includes(room.seat)
      retry(room)
      if(room.finished&&state.saved===undefined&&activeBook()){
        const result=onlineHockeyResult(room)
        if(result)state.saved=saveHockey(result,room.film,room.seat)?result.id:null
      }
    }
    round=room.round
    status=room.status
  }
  function forget(room:Seat){
    voting=false
    state.roomFailed=!clearRoom(room)
  }
  return {state,receive,retry,forget,vote}
}
