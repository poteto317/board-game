import {useSyncExternalStore} from 'react'
import {onTable} from '../../lib/billiards/game'
import {nextThrow,total} from '../../lib/bowling/score'
import {TablePicture} from '../billiards/Table'
import {usePlayback as useShot} from '../billiards/usePlayback'
import {LanePicture} from '../bowling/Lane'
import {usePlayback as useThrow} from '../bowling/usePlayback'
import {MatchInfo,Seats,player,outcomeText,type View} from './MatchInfo'

const portrait='(orientation:portrait) and (max-width:800px)'
function resize(update:()=>void){
  const query=matchMedia(portrait)
  query.addEventListener('change',update)
  return ()=>query.removeEventListener('change',update)
}

export function Billiards({v}:{v:View<'billiards'>}){
  const tall=useSyncExternalStore(resize,()=>matchMedia(portrait).matches,()=>false)
  const {visible:g,shown,recent,playing}=useShot(v.board,v.last,false)
  const result=!playing&&v.outcome
  return <>
    <MatchInfo title={result?outcomeText(result):player(g.turn)+(playing?'がショット中':'の手番')}
      detail={g.shots+'ショット'} over={!!result}/>
    <div className="watch-cloth" data-portrait={tall}>
      <TablePicture portrait={tall} balls={shown} recent={recent}/>
    </div>
    <Seats turn={result?undefined:g.turn} items={g.groups.map((group,i)=>
      <><b>{player(i)}</b><span>{group?(group==='solid'?'ソリッド':'ストライプ')+' 残り'+onTable(g.balls,group)+'球':'グループ未定'}</span></>)}/>
  </>
}

export function Bowling({v}:{v:View<'bowling'>}){
  const {visible:g,frame,recent,playing}=useThrow(v.board,v.last,false)
  const result=!playing&&v.outcome
  const next=nextThrow(g.rolls[g.turn])
  return <>
    <MatchInfo title={result?outcomeText(result):player(g.turn)+(playing?'が投球中':'の手番')}
      detail={!result&&next?next.frame+'フレーム ・ '+next.ball+'投目':undefined} over={!!result}/>
    <div className="watch-lane">
      <LanePicture pins={g.pins} frame={frame} recent={recent} result={playing?undefined:v.last?.mark??v.last?.knocked}/>
    </div>
    <Seats turn={result?undefined:g.turn} items={g.rolls.map((rolls,i)=>
      <><b>{player(i)}</b><strong>{total(rolls)}点</strong></>)}/>
  </>
}
