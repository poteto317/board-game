import {bowlingSaveStatus,saveBowling,type BowlingResult} from '../../lib/bowling/records'
import {SaveStatus} from '../SaveStatus'

export function RecordStatus({row}:{row:BowlingResult}){
  return <SaveStatus status={()=>bowlingSaveStatus(row)} save={()=>saveBowling(row)}/>
}
