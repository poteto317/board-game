'use client'
import { useContext, useState, useEffect, useRef } from 'react'
import {Bot as BotIcon, CircleHelp, Settings, Clock3, UsersRound, Play, Download, Globe, Smartphone, BookOpen, History,LoaderCircle, Flag, House, Trophy, Puzzle, Target, GraduationCap, MessagesSquare} from 'lucide-react'
import {Bot,Sizes,SoloList,SoloSetup} from './Solo'
import {HintsEnabled,SettingsDialog,useDeviceSwitch} from './Settings'
import {GuestCleanup} from './GuestCleanup'
import {leaveNotice,useGuestLifetime,useGuestPractice} from './Guest'
import {useWatchLink} from './spectate/link'
import {Spectator} from './spectate/Spectator'
import {AudienceButton,AudienceContext} from './spectate/Controls'
import { useTable } from './useTable'
import {CurrentHistory} from './mahjong/History'
import {MahjongStudy} from './mahjong/Study'
import {MahjongPanels} from './mahjong/Setup'
import {MahjongTable} from './mahjong/Table'
import {modeName} from './mahjong/useMahjong'
import {titles, allGames, type GameKind, type Kind} from '../lib/game'
import {Art,BrandIcon,TicketArt} from './Pieces'
import {Waiting,Install,useDevice} from './Share'
import {Match,Notice} from './Match'
import {Rules,Help} from './Guide'
import {Modal} from './Modal'
import {ResultBook} from './Results'
import {Drills} from './Drills'
import {Weakness} from './Weakness'
import {DailyShortcut} from './DailyStatus'
import {PlayerButton,PlayerDialog,PlayerGate} from './Player'
import {loginPath,PlayerLocked,usePlayer} from './usePlayer'
import {FriendButton,FriendNews} from './FriendControls'
import {FriendDialog} from './Friends'
import {FriendWaiting} from './FriendWaiting'
import {useFriends,type Friends} from './useFriends'
import {Practice} from './Practice'
import {Tutorial} from './Tutorial'
import {PokerPanels} from './poker/Setup'
import {PokerTable} from './poker/Table'
import {DaifugoPanels} from './daifugo/Setup'
import {DaifugoTable} from './daifugo/Table'
import {MemoryCard} from './memory/Art'
import {Memory} from './memory/Memory'
import {MemoryOnline} from './memory/Online'
import {BilliardsCard} from './billiards/Art'
import {Billiards} from './billiards/Billiards'
import {BilliardsOnline} from './billiards/Online'
import {UnoCard,UnoOnline,UnoPanelView,isUnoPanelName,unoFriendExitPrompt} from './uno/uiBridge'
import {BowlingCard} from './bowling/Art'
import {Bowling} from './bowling/Bowling'
import {BowlingOnline} from './bowling/Online'
import {SpeedCard} from './speed/Art'
import {Speed} from './speed/Speed'
import {ReportFinish,type FinishState} from './speed/Finish'
import {SeatNotice} from './SeatNotice'
import {Online as SpeedOnline} from './speed/Online'
import {TagOnline} from './tag/Online'
import {TagCard} from './tag/Art'
import {Tag} from './tag/Tag'
import {HockeyCard} from './hockey/Art'
import {Hockey} from './hockey/Hockey'
import {OnlineArena} from './hockey/OnlineArena'
import {roomTitles} from '../lib/roomKinds'
import {Jigsaw,JigsawCard} from './jigsaw/Jigsaw'

type Table=ReturnType<typeof useTable>
const durations={reversi:'10〜15分',chess:'20〜30分',gomoku:'5〜10分',go:'10〜60分',shogi:'20〜40分',mahjong:'5〜45分',daifugo:'3〜10分',poker:'1〜5分'}

