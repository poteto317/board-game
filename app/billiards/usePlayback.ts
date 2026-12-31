import type {Game} from '../../lib/billiards/game'
import type {Last} from '../../lib/billiards/session'
import {simulate} from '../../lib/billiards/physics'
import {cueAt} from '../../lib/billiards/replay'
import type {GameSound} from '../hockey/useRink'
import {useReplay} from '../useReplay'

export function usePlayback(game:Game,last:Last|undefined,paused:boolean,sound?:GameSound){
  const {frame,recent,visible}=useReplay(game,game.shots,()=>last&&simulate(last.before,last.shot,true).frames,paused,(frames,i)=>{
    const cue=cueAt(frames,i)
    if(cue&&sound?.enabled)sound.tap(cue==='drop',cue==='drop'?.7:1)
  })
  return {visible,recent,shown:frame??game.balls,playing:!!frame}
}
