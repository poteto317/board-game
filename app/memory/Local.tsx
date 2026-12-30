import {useState} from 'react'
import {levelNames} from '../../lib/cpu/level'
import {winners} from '../../lib/memory/game'
import type {GameSound} from '../hockey/useRink'
import {Arena,Summary,type Overlay} from './Arena'
import {RecordStatus} from './RecordStatus'
import {useLocal,type Options} from './useLocal'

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
