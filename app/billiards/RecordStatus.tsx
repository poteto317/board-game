import {billiardsSaveStatus,saveBilliards,type BilliardsResult} from '../../lib/billiards/records'
import {SaveStatus} from '../SaveStatus'

export function RecordStatus({row}:{row:BilliardsResult}){
  return <SaveStatus status={()=>billiardsSaveStatus(row)} save={()=>saveBilliards(row)}/>
}
