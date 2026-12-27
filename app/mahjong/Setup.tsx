import {leaveNotice} from '../Guest'
import {usePlayer} from '../usePlayer'
import {useState} from 'react'
import {ArrowLeft,BookOpen,Bot as BotIcon,Globe,GraduationCap,History,MessagesSquare,Play,Smartphone,UsersRound} from 'lucide-react'
import {formats,roundName,seats,wind,type Format,type Seat} from '../../lib/mahjong/model'
import type {Match} from '../../lib/mahjong/match'
import {loadSession} from '../../lib/mahjong/storage'
import type {LocalMode,Session} from '../../lib/mahjong/session'
import type {Level} from '../../lib/cpu/level'
import {Modal} from '../Modal'
import {Art} from '../Pieces'
import {LevelPicker} from '../Solo'
import {Notice} from '../Match'
import type {useTable} from '../useTable'
import {modeName} from './useMahjong'
import {Faces} from './Tile'
import {YakuGuide} from './YakuGuide'
import {tiles} from '../../lib/mahjong/tiles'

export type MahjongProps={t:ReturnType<typeof useTable>}
type Launch=LocalMode|'online'

export function FormatPicker({format,choose}:{format:Format;choose:(f:Format)=>void}){
  return <div>
    <b>対局の長さ</b>
    <div className="mj-segment" role="group" aria-label="対局の長さ">
      {(Object.keys(formats) as Format[]).map(k=><button key={k} aria-pressed={format===k} onClick={()=>choose(k)}>{formats[k]}</button>)}
    </div>
    <p>{format==='single'?'1局で終了。初めての人におすすめです。':format==='east'?'東1局から東4局まで。親が続くこともあります。':'東場と南場をじっくり打ちます。'}</p>
  </div>
}

export function Rules(){
  return <div className="mj-guide">
    <h3>4組と1つのペアを作ろう</h3>
    <div className="mj-example">{['m345','p567','s234','z777','m11'].map(m=><Faces key={m} items={tiles(m)}/>)}</div>
    <p>同じ種類の連続した3枚か、同じ牌3枚が1組です。1枚引くたびに、残したい牌を考えて不要な1枚を選び、「この牌を切る」で捨てます。</p>
    <h3>上がるには「役」が必要</h3>
    <p>たとえば白・發・中のどれかを3枚そろえると役牌です。チーやポンをせずにあと1枚で完成する形にすると、リーチで役をつけられます。自分で引けばツモ、他の人の捨て牌で上がればロンです。</p>
    <h3>鳴くときは役を忘れずに</h3>
    <p>左の人が切った牌で順子を作るのがチー。同じ牌3枚ならポン、4枚ならカンです。カンをすると代わりに1枚引き、全員のドラ表示牌が増えます。表示牌の次の牌と赤い5はボーナスで、それだけでは上がれません。</p>
    <h3>フリテンと守り</h3>
    <p>待ち牌のうち1つでもすでに自分で捨てていれば、どの待ちでもロンできません。ツモなら上がれます。相手がリーチしたら、その人がすでに捨てた牌を切るとその人にはロンされません。</p>
    <h3>この卓のルール</h3>
    <p>4人・25,000点、赤5は各1枚。喰いタン、後付け、一発、裏ドラあり。槓ドラは即時。ロンが重なれば捨てた人から順に最も近い1人を優先します。食い替え、流し満貫、切り上げ満貫はありません。</p>
    <p>九種九牌、四風連打、四家立直、四槓散了は途中流局。荒牌はテンパイを自動判定し、計3,000点を精算します。一局戦は連荘なし。東風戦と半荘は親の上がり・流局時の親テンパイ・途中流局で親が続きます。</p>
    <p>最終局で親交代、親が上がって首位、持ち点がマイナス、または32局で終了。残り供託は首位へ。同点は最初の東家からの順で並べ、同点首位を成績上の引き分けとして扱います。</p>
  </div>
}

function Pick({t}:MahjongProps){
  return <Modal title="麻雀" close={()=>t.show(null)}>
    <div className="modes mahjong">
      <div className="yk-cover">
        <Art kind="mahjong"/>
        <button onClick={()=>t.show('mj-yaku')}><BookOpen size={17}/>役一覧</button>
      </div>
      <div className="mode-list">
        <button className="cpu-entry" onClick={()=>t.show('mj-cpu')}><BotIcon/><span><b>CPUと対戦</b><small>CPU3人と打つ・強さは3段階</small></span></button>
        <button className="coach-entry" onClick={()=>t.show('mj-coach')}><MessagesSquare/><span><b>解説付き練習</b><small>自分とCPUの一手をゆっくり確認</small></span></button>
        <button className="mode-friend" onClick={()=>t.show('mj-friend')}><UsersRound/><span><b>フレンドを招待</b><small>友だちと2人で参加・残りはCPU</small></span></button>
        <button className="mode online" onClick={()=>t.show('mj-room')}><Globe/><span><b>部屋をつくる</b><small>2〜4人・番号やQRでゲストも参加</small></span></button>
        <button className="mode mj-shared" onClick={()=>t.show('mj-shared')}><Smartphone/><span><b>1台で遊ぶ</b><small>手牌を隠して端末を受け渡します</small></span></button>
      </div>
      <div className="mode-guides">
        <button className="link" onClick={()=>t.show('mj-learn')}><GraduationCap size={20}/>チュートリアル</button>
        <button className="link" onClick={()=>t.show('mj-rules')}><BookOpen size={17}/>遊び方</button>
      </div>
    </div>
  </Modal>
}