type DeviceSwitch=ReturnType<typeof useDeviceSwitch>
function useSound(t:Table,sound:DeviceSwitch){
  const {enabled}=sound
  const audio=useRef<AudioContext|null>(null)
  const lastPly=useRef<number|undefined>(undefined)
  useEffect(()=>{
    function ready(){
      if(!window.AudioContext)return
      try{
        audio.current??=new AudioContext()
        if(audio.current.state==='suspended')void audio.current.resume()
      }catch{}
    }
    window.addEventListener('pointerdown',ready)
    window.addEventListener('keydown',ready)
    return ()=>{window.removeEventListener('pointerdown',ready);window.removeEventListener('keydown',ready);void audio.current?.close();audio.current=null}
  },[])
  const tap=(low:boolean,gain=1)=>{
    const c=audio.current
    if(!c||c.state!=='running')return
    const len=Math.round(.082*c.sampleRate)
    const b=c.createBuffer(1,len,c.sampleRate),data=b.getChannelData(0)
    for(let i=0;i<len;i++){
      const s=i/c.sampleRate
      data[i]=gain*.29*Math.exp(-69*s)*(Math.sin(s*(low?2312:3640))+.6*Math.sin(s*7160)+Math.exp(-175*s)*1.4*(Math.random()-.5))
    }
    const source=c.createBufferSource()
    source.buffer=b;source.connect(c.destination);source.start()
  }
  const ply=t.pos?.ply??t.mj.ply??t.df.current?.ply??t.pk.current?.log.length
  useEffect(()=>{
    if(enabled&&ply!==undefined&&lastPly.current!==undefined&&ply>lastPly.current)tap(ply%2===0)
    lastPly.current=ply
  },[ply,enabled])
  function toggle(){
    sound.toggle()
    if(!enabled)tap(true)
  }
  return {...sound,toggle,tap}
}
function CodeForm({t}:{t:Table}){
  return <form className="join-form" onSubmit={e=>{e.preventDefault();t.join()}}>
    <input aria-label="6桁の部屋番号" name="code" disabled={!t.ready||t.busy} autoComplete="off" placeholder="6桁の部屋番号" type="text" inputMode="numeric" enterKeyHint="go" value={t.code} onChange={e=>{
      const value=e.target.value.normalize('NFKC').replace(/\D/g,'').slice(0,6)
      t.setCode(value);t.setError('')
    }}/>
    <button type="submit" className="primary" disabled={!t.ready||t.busy}>{t.busy?<LoaderCircle size={20} className="spin"/>:<UsersRound size={20}/>}参加する</button>
  </form>
}
function Lobby({t,friends}:{t:Table;friends:Friends}){
  const showResume=t.resume&&(!t.resume.inviteId||friends.offline||friends.highlight?.invite?.id!==t.resume.inviteId)
  return <main className="lobby">
    <div className="lobby-heading"><h1>ゲームを選ぶ</h1>
      <div className="learn-shortcuts">
        <button className="tutorial-open" disabled={t.busy} onClick={()=>t.show('tutorial')}><GraduationCap size={21}/>チュートリアル</button>
        <DailyShortcut t={t}/>
      </div>
      <button className="weakness-open" disabled={t.busy} onClick={()=>t.show('weakness')}><Target size={20}/>弱点分析</button>
      <button className="drill-open" disabled={t.busy} onClick={()=>t.show('drill')}><Puzzle size={20}/>次の一手</button>
      <button className="solo-shortcut" disabled={t.busy} onClick={()=>t.show('cpu-list')}><Bot/>CPUと対戦</button>
    </div>
    <FriendNews t={t} friends={friends}/>
    <section aria-label="ゲーム一覧" className="covers">
      {allGames.map(kind=><button type="button" key={kind} disabled={t.busy} aria-label={titles[kind]} className={'game-card '+kind} onClick={()=>t.open(kind)}>
        <Art kind={kind}/>
        <span className="game-label">
          <span className="game-details"><strong>{titles[kind]}</strong><span className="meta"><span><UsersRound/>{kind==='mahjong'?'1〜4人':kind==='daifugo'||kind==='poker'?'1〜6人':'1〜2人'}</span><i/><span><Clock3/>{durations[kind]}</span></span></span>
          <span className="play"><Play fill="currentColor" size={21}/></span>
        </span>
      </button>)}
      <HockeyCard disabled={t.busy} open={()=>t.show('hockey')}/>
      <TagCard disabled={t.busy} open={()=>t.show('tag')}/>
      <SpeedCard disabled={t.busy} open={()=>t.show('speed')}/>
      <MemoryCard disabled={t.busy} open={()=>t.show('memory')}/>
      <BilliardsCard disabled={t.busy} open={()=>t.show('billiards')}/>
      <BowlingCard disabled={t.busy} open={()=>t.show('bowling')}/>
      <UnoCard disabled={t.busy} open={t.openUno}/>
      <JigsawCard disabled={t.busy} open={()=>t.show('jigsaw')}/>
    </section>
    <section className="join-section" aria-label="部屋に参加">
      <div className="join-copy"><TicketArt/><div><h2>部屋に参加</h2><p>友だちから届いた部屋番号を入力</p></div></div>
      <CodeForm t={t}/>
    </section>
    {!t.panel&&<Notice text={t.error}/>}
    {(showResume||t.savedLocal||t.solos.length>0||t.mj.saved.length>0)&&<section className="resumes" aria-label="前回の対戦">
      {t.mj.saved.map(s=><button key={s.id} className="link solo-continue" disabled={t.busy} onClick={()=>t.resumeMahjong(s)}>
        <History size={18}/>麻雀・{modeName[s.mode]}を再開（{s.match.log.steps.length}手）</button>)}
      {t.solos.map(save=><button key={save.pos.kind+(save.coach?'coach':save.practice?'practice':'cpu')} className={'link solo-continue'+(save.coach?' coach-continue':save.practice?' practice-continue':'')} disabled={t.busy} onClick={()=>t.saveLocal(save)}><History size={18}/>{titles[save.pos.kind]}・{save.coach?'解説付き練習':save.practice?'練習':'CPU対戦'}を再開（{save.pos.ply}手）</button>)}
      {showResume&&t.resume&&<button className="link" disabled={t.busy} onClick={t.resumeRoom}><History size={18}/>{roomTitles[t.resume.game.kind]??''}・{t.resume.game.kind==='tag'?'部屋に戻る':t.resume.inviteId?'フレンド対戦に戻る':'部屋 '+t.resume.code+' に戻る'}</button>}
      {t.savedLocal&&<button className="link" disabled={t.busy} onClick={()=>t.saveLocal(t.savedLocal!)}><History size={18}/>{titles[t.savedLocal.pos.kind]}・1台での対戦を再開</button>}
    </section>}
  </main>
}

