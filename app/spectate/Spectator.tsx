import {useEffect} from 'react'
import {Eye,EyeOff,LoaderCircle,LogOut,Radio,WifiOff} from 'lucide-react'
import {publicRoomTitles} from '../../lib/roomKinds'
import {BrandIcon} from '../Pieces'
import {useFriendNotice} from '../useFriendNotice'
import {exitWatch} from './link'
import {useBroadcast} from './useBroadcast'
import {PublicBoard} from './PublicBoard'

export function Spectator({access}:{access:string}){
  useFriendNotice()
  const screen=useBroadcast(access)
  const data=typeof screen==='string'?null:screen
  const view=data?.view
  const kind=view?.kind==='waiting'?view.game:view?.kind
  useEffect(()=>{
    window.banbiyoriBack=()=>{exitWatch();return true}
    return ()=>{delete window.banbiyoriBack}
  },[])
  return <div className="app spectator">
    <header>
      <div className="watch-brand"><BrandIcon size={36}/><span>盤びより</span></div>
      {view&&<span className="watch-live"><Eye size={17}/>観戦中</span>}
      <button className="watch-exit" onClick={exitWatch}><LogOut size={17}/>観戦を終了</button>
    </header>
    {data&&view&&kind&&view.kind!=='waiting'?<main className="watch-main" data-game={kind}>
      <div className="watch-title"><h1>{publicRoomTitles[kind]}</h1><span>第{data.round}戦</span></div>
      <PublicBoard key={data.round} view={view}/>
    </main>:<main className="watch-empty" role="status">
      {screen==='closed'?<>
        <EyeOff/><h1>観戦できません</h1>
        <p>観戦が終了したか、リンクが無効です。<br/>部屋を作った人に新しいリンクをもらってください。</p>
      </>:screen==='disconnected'?<>
        <WifiOff/><h1>接続を確認しています</h1><p>接続が戻ると自動で観戦を再開します。</p>
      </>:kind?<>
        <Radio/><small>{publicRoomTitles[kind]}</small>
        <h1>対戦開始を待っています</h1><p>対戦が始まると、ここに盤面が表示されます。</p>
      </>:<><LoaderCircle className="spin"/><p>観戦リンクを確認中…</p></>}
    </main>}
  </div>
}