export function StartTable({t,mode,from,initial=0,back}:{t:MahjongProps['t'];mode:Launch;from?:Match;initial?:Seat;back:()=>void}){
  const player=usePlayer()
  const [level,choose]=useState<Level>(mode==='coach'?'easy':'normal')
  const [people,count]=useState(2)
  const [seat,sit]=useState<Seat>(initial)
  const [format,setFormat]=useState<Format>('single')
  const [confirm,ask]=useState<Session|null>(null)
  const [saved,remember]=useState(()=>mode==='online'?null:loadSession(mode))
  const single=mode!=='online'&&mode!=='shared'
  function start(){
    if(mode==='online'){t.createMahjong({format,level,people});return}
    const latest=loadSession(mode)
    if(latest&&(latest.id!==confirm?.id||latest.updated!==confirm.updated)){
      remember(latest);ask(latest)
      if(confirm)t.setError('中断した対局が変わりました。内容をもう一度確認してください。')
      return
    }
    if(from)t.home()
    t.mj.start({mode,level,seat,people:single?1:people},format,from)
    t.show(null)
  }
  function cancel(){ask(null);t.setError('')}
  if(confirm)return <Modal title="中断した麻雀を上書きしますか？" close={cancel}>
    <p>「{modeName[mode]}」の{roundName(confirm.match.round.number)}（{confirm.match.log.steps.length}手）を置き換えます。</p>
    <Notice text={t.error}/>
    <div className="row"><button className="sub" onClick={cancel}>キャンセル</button><button className="primary" onClick={start}>上書きして開始</button></div>
  </Modal>
  return <Modal title={'麻雀・'+modeName[mode]} close={back}>
    <div className="mj-form">
      {saved&&<button className="sub" onClick={()=>{if(from)t.home();t.resumeMahjong(saved)}}><History size={18}/>中断した対局を再開</button>}
      {mode==='coach'&&<p>あなたとCPU3人の手を一手ずつ解説します。通常の対戦成績には入りません。</p>}
      {from?<p>選んだ局面から、この1局だけ打ち直します。{player?'元の牌譜はそのまま残ります。':'練習を始めると元の牌譜には戻れません。'}</p>:<FormatPicker format={format} choose={setFormat}/>}
      {single?<div>
        <b>あなたの席</b>
        <div className="mj-segment" role="group" aria-label="あなたの席">{seats.map(s=><button key={s} aria-pressed={seat===s} onClick={()=>sit(s)}>
          {wind(s,from?.round.dealer??0)}家</button>)}</div>
        <p>東家が親です。東・南・西・北の順に打ちます。</p>
      </div>:<div>
        <b>参加する人数</b>
        <div className="mj-segment" role="group" aria-label="参加する人数">{[2,3,4].map(n=><button key={n} aria-pressed={people===n} onClick={()=>count(n)}>{n}人</button>)}</div>
        <p>{mode==='online'?'全員そろうと開始します。':'手番ごとに端末を渡します。'}{people<4?'残り'+(4-people)+'席はCPUです。':''}</p>
      </div>}
      {(single||people<4)&&<div><b>CPUの強さ</b><LevelPicker level={level} choose={choose}/></div>}
      <Notice text={t.error}/>
      <button className="primary" disabled={t.busy} onClick={start}><Play size={18} fill="currentColor"/>{mode==='online'?'部屋をつくる':'対局を始める'}</button>
      {mode==='cpu'&&<button className="link" onClick={()=>t.show('mj-coach')}><MessagesSquare size={18}/>解説付き練習</button>}
      <button className="link" disabled={t.busy} onClick={back}><ArrowLeft size={18}/>戻る</button>
    </div>
  </Modal>
}

export function MahjongPanels({t}:MahjongProps){
  const player=usePlayer()
  const p=t.panel
  if(p==='mj')return <Pick t={t}/>
  if(p==='mj-hand')return null
  if(p==='mj-yaku')return t.mj.active?null:<YakuGuide close={()=>t.show('mj')}/>
  if(p==='mj-rules'||p==='help')return <Modal title="麻雀の遊び方" close={()=>t.show(t.mj.active?null:'mj')}><Rules/></Modal>
  if(p==='mj-leave'||p==='mj-resign'){
    const leave=p==='mj-leave'
    return <Modal title={leave?'ホームに戻りますか？':'投了しますか？'} close={()=>t.show(null)}>
      <p>{leave?leaveNotice(!!player,!!t.mj.live,t.mj.live?t.roomFailed:t.mj.saveFailed):
        'あなたの席が4位になり、全員の対局が終了します。'}</p>
      <Notice text={t.error}/>
      <div className="row"><button className="sub" disabled={t.busy} onClick={()=>t.show(null)}>キャンセル</button>
        <button className={leave?'primary':'danger'} disabled={t.busy} onClick={()=>{
          if(leave)t.home()
          else if(t.mj.live)void t.submitMahjong('resign')
          else {t.mj.act('resign');t.show(null)}
        }}>{leave?'戻る':'投了する'}</button>
      </div>
    </Modal>
  }
  const mode=p==='mj-room'?'online':p==='mj-coach'?'coach':p==='mj-shared'?'shared':'cpu'
  return <StartTable t={t} mode={mode} back={()=>t.show(t.quick?'cpu-list':'mj')}/>
}
