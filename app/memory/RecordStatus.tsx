import {memorySaveStatus,saveMemory,type MemoryResult} from '../../lib/memory/records'
import {SaveStatus} from '../SaveStatus'

export function RecordStatus({row}:{row:MemoryResult}){
  return <SaveStatus status={()=>memorySaveStatus(row)} save={()=>saveMemory(row)}/>
}
