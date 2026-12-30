import {useState} from 'react'
import {House,Layers} from 'lucide-react'
import {unoVotePending} from '../../lib/roomResume'
import type {GameSound} from '../sound'
import type {LiveUno} from '../roomClient'
import type {Table} from '../useFriends'
import {Modal} from '../Modal'
import {SeatNotice} from '../SeatNotice'
import {Arena,type Overlay} from './Arena'
import {Summary} from './Summary'
import {RecordStatus} from './RecordStatus'

type OverlayState={dialog:Overlay;table:string;seat:number;round:number;ply:number;version:number}
type Props={room:LiveUno;t:Table;sound:GameSound;blocked:boolean;signedIn:boolean}

export function Online({room,t,sound,blocked,signedIn}:Props){
  const [overlay,setOverlay]=useState<OverlayState|null>(null)
  const {view:v,seat,names,game,version,table,round,record,votes,options}=room
  const {outcome}=game
  const waiting=unoVotePending(room)
  const [returning]=useState(()=>!signedIn&&waiting)
  const {busy,offline,roomFailed}=t
  const ply=v?.ply??-1
  // L-037: resign confirmation is invalidated on any table/seat/round/ply/version change or finish.
  // Help stays open across turns so reading rules is not interrupted.
  const dialog:Overlay=overlay&&(
    overlay.dialog==='help'?true:
    overlay.dialog==='exit'?!outcome:
    overlay.dialog==='resign'&&!outcome&&!record?.quit&&
      overlay.table===table&&overlay.seat===seat&&overlay.round===round&&overlay.ply===ply&&overlay.version===version
  )?overlay.dialog:null
  const show=(next:Overlay)=>setOverlay(next?{dialog:next,table,seat,round,ply,version}:null)
  if(!v&&returning){
    const notice=offline?'再接続しています…':t.error
    return <Modal title="UNO" className="uno-dialog" icon={<Layers size={21}/>} close={()=>{if(!busy)t.home()}}>
      <section className="uno-summary">
        {notice&&<div className="uno-alert" role="alert">{notice}</div>}
        <SeatNotice failed={roomFailed}/>
        <h3>再戦の返事を待っています</h3>
        <p>ほかの人の返事を待っています（{votes.length}/{options.people}人）</p>
        <button type="button" className="link" disabled={busy} onClick={t.home}><House size={18}/>ホームに戻る</button>
      </section>
    </Modal>
  }
  if(!v)return null

  const resignedSelf=!!record?.quit||v.resigned.includes(seat)
  const showSummary=!!outcome||resignedSelf
  const locked=busy||blocked||offline||!!dialog||showSummary||v.turn!==seat
  const notice=offline?'再接続しています…':t.error
  const title=resignedSelf?'投了しました':v.abandoned?'対局終了（中断）':v.draw?'引き分け！':v.winner===seat?'あなたの勝ち！':names[v.winner!]+'の勝ち'
  const detail=resignedSelf?'この卓は再戦できません':v.resigned.length>0?'投了があったため再戦できません':v.draw?'全員パスで同点です':'オンライン ・ '+round+'戦目'
  const canRematch=!!outcome&&!resignedSelf&&v.resigned.length===0

  return <Arena view={v} names={names} subtitle={'オンライン ・ '+round+'戦目'}
    locked={locked} sound={sound} busy={busy} online dialog={dialog} show={show} leave={t.home}
    resign={!outcome&&!resignedSelf?()=>{show(null);void t.submitUno('resign')}:undefined}
    exitNotice={<SeatNotice menu failed={roomFailed}/>}
    notice={<>
      {notice&&<div className="uno-alert" role="alert">{notice}</div>}
      {dialog!=='exit'&&<SeatNotice failed={roomFailed&&(!outcome||waiting)}/>}
    </>}
    act={move=>{if(!locked)void t.submitUno('move',move)}}>
    {showSummary&&<Summary title={title} detail={detail} view={v} names={names}
      home={t.home} busy={busy} waiting={waiting}
      again={canRematch?()=>void t.submitUno('next'):undefined}>
      {record&&<RecordStatus row={record}/>}
      {canRematch&&votes.length>0&&!waiting&&<p>再戦希望: {votes.length}/{options.people}人</p>}
    </Summary>}
  </Arena>
}
