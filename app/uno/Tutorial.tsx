import {useMemo,useState} from 'react'
import {lessons} from '../../lib/uno/lesson'
import type {GameSound} from '../sound'
import {Arena,type Overlay} from './Arena'

export function TutorialRun({sound,blocked,close}:{sound:GameSound;blocked:boolean;close:()=>void}){
  const items=useMemo(()=>lessons(),[])
  const [index,setIndex]=useState(0)
  const [feedback,setFeedback]=useState('')
  const [done,setDone]=useState(false)
  const [dialog,show]=useState<Overlay>(null)
  const current=items[index]
  return <Arena view={current.view} names={['あなた','相手']} subtitle={'チュートリアル '+(index+1)+'/'+items.length}
    sound={sound} locked={blocked||!!dialog||done} lesson dialog={dialog} show={show} leave={close}
    instruction={current.title}
    notice={<div className="uno-lesson"><b>{current.prompt}</b>{feedback&&<p>{feedback}</p>}</div>}
    act={move=>{
      if(current.expected(move)){
        setFeedback(current.okText)
        setDone(true)
      }else{
        setFeedback('もう一度試してみよう：'+current.hint)
      }
    }}>
    {done?<section className="uno-summary">
      <h3>{index+1<items.length?'クリア！':'全ステップ完了！'}</h3>
      <p>{current.okText}</p>
      {index+1<items.length?
        <button type="button" className="primary" onClick={()=>{setIndex(index+1);setFeedback('');setDone(false)}}>次のステップへ</button>:
        <button type="button" className="primary" onClick={close}>メニューに戻る</button>}
    </section>:undefined}
  </Arena>
}
