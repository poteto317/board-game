import {useEffect,useState} from 'react'
import type {MahjongRecord} from '../../lib/mahjong/session'
import {recordReader} from '../../lib/mahjong/storage'

// Never show partial totals or generate a daily plan from half the history.
export function useMahjongRecords(only?:MahjongRecord){
  const [rows,show]=useState<MahjongRecord[]|null>(null)
  useEffect(()=>{
    if(only)return
    const job=recordReader()
    function run(){
      const end=performance.now()+6
      do{
        const result=job.next()
        if(result.done){show(result.value);return}
      }while(performance.now()<end)
      timer=window.setTimeout(run,0)
    }
    let timer=window.setTimeout(run,0)
    return ()=>{clearTimeout(timer);job.return([])}
  },[only])
  return rows
}
