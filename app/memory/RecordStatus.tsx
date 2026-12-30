import {memorySaveStatus,saveMemory,type MemoryResult} from '../../lib/memory/records'
import {activeBook} from '../../lib/player/book'
import {usePlayer} from '../usePlayer'

export function RecordStatus({row}:{row:MemoryResult}){
  const player=usePlayer()
  if(!player)return null
  const status=memorySaveStatus(row)
  if(status==='conflict')return <p role="alert">対戦成績を保存できませんでした。</p>
  if(status==='missing'||status==='retry')return <p role="alert">対戦成績を保存できませんでした。
    <button className="link" onClick={()=>{if(saveMemory(row))void activeBook()?.flush()}}>再試行</button>
  </p>
  return <p role="status">{status==='saving'?'対戦成績を保存中…':'対戦成績を保存しました'}</p>
}
