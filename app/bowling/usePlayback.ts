import type {Game} from '../../lib/bowling/game'
import type {Last} from '../../lib/bowling/session'
import {roll} from '../../lib/bowling/physics'
import {cueAt} from '../../lib/bowling/replay'
import type {GameSound} from '../hockey/useRink'
import {useReplay} from '../useReplay'

export function usePlayback(game:Game,last:Last|undefined,paused:boolean,sound?:GameSound){
  const {frame,recent,visible}=useReplay(game,game.n,()=>last&&roll(last.before,last.shot,true).frames,paused,(frames,i)=>{
    const cue=cueAt(frames,i)
    if(cue&&sound?.enabled)sound.tap(cue==='pin',cue==='pin'?.8:1)
  })
  return {visible,recent,frame,playing:!!frame}
}
