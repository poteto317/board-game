import {unoSaveStatus,saveUno,type UnoResult} from '../../lib/uno/records'
import {SaveStatus} from '../SaveStatus'

export function RecordStatus({row}:{row:UnoResult}){
  return <SaveStatus status={()=>unoSaveStatus(row)} save={()=>saveUno(row)}/>
}