function Panels({t,install,friends}:{t:Table;install?:()=>void;friends:Friends}){
  const player=usePlayer()
  const p=t.panel,kind:Kind=t.pos?.kind||t.selected
  const title=titles[kind]
  const dismiss=()=>{if(p==='join'&&!t.busy)t.home();else t.show(p==='rules'&&!t.pos?'pick':null)}
  if(!p)return null
  if(p==='jigsaw')return <Jigsaw key={player?.profile.tag} tag={player?.profile.tag} close={dismiss}/>
  if(friends.panel.open)return <FriendDialog t={t} friends={friends}/>
  const lessons:Partial<Record<NonNullable<Table['panel']>,GameKind>>={
    learn:kind,'pk-learn':'poker','df-learn':'daifugo','mj-learn':'mahjong'
  }
  if(p==='tutorial'||lessons[p])return <Tutorial uno={t.openUnoLearn} bowling={()=>t.show('bowling-learn')} billiards={()=>t.show('billiards-learn')} memory={()=>t.show('memory-learn')} speed={()=>t.show('speed-learn')} tag={()=>t.show('tag-learn')} initialKind={lessons[p]} hockey={()=>t.show('hockey-learn')} close={dismiss} open={t.open}/>
  if(p.startsWith('pk')||p==='help'&&t.pk.active)return <PokerPanels key={p} t={t}/>
  if(p.startsWith('df')||p==='help'&&t.df.active)return <DaifugoPanels key={p} t={t}/>
  if(p==='mj-results')return <CurrentHistory t={t}/>
  if(p==='mj-drill'||p==='mj-study'||p==='mj-daily')return <MahjongStudy key={p} t={t} close={dismiss}/>
  if(p.startsWith('mj'))return <MahjongPanels key={p} t={t}/>
  if(p==='account')return <PlayerDialog close={dismiss}/>
  if(p==='results')return <ResultBook t={t}/>
  if(p==='weakness'||p==='daily')return <Weakness t={t} daily={p==='daily'} close={dismiss}/>
  if(p==='drill')return <Drills t={t} close={dismiss}/>
  if(p==='practice'&&t.local?.line?.start)return <Practice t={t} pos={t.local.line.start}
    level={t.local.cpu?.level} human={t.local.cpu?.human} close={dismiss}/>
  if(p==='cpu-list')return <SoloList t={t}/>
  if(p==='cpu'||p==='coach')return <SoloSetup key={p} t={t} coach={p==='coach'}/>
  if(p==='help'&&t.mj.active)return <MahjongPanels t={t}/>
  if(p==='help')return <Modal title="ボードゲームの使い方" close={dismiss}><Help/></Modal>
  if(p==='install')return <Modal title="アプリを入れる" close={dismiss}><Install install={install}/></Modal>
  if(p==='join')return <Modal title="部屋に参加" close={dismiss}>
    <p>{player?player.profile.name+' として参加します。':'ゲストのまま参加できます。登録は不要です。'}</p><CodeForm t={t}/><Notice text={t.error}/>
    {!player&&!window.Banbiyori&&<a className="link invite-login" href={loginPath(t.code)} target="_top">ログインして参加する</a>}
  </Modal>
  if(p==='rules')return <Modal title={title+'の遊び方'} close={dismiss}><Rules kind={kind}/></Modal>
  if(p==='pick')return <Modal title={title} close={dismiss}>
    <div className={'modes '+kind}>
      <Art kind={kind}/>
      {kind==='go'&&<Sizes t={t}/>}
      <div className="mode-list">
        <button className="cpu-entry" disabled={t.busy} onClick={()=>t.show('cpu')}><BotIcon/><span><b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small></span></button>
        <button className="coach-entry" disabled={t.busy} onClick={()=>t.show('coach')}><MessagesSquare/>
          <span><b>解説付き練習</b><small>あなたとCPUの手を一手ずつ解説</small></span>
        </button>
        <button className="mode-friend" disabled={t.busy} onClick={()=>t.show('chooseFriend')}><UsersRound/>
          <span><b>フレンドを招待</b><small>部屋番号なしで対戦{!player&&'・ログインが必要'}</small></span>
        </button>
        <button className="mode online" disabled={t.busy} onClick={t.create}>{t.busy?<LoaderCircle className="spin"/>:<Globe/>}
          <span><b>部屋をつくる</b><small>部屋番号やQRコードで友だちを招待</small></span>
        </button>
        <button className="mode" disabled={t.busy} onClick={()=>t.startLocal()}><Smartphone/><span><b>1台で遊ぶ</b><small>この端末を交互に操作して対戦</small></span></button>
      </div>
      <Notice text={t.error}/>
      <div className="mode-guides">
        <button className="link" onClick={()=>t.show('learn')}><GraduationCap size={20}/>チュートリアル</button>
        <button className="link" onClick={()=>t.show('rules')}><BookOpen size={18}/>遊び方</button>
      </div>
    </div>
  </Modal>
  const leave=p==='leave'
  return <Modal title={leave?'ホームに戻りますか？':'投了しますか？'} close={dismiss}>
    <p>{leave?leaveNotice(!!player,!!t.live,t.roomFailed):t.live?'相手の勝ちで、この対戦を終了します。':t.local?.cpu?'CPUの勝ちで、この対戦を終了します。':'手番のプレイヤーの負けになります。'}</p>
    <Notice text={t.error}/>
    <div className="row"><button className="sub" onClick={dismiss}>キャンセル</button><button className={leave?'primary':'danger'} disabled={t.busy} onClick={leave?t.home:t.resign}>{leave?<><House size={18}/>戻る</>:<><Flag size={18}/>投了する</>}</button></div>
  </Modal>
}

