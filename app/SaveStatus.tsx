import {activeBook} from '../lib/player/book'
import {usePlayer} from './usePlayer'

type Status='conflict'|'missing'|'retry'|'saving'|'saved'
export function SaveStatus({status,save}:{status:()=>Status;save:()=>boolean}){
  const player=usePlayer()
  if(!player)return null
  const now=status()
  if(now==='conflict')return <p role="alert">対戦成績を保存できませんでした。</p>
  if(now==='missing'||now==='retry')return <p role="alert">対戦成績を保存できませんでした。
    <button className="link" onClick={()=>{if(save())void activeBook()?.flush()}}>再試行</button>
  </p>
  return <p role="status">{now==='saving'?'対戦成績を保存中…':'対戦成績を保存しました'}</p>
}
