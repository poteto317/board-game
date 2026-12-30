import {useState} from 'react'
import {levelNames} from '../../lib/cpu/level'
import {practice} from '../../lib/billiards/lesson'
import type {GameSound} from '../hockey/useRink'
import {Arena,Summary,type Overlay} from './Arena'
import {RecordStatus} from './RecordStatus'
import {useLocal,type Options} from './useLocal'

type Props={options:Options;blocked:boolean;sound:GameSound;home:()=>void;again:()=>void;menu:()=>void}
export function Local({options,blocked,sound,home,again,menu}:Props){
  const [dialog,show]=useState<Overlay>(null)
  const {game,visible,shown,playing,locked,over,select,result}=useLocal(options,blocked||!!dialog,sound)
  const {mode,level}=options
  const lesson=mode==='lesson',cpu=mode==='cpu',solo=mode==='solo'
  const names=cpu?['あなた','CPU']:solo||lesson?['あなた']:['1番','2番']
  const subtitle=lesson?'チュートリアル':cpu?'CPU・'+levelNames[level]:solo?'ひとり':'2人'
  const title=lesson?'練習クリア！':solo?'テーブルクリア！':names[game.winner??0]+'の勝ち！'
  const detail=lesson?'実際の試合では、自分の球を全部落としてから8番をねらいます。':
    solo?game.shots+'打 ・ 反則'+game.fouls+'回':subtitle+' ・ 8ボール'
  return <Arena game={visible} balls={shown} playing={playing} names={names} subtitle={subtitle} seat={cpu?0:undefined}
    instruction={lesson&&!over?'黄色の1番をねらってポケットへ。そのまま「打つ」を押してみよう':undefined}
    hint={lesson?practice().shot:undefined}
    sound={sound} locked={locked} shoot={select} leave={lesson?menu:home} dialog={dialog} show={show}>
    {over&&<Summary title={title} detail={detail} again={again} menu={menu} home={home}>
      {result&&<RecordStatus row={result}/>}
    </Summary>}
  </Arena>
}
