import {useState} from 'react'
import {levelNames} from '../../lib/cpu/level'
import {winners} from '../../lib/memory/game'
import {memoryPrefix} from '../../lib/memory/result'
import {saveMemory,type MemoryResult} from '../../lib/memory/records'
import {activeBook} from '../../lib/player/book'
import type {GameSound} from '../hockey/useRink'
import {usePlayer} from '../usePlayer'
import {Arena,Summary,type Overlay} from './Arena'
import {useLocal,type Options} from './useLocal'

function RecordStatus({row}:{row:MemoryResult}){
  const player=usePlayer()
  const book=activeBook(),key=memoryPrefix+row.id
  if(!book||book.hasConflict(key))return <p role="alert">対戦成績を保存できませんでした。</p>
  if(!book.read(key)||player?.sync==='retry'&&book.changed(key))return <p role="alert">対戦成績を保存できませんでした。
    <button className="link" onClick={()=>{if(saveMemory(row))void book.flush()}}>再試行</button>
  </p>
  return <p role="status">{book.changed(key)?'対戦成績を保存中…':'対戦成績を保存しました'}</p>
}

type Props={options:Options;blocked:boolean;sound:GameSound;home:()=>void;again:()=>void;menu:()=>void}
export function Local({options,blocked,sound,home,again,menu}:Props){
  const [dialog,show]=useState<Overlay>(null)
  const {board,locked,select,step,result}=useLocal(options,blocked||!!dialog)
  const {mode,size,level,people}=options
  const lesson=mode==='lesson',cpu=mode==='cpu'
  const names=cpu?['あなた','CPU']:board.scores.map((_,i)=>i+1+'番')
  const subtitle=lesson?'チュートリアル':(cpu?'CPU・'+levelNames[level]:mode==='shared'?people+'人':'ひとり')+' ・ '+size+'枚'
  const best=winners(board.scores)
  const title=lesson?'練習クリア！':mode==='solo'?'全ペア発見！':best.length>1?'引き分け':names[best[0]]+'の勝ち！'
  return <Arena board={board} names={names} subtitle={subtitle} instruction={step?.text} seat={cpu?0:undefined}
    sound={sound} locked={locked} hint={step?.hint} select={select} leave={lesson?menu:home} dialog={dialog} show={show}>
    {board.over&&<Summary title={title} board={board} names={names}
      detail={lesson?'違うマークでも、数字が同じならペアになります。':subtitle+' ・ '+size/2+'組'}
      again={again} menu={menu} home={home}>
      {result&&<RecordStatus row={result}/>}
    </Summary>}
  </Arena>
}
