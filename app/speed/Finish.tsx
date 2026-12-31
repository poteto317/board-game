import {createContext,useContext,useLayoutEffect,useState} from 'react'
import {Home,RefreshCw,RotateCcw,Trophy} from 'lucide-react'
import {left,type Board} from '../../lib/speed/match'
import {saveSpeed,speedSaveStatus,type SpeedResult} from '../../lib/speed/records'
import {other,type Side} from '../../lib/common'
import {activeBook} from '../../lib/player/book'
import {AudienceButton} from '../spectate/Controls'
import {Modal} from '../Modal'
import {SeatNotice} from '../SeatNotice'
import {usePlayer} from '../usePlayer'

// The app-level notification dialog can replace a local or online game.
// Share just the exit state and keep the score and retry controls here.
export type FinishState='pending'|'complete'|null
export const ReportFinish=createContext<(state:FinishState)=>void>(()=>{})

const rematchNotices={
  closed:'この部屋では再戦できません。',
  waiting:'再戦の返事を待っています。',
  invited:'相手が再戦を希望しています。',
  available:'2人が希望すると同じ部屋で再戦できます。'
}

type Props={
  generation?:string
  board:Board;seat:Side;duo?:boolean;opponent:string;row?:SpeedResult;reason?:string
  again:()=>void;close:()=>void;menu?:()=>void;busy?:boolean
  rematch?:keyof typeof rematchNotices;message?:string;saved?:()=>void
}

export function Finish({generation,board,seat,duo,opponent,row,reason,again,close,menu,busy,rematch,message,saved}:Props){
  const player=usePlayer()
  const [confirm,ask]=useState(false)
  const status=player&&row?speedSaveStatus(row):null
  const pending=!!status&&status!=='saved'
  const report=useContext(ReportFinish)
  useLayoutEffect(()=>{
    report(pending?'pending':'complete')
    return ()=>report(null)
  },[report,pending])
  const draw=board.winner==='draw',won=board.winner===seat
  const title=draw?'引き分け':duo?(won?'赤':'黒')+'の勝ち！':won?'あなたの勝ち！':'相手の勝ち'
  const note=!status?duo?'1台の対戦は記録に残りません。':'ゲストの対戦は記録に残りません。':
    status==='saved'?'対戦成績に保存しました':status==='saving'?'成績を保存中…':'通信を確認して再保存してください。'
  function leave(){
    if(pending)ask(true)
    else close()
  }
  useLayoutEffect(()=>{
    if(row&&player&&status==='failed')saveSpeed(row)
  },[row,player,status])
  useLayoutEffect(()=>{if(status==='saved')saved?.()},[status,saved])
  return <Modal title="試合結果" className="sp-end" close={leave} action={generation&&<AudienceButton generation={generation}/>}>
    <div className="sp-result">
      <Trophy aria-hidden="true"/><h3>{title}</h3>
      <p>{reason==='投了'?(won?'相手が投了しました':'投了しました'):draw?'最後の札を同時に出しました':'先にすべての札を出し切りました'}</p>
      <div className="sp-score">
        <div>{duo?'赤':'あなた'}<b>残り {left(board,seat)} 枚</b></div>
        <div><bdi>{duo?'黒':opponent}</bdi><b>残り {left(board,other(seat))} 枚</b></div>
      </div>
      <div className={status?'sp-save':undefined}>
        <small role="status">{note}</small>
        {(status==='failed'||status==='retry')&&row&&<button className="link" onClick={()=>{
          saveSpeed(row)
          void activeBook()?.flush()
        }}><RefreshCw size={16}/>再保存</button>}
      </div>
      {message&&<p role="alert">{message}</p>}
      {rematch==='waiting'&&<SeatNotice/>}
      {rematch&&<small>{rematchNotices[rematch]}</small>}
      <button className="primary" onClick={again} disabled={pending||busy||rematch==='waiting'||rematch==='closed'}>
        <RotateCcw size={18}/>{rematch?rematch==='waiting'?'再戦待ち':'再戦する':'もう一度'}
      </button>
      {menu&&<button className="link" onClick={menu} disabled={pending}>対戦方法に戻る</button>}
      <button className="link" onClick={leave}><Home size={17}/>ホームに戻る</button>
    </div>
    {confirm&&<Modal title="保存が終わっていません" close={()=>ask(false)}>
      <p>今戻ると、この試合の成績を残せないことがあります。</p>
      <button className="primary" onClick={()=>ask(false)}>結果に戻る</button>
      <button className="link" onClick={close}>そのままホームに戻る</button>
    </Modal>}
  </Modal>
}