export default function BoardApp(){
  const sound=useDeviceSwitch('banbiyori-audio')
  const hints=useDeviceSwitch('banbiyori-hints')
  useGuestLifetime()
  const link=useWatchLink()
  if(link===undefined)return <div className="app"><p className="player-loading" role="status">盤を準備中…</p></div>
  if(link!==null)return <Spectator key={link} access={link}/>
  return <><GuestCleanup/><PlayerGate><Game audio={sound} hints={hints}/></PlayerGate></>
}

function Game({audio,hints}:{audio:DeviceSwitch;hints:DeviceSwitch}){
  const [speedFinish,reportFinish]=useState<FinishState>(null)
  const [confirmFriends,prompt]=useState(false)
  const locked=useContext(PlayerLocked)
  const [audienceOpen,blockAudience]=useState(false)
  const t=useTable(locked||confirmFriends||audienceOpen)
  useGuestPractice(t)
  const friends=useFriends(t)
  const sound=useSound(t,audio)
  const device=useDevice()
  const player=usePlayer()
  const [inbox,refreshInbox]=useState(0)
  function openInbox(){
    prompt(false)
    if(t.active)t.home()
    t.show('friends')
    refreshInbox(n=>n+1)
    void friends.refresh()
  }
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return
    const open=(event:MessageEvent)=>{
      if(event.origin!==location.origin||event.data?.type!=='banbiyori-open-friends'||event.data.test)return
      // A notification never replaces an active board or form without consent.
      if(t.active||t.panel&&t.panel!=='friends'||friends.busy)prompt(true)
      else openInbox()
    }
    navigator.serviceWorker.addEventListener('message',open)
    return ()=>navigator.serviceWorker.removeEventListener('message',open)
  })
  function goHome(){
    if(t.busy)return
    if(t.pk.current&&!t.pk.current.result){t.show('pk-leave');return}
    if(t.df.current&&!t.df.current.order){t.show('df-leave');return}
    if(t.mj.active&&(t.mj.session&&(!t.mj.session.match.done||t.mj.frame)||t.mj.live?.paired&&!t.mj.live.record)){t.show('mj-leave');return}
    if(t.pos&&!t.pos.outcome&&(!t.live||t.live.paired))t.show('leave')
    else t.home()
  }
  useEffect(()=>{
    window.banbiyoriBack=()=>{
      const dialogs=document.querySelectorAll('dialog[open]')
      const modal=dialogs[dialogs.length-1]
      if(modal){modal.dispatchEvent(new Event('cancel',{cancelable:true}));return true}
      if(t.active){goHome();return true}
      return false
    }
    return ()=>{delete window.banbiyoriBack}
  })
  const waiting=t.online&&!t.online.paired
  const inArena=t.tag||(!waiting&&(t.memory||t.billiards||t.bowling||t.speed||t.hockey))
  const blocked=locked||confirmFriends||audienceOpen||!!t.panel
  // Native dialogs stack in showModal order. Reopen overlays above every
  // newly mounted arena, including a memory rematch while a notice is open.
  const arenaLayer=t.uno?.paired?'uno-'+t.uno.table+'-'+t.uno.round:t.bowling?.paired?'bowling-'+t.bowling.table+'-'+t.bowling.round:t.billiards?.paired?'billiards-'+t.billiards.table+'-'+t.billiards.round:t.memory?.paired?'memory-'+t.memory.table+'-'+t.memory.round:t.speed?.paired?'speed-arena':'waiting'
  return <HintsEnabled.Provider value={hints.enabled}><ReportFinish.Provider value={reportFinish}>
    <AudienceContext.Provider value={{room:t.uno?null:t.tag??t.online,block:blockAudience}}><div className="app">
    <header className="top">
      <div className={'top-inner'+(!t.active?' lobby-top':'')}>
        <button className="brand" aria-label="ボードゲーム ホーム" onClick={goHome}><BrandIcon/>ボードゲーム</button>
        <nav aria-label="設定">
          {!inArena&&<AudienceButton/>}
          {!t.active&&<PlayerButton show={()=>t.show('account')} busy={t.busy}/>}
          {!t.active&&<FriendButton t={t} friends={friends}/>}
          {!t.active&&<button className="results-open" aria-label="対戦成績" disabled={t.busy} onClick={()=>t.show('results')}><Trophy size={18}/><span>対戦</span>成績</button>}
          {!device.installed&&!t.active&&<button className="get-app" aria-label="アプリを入れる" onClick={()=>t.show('install')}><Download size={19}/><span>アプリを入れる</span></button>}
          <button className="icon" aria-label="設定" onClick={()=>t.show('settings')}><Settings/></button>
          <button className="icon" aria-label="ヘルプ" onClick={()=>t.show('help')}><CircleHelp/></button>
        </nav>
      </div>
    </header>
    {waiting&&(t.speed||t.memory||t.billiards||t.bowling||t.uno)&&!t.online?.invitation&&<SeatNotice failed={t.roomFailed}/>}
    {t.online&&!t.speed&&!t.memory&&!t.billiards&&!t.bowling&&!t.uno&&t.roomFailed&&<div className="room-storage-warning" role="alert">
      <span>部屋の情報を保存できませんでした。再読み込みや終了の前に、保存をやり直してください。</span>
      <button className="link" onClick={t.retryRoom}>再試行</button>
    </div>}
    {t.tag?<TagOnline key={t.tag.table} initial={t.tag} t={t} friends={friends} sound={sound} blocked={blocked}/>:waiting?(t.online?.invitation?<FriendWaiting t={t}/>:<Waiting t={t}/>):t.uno?
      <UnoOnline key={t.uno.table+t.uno.round} room={t.uno} t={t} sound={sound} blocked={blocked} signedIn={!!player}/>:t.bowling?
      <BowlingOnline key={t.bowling.table+t.bowling.round} room={t.bowling} t={t} sound={sound} blocked={blocked}/>:t.billiards?
      <BilliardsOnline key={t.billiards.table+t.billiards.round} room={t.billiards} t={t} sound={sound} blocked={blocked}/>:t.memory?
      <MemoryOnline key={t.memory.table+t.memory.round} room={t.memory} t={t} sound={sound} blocked={blocked}/>:t.speed?
      <SpeedOnline key={t.speed.table} initial={t.speed} close={t.home} sound={sound} blocked={blocked}/>:t.hockey?
      <OnlineArena key={t.hockey.table} initial={t.hockey} close={t.home} sound={sound} blocked={blocked}/>:t.pk.active?<PokerTable t={t}/>:t.df.active?<DaifugoTable t={t}/>:t.mj.active?<MahjongTable t={t}/>:t.pos?<Match t={t} pos={t.pos}/>:<Lobby t={t} friends={friends}/>}
    {isUnoPanelName(t.panel)?
      <UnoPanelView panel={t.panel} t={t} sound={sound} blocked={locked||confirmFriends}/>:
      t.panel==='bowling'||t.panel==='bowling-cpu'||t.panel==='bowling-learn'?
      <Bowling initial={t.panel} t={t} sound={sound} blocked={locked||confirmFriends}/>:
      t.panel==='billiards'||t.panel==='billiards-cpu'||t.panel==='billiards-learn'?
      <Billiards initial={t.panel} t={t} sound={sound} blocked={locked||confirmFriends}/>:
      t.panel==='memory'||t.panel==='memory-cpu'||t.panel==='memory-learn'?
      <Memory initial={t.panel} t={t} sound={sound} blocked={locked||confirmFriends}/>:
      t.panel==='speed'||t.panel==='speed-cpu'||t.panel==='speed-learn'?
      <Speed initial={t.panel} sound={sound} blocked={locked||confirmFriends} busy={t.busy} error={t.error} close={()=>t.show(null)}
        create={t.createSpeed} invite={()=>t.show('sp-friend')} join={()=>t.show('join')}/>:
      t.panel==='tag'||t.panel==='tag-cpu'||t.panel==='tag-learn'?
      <Tag t={t} initial={t.panel} sound={sound} blocked={locked||confirmFriends} close={()=>t.show(null)}/>:
      t.panel==='hockey'||t.panel==='hockey-cpu'||t.panel==='hockey-learn'?
      <Hockey t={t} initial={t.panel} sound={sound} blocked={locked||confirmFriends} close={()=>t.show(null)}/>:
      t.panel==='settings'?<SettingsDialog key={arenaLayer} hints={hints} sound={sound} close={()=>t.show(null)}/>:
      <Panels key={arenaLayer+inbox} t={t} friends={friends} install={device.install}/>}
    {confirmFriends&&<Modal key={speedFinish?'speed-result-notice':arenaLayer+'-notice'} title="フレンドからのお知らせ" close={()=>prompt(false)}>
      {speedFinish==='pending'?<>
        <p>成績の保存が終わっていません。試合結果から保存状況を確認できます。</p>
        <button className="primary" onClick={()=>prompt(false)}>結果に戻る</button>
      </>:<>
      <p>{speedFinish==='complete'?'試合結果を閉じてフレンド一覧を開きますか？':isUnoPanelName(t.panel)?unoFriendExitPrompt:t.uno?'部屋を離れてフレンド一覧を開きますか？':t.panel?.startsWith('bowling')?'フレンド一覧を開くとボウリングを終了します。':t.bowling?'部屋を離れてフレンド一覧を開きますか？':t.panel?.startsWith('billiards')?'フレンド一覧を開くとビリヤードを終了します。':t.billiards?'部屋を離れてフレンド一覧を開きますか？':t.panel?.startsWith('memory')?'フレンド一覧を開くと神経衰弱を終了します。':t.memory?'部屋を離れてフレンド一覧を開きますか？':t.speed?'部屋を離れてフレンド一覧を開きますか？ 相手は引き続き札を出せます。':t.panel?.startsWith('speed')?'フレンド一覧を開くとスピードを終了します。':t.tag?'部屋を離れてフレンド一覧を開きますか？ 試合中は離れていても時間が進みます。':t.panel?.startsWith('tag')?'フレンド一覧を開くと鬼ごっこを終了します。':t.panel?.startsWith('hockey')?'フレンド一覧を開くとエアホッケーを終了します。':t.pk.session?'フレンド一覧を開くとポーカーを終了します。':t.pk.live?'卓から離れてもフォールドにはなりません。あなたの手番では、戻るまで全員が待ちます。':t.df.session?'フレンド一覧を開くと大富豪のゲームを終了します。':t.active?(player?'対局を離れてフレンド一覧を開きますか？ 対局はホームから再開できます。':'対局を離れてフレンド一覧を開きますか？ ゲストの対局は保存されません。'):'今の画面を閉じてフレンド一覧を開きますか？'}</p>
      <div className="row"><button className="sub" onClick={()=>prompt(false)}>あとで</button>
        <button className="primary" disabled={friends.busy} onClick={openInbox}>一覧を開く</button></div>
      </>}
    </Modal>}
  </div></AudienceContext.Provider></ReportFinish.Provider></HintsEnabled.Provider>
}
