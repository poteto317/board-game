import {useState} from 'react'
import {levelNames} from '../../lib/cpu/level'
import {winners} from '../../lib/bowling/game'
import {practice} from '../../lib/bowling/lesson'
import {total} from '../../lib/bowling/score'
import type {GameSound} from '../hockey/useRink'
import {Arena,Summary,type Overlay} from './Arena'
import {RecordStatus} from './RecordStatus'
import {Scorecard} from './Scorecard'
import {useLocal,type Options} from './useLocal'

type Props={options:Options;blocked:boolean;sound:GameSound;home:()=>void;again:()=>void;menu:()=>void}
export function Local({options,blocked,sound,home,again,menu}:Props){
  const [dialog,show]=useState<Overlay>(null)
  const {game,visible,mark,frame,playing,locked,over,select,result}=useLocal(options,blocked||!!dialog,sound)
  const {mode,level,people}=options
  const lesson=mode==='lesson',cpu=mode==='cpu',solo=mode==='solo'
  const names=cpu?['あなた','CPU']:mode==='shared'?game.rolls.map((_,i)=>i+1+'番'):['あなた']
  const subtitle=lesson?'チュートリアル':cpu?'CPU・'+levelNames[level]:solo?'ひとり':people+'人'
  const best=winners(game)
  const title=lesson?'ストライク！ 練習クリア':solo?total(game.rolls[0])+'点':best.length>1?'引き分け':names[best[0]]+'の勝ち！'
  const detail=lesson?'実際の試合では、投げるたびにねらいが少しぶれます。':subtitle+' ・ 10フレーム'
  return <Arena lesson={lesson} game={visible} frame={frame} playing={playing} mark={mark} names={names} subtitle={subtitle} seat={cpu?0:undefined}
    instruction={!lesson||over||playing?undefined:game.n?'もう一度。ヘッドピンの少し右をねらってみよう':
      'ヘッドピンの少し右をねらっています。そのまま「投げる」を押してみよう'}
    hint={lesson?practice().shot:undefined}
    sound={sound} locked={locked} throwBall={select} leave={lesson?menu:home} dialog={dialog} show={show}>
    {over&&<Summary title={title} detail={detail} again={again} menu={menu} home={home}
      card={!lesson&&<Scorecard rolls={game.rolls} names={names} turn={game.turn} over/>}>
      {result&&<RecordStatus row={result}/>}
    </Summary>}
  </Arena>
}
