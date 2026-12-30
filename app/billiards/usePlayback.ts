import type {Last} from '../../lib/billiards/session'
import {simulate,type Balls} from '../../lib/billiards/physics'
import {cueAt} from '../../lib/billiards/replay'
import type {GameSound} from '../hockey/useRink'
import {useReplay} from '../useReplay'

export function usePlayback(last:Last|undefined,balls:Balls,paused:boolean,sound:GameSound){
  const frame=useReplay(last?.n??0,()=>simulate(last!.before,last!.shot,true).frames,paused,(frames,i)=>{
    const cue=cueAt(frames,i)
    if(cue&&sound.enabled)sound.tap(cue==='drop',cue==='drop'?.7:1)
  })
  return {shown:frame??balls,playing:!!frame}
}
