import {play,type Position} from '../game.ts'
import {replayPositions} from '../replay.ts'
import type {Result} from '../results.ts'
import {flagged,same,type Entry,type Insight} from './types.ts'
import {reviewDisks} from './reversi.ts'
import {reviewFive} from './gomoku.ts'
import {reviewGo} from './go.ts'
import {royalReviewer} from './royal.ts'

// A drill evaluates the player's proposed move against exactly the same
// criteria as the corresponding turn in a saved game.
export function inspectMove(before:Position,after:Position,royal=royalReviewer()):Insight{
  switch(before.kind){
    case 'reversi':return reviewDisks(before,after)
    case 'gomoku':return reviewFive(before,after)
    case 'go':return reviewGo(before,after)
    default:return royal(before,after)
  }
}

// Yield one result per played turn. Never count a resignation, a scoring
// edit or a return from scoring as a stone or piece move.
export function* analyze(record:Result):Generator<Entry>{
  const frames=replayPositions(record)
  if(!frames)throw Error('Unreadable record')
  const royal=royalReviewer()
  for(let i=1;i<frames.length;i++){
    const before=frames[i-1]
    let after:Position=frames[i]
    // The replay slider folds post-pass edits into the previous frame.
    // Restore the exact board immediately after the move for comparison.
    if(after.go&&(!after.last||after.go.review))after=play(before,{to:-1,control:'pass'})
    if(after.shogi&&after.outcome?.reason.startsWith('入玉宣言'))after=play(before,after.last!)
    const move=after.last!
    const advice=inspectMove(before,after,royal)
    // Check each independent variation with the same rules used in play.
    if(flagged(advice)&&!advice.better)throw Error('Missing alternative')
    if(advice.better){
      if(same(move,advice.better))throw Error('Identical alternative')
      play(before,advice.better)
    }
    if(advice.reply)play(after,advice.reply)
    yield {...advice,index:i,side:before.turn,ply:after.ply,move}
  }
}
