import {createHash} from 'node:crypto'
import {initial} from '../../lib/game.ts'
import {budget} from '../../lib/cpu/search.ts'
import {reversi} from '../../lib/cpu/reversi.ts'
import {masterMove,masterStage} from '../../lib/cpu/reversiExpert.ts'
import {chance,masterIndex} from '../../lib/cpu/reversiProfile.ts'
import {PolicyBoard} from '../../lib/cpu/reversiPolicy.ts'

const start=initial('reversi')

// One distinct stream per trial and seat. Within it, each role/ply gets three
// draws, plus its own overflow stream for deeper searches. Branches and passes
// therefore never shift the random inputs of subsequent moves or trials.
function bytes(key,size){
  return createHash('shake256',{outputLength:size}).update(key).digest()
}
export function trialRandom(seed,index,seat){
  const key=JSON.stringify([seed,index,seat])
  const data=bytes(key,60*2*12)
  function at(ply,role=0){
    let block=data,offset=12*(ply*2+role),end=offset+12,extra=0
    return ()=>{
      if(offset===end){
        block=bytes(key+'/'+ply+'/'+role+'/'+extra++,256)
        offset=0;end=block.length
      }
      offset+=4
      return block.readUInt32LE(offset-4)/4294967296
    }
  }
  return {at}
}

function reference(board,turn,ply,id,random,limits,record){
  // Align deeper searches with the draws after the policy ticket.
  // The beginner uses the first two draws directly.
  if(id!=='easy'){random();random();random()}
  let checks=0
  const clock=()=>{checks++;return limits?checks:performance.now()}
  const search=budget(id,{random,time:limits?.[id]},clock)
  const decision=reversi({...start,cells:board.cells(),turn,ply},search)
  record?.({id,ply,checks:checks-1,depth:search.completed,expired:search.expired()},decision)
  return decision
}

// Scores use half-points (0, 1, 2). A second pass ends play even with holes.
function game(ids,seat,tape,limits,record,schedule,trace,prefix){
  const board=new PolicyBoard(start.cells)
  const masters=ids.map(id=>id.startsWith('v2-')?masterIndex(id):null)
  const rates=ids.map((id,i)=>masters[i]===null?chance(id):null)
  let turn=0
  for(let ply=0;ply<60;ply++){
    if(!board.canPlay(turn)){
      turn=1-turn
      if(!board.canPlay(turn))break
    }
    const role=turn===seat?0:1
    const ticket=role===0?schedule?.[ply]:undefined
    const policy=ticket===undefined?ids[role]:masterStage(masters[role],0,ticket)
    const saved=prefix?.[ply]
    let to
    if(saved?.policy===policy)to=saved.to
    else{
      const random=tape.at(ply,role)
      const decision=masters[role]!==null?
        masterMove({...start,cells:board.cells(),turn,ply},masters[role],random,ticket):
        rates[role]>0?
        board.choose(turn,rates[role],random):
        reference(board,turn,ply,ids[role],random,limits,record)
      to=decision.move.to
      if(saved&&to!==saved.to)prefix=null
    }
    trace?.push({policy,to})
    board.put(turn,to)
    turn=1-turn
  }
  const winner=board.winner()
  return winner===null?1:winner===seat?2:0
}

export function duel(player,opponent,seed,index,limits,record,schedules){
  return [0,1].map(seat=>game([player,opponent],seat,trialRandom(seed,index,seat),limits,record,schedules?.[seat]))
}

// A quartet uses identical random streams for the two candidates. Reuse
// decisions only while the complete move history and effective policy agree.
// After the first different move the two games are simulated independently.
export function pairedDuels(pair,opponent,seed,index,limits,schedules){
  const result=[[],[]]
  for(let seat=0;seat<2;seat++){
    const tape=trialRandom(seed,index,seat),path=[]
    result[0].push(game([pair[0],opponent],seat,tape,limits,null,schedules[0]?.[seat],path))
    result[1].push(game([pair[1],opponent],seat,tape,limits,null,schedules[1]?.[seat],null,path))
  }
  return result
}
