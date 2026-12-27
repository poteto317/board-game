import {useCallback,useEffect,useRef,useState} from 'react'
import {clearGuestRecords,guestRecordKey} from '../lib/player/guestCleanup'

export function GuestCleanup(){
  const [warning,show]=useState<'blocked'|'failed'|null>(null)
  const attempt=useRef<symbol|null>(null)
  const clean=useCallback(()=>{
    const id=Symbol()
    attempt.current=id
    void clearGuestRecords(()=>{
      if(attempt.current===id)show('blocked')
    }).then(ok=>{
      if(attempt.current===id)show(ok?null:'failed')
    })
  },[])
  useEffect(()=>{
    clean()
    let timer:number|undefined
    function changed(e:StorageEvent){
      if(!e.key||!guestRecordKey(e.key))return
      // An old tab stages a result in localStorage, then removes the
      // staging key as soon as its database transaction completes.
      if(e.newValue===null&&!e.key.startsWith('banbiyori-result-v1-'))return
      clearTimeout(timer)
      timer=window.setTimeout(clean,100)
    }
    function restored(e:PageTransitionEvent){if(e.persisted)clean()}
    window.addEventListener('storage',changed)
    window.addEventListener('pageshow',restored)
    return ()=>{
      attempt.current=null
      clearTimeout(timer)
      window.removeEventListener('storage',changed)
      window.removeEventListener('pageshow',restored)
    }
  },[clean])
  if(!warning)return null
  return <div className="room-storage-warning guest-cleanup" role="alert">
    <span>{warning==='blocked'?'以前のゲスト記録の削除を待っています。他のタブで開いている旧版を閉じてください。':
      '以前のゲスト記録を削除できませんでした。ブラウザの保存設定を確認してください。'}</span>
    <button className="link" onClick={clean}>再試行</button>
  </div>
}
