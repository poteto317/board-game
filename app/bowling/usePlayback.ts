import type {Last} from '../../lib/bowling/session'
import {roll} from '../../lib/bowling/physics'
import {cueAt} from '../../lib/bowling/replay'
import type {GameSound} from '../hockey/useRink'
import {useReplay} from '../useReplay'

export function usePlayback(last:Last|undefined,paused:boolean,sound:GameSound){
  const frame=useReplay(last?.n??0,()=>roll(last!.before,last!.shot,true).frames,paused,(frames,i)=>{
    const cue=cueAt(frames,i)
    if(cue&&sound.enabled)sound.tap(cue==='pin',cue==='pin'?.8:1)
  })
  return {frame,playing:!!frame}
}
