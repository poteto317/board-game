import {useState} from 'react'
import {ArrowLeft,BookOpen,Bot,Globe,GraduationCap,House,MessagesSquare,Play,Puzzle,Smartphone,UsersRound} from 'lucide-react'
import {variants,type Variant} from '../../lib/poker/model'
import type {Options} from '../../lib/poker/room'
import {usePlayer} from '../usePlayer'
import {leaveNotice} from '../Guest'
import {Notice} from '../Match'
import {Modal} from '../Modal'
import {WeaknessLink} from '../Weakness'
import {Art} from '../Pieces'
import {LevelPicker} from '../Solo'
import type {useTable} from '../useTable'
import {Guide,RoleButton,Roles,Timeline} from './Guide'
import {PokerPack} from './Pack'
import type {LocalMode} from './usePoker'

export type PokerProps={t:ReturnType<typeof useTable>}
type Mode=LocalMode|'room'
const modes={room:'部屋をつくる',cpu:'CPUと対戦',coach:'解説付き練習',shared:'1台で遊ぶ'}
export const initialOptions:Options={variant:'holdem',count:4,people:1,level:'normal'}
const details={holdem:'手札2枚と、みんなで使う場の5枚から役を作ります。',draw:'自分の5枚で勝負。好きな札を一度だけ交換できます。'}

export function PokerFields({settings,change,mode,disabled}:{
  settings:Options;change:(o:Options)=>void;mode:Mode|'friend';disabled:boolean
}){
  const {variant,count,people,level}=settings,bots=count-people
  return <div className="df-form solo-setup pk-form">
    <fieldset disabled={disabled}><legend>遊び方</legend>
      <div className="pk-variants">{(Object.keys(variants) as Variant[]).map(v=>
        <button key={v} aria-pressed={v===variant} onClick={()=>change({...settings,variant:v})}>
          <span aria-hidden="true">{v==='holdem'?'♠':'♥'}</span>{variants[v]}</button>)}</div>
      <small className="pk-detail">{details[variant]}</small>
    </fieldset>
    <fieldset disabled={disabled}><legend>卓の人数</legend>
      <div className="df-options">{[2,3,4,5,6].map(n=><button key={n} aria-pressed={n===count}
        onClick={()=>change({...settings,count:n,people:Math.min(people,n)})}>{n}人</button>)}</div>
    </fieldset>
    {(mode==='shared'||mode==='room')&&<fieldset disabled={disabled}><legend>{mode==='room'?'接続する人数（自分を含む）':'この端末で遊ぶ人数'}</legend>
      <div className="df-options">{Array.from({length:count-1},(_,i)=>i+2).map(n=>
        <button key={n} aria-label={n+(mode==='room'?'人で接続':'人で操作')} aria-pressed={n===people}
          onClick={()=>change({...settings,people:n})}>{n}人</button>)}</div>
    </fieldset>}
    <p className="df-summary"><UsersRound size={18}/>{people===1?'あなた':mode==='friend'?'あなたとフレンド':people+'人で参加'}{bots?' ＋ CPU '+bots+'人':'・CPUなし'}</p>
    {bots>0&&<fieldset disabled={disabled}><legend>CPUの強さ</legend><LevelPicker level={level} choose={v=>change({...settings,level:v})}/></fieldset>}
  </div>
}
function Setup({t,mode}:PokerProps&{mode:Mode}){
  const [options,set]=useState<Options>({...initialOptions,people:mode==='shared'||mode==='room'?2:1})
  function start(){
    if(mode==='room')return t.createPoker(options)
    t.pk.start(mode,options)
    t.show(null)
  }
  return <Modal title={'ポーカー・'+modes[mode]} className="df-setup pk-setup" close={()=>t.show(null)}
    action={<button aria-label="対戦方法に戻る" className="icon" onClick={()=>t.show('pk')}><ArrowLeft/></button>}>
    <PokerFields disabled={t.busy} settings={options} change={set} mode={mode}/>
    <p className="df-mode-note">{mode==='coach'?'自分とCPUの手を一手ずつ解説します。成績には残りません。':
      mode==='shared'?'交代のたびに手札を隠します。成績には残りません。':
      mode==='room'?'部屋番号やリンクで参加できます。人数がそろうと対戦開始です。':
      '1人1,000点からスタート。チップはこの卓でだけ使えます。'}</p>
    <Notice text={t.error}/>
    <button className="primary df-start" onClick={start} disabled={t.busy}>
      {mode==='room'?<><Globe size={20}/>部屋をつくる</>:<><Play size={20} fill="currentColor"/>{mode==='coach'?'練習を始める':'対戦を始める'}</>}
    </button>
  </Modal>
}
export function PokerPanels({t}:PokerProps){
  const player=usePlayer()
  const {panel:p,pk}=t
  const close=()=>t.show(null)
  if(p==='pk-room'||p==='pk-cpu'||p==='pk-shared'||p==='pk-coach')return <Setup t={t} mode={p.slice(3) as Mode}/>
  if(p==='pk-drill')return <Modal title="ポーカーの次の一手" icon={<Puzzle size={21}/>} close={()=>t.show('pk')}>
    <PokerPack/>
  </Modal>
  if(p==='pk-roles')return <Roles close={()=>t.show(pk.active?null:'pk')}/>
  if(p==='pk-guide'||p==='help')return <Guide close={()=>t.show(p==='help'?null:'pk')}/>
  if(p==='pk-log')return <Timeline names={pk.names} entries={pk.current?.log??[]} close={close}/>
  if(p==='pk-leave')return <Modal title="ホームに戻りますか？" close={close}>
    <p>{pk.live?leaveNotice(!!player,true,t.roomFailed)+' 退出してもフォールドにはなりません。あなたの手番では、戻るまでほかの人が待ちます。':
      'この卓を終了します。途中の手札とチップは保存されません。'}</p>
    <div className="row"><button className="sub" onClick={close}>キャンセル</button>
      <button className="primary" disabled={t.busy} onClick={t.home}><House size={18}/>戻る</button></div>
  </Modal>
  return <Modal title="ポーカー" close={close}>
    <div className="modes poker">
      <Art kind="poker"/>
      <div className="mode-list">
        <button className="cpu-entry" onClick={()=>t.show('pk-cpu')}><Bot/><span><b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small></span></button>
        <button className="coach-entry" onClick={()=>t.show('pk-coach')}><MessagesSquare/><span><b>解説付き練習</b><small>あなたとCPUの手を一手ずつ解説</small></span></button>
        <button className="mode-friend" onClick={()=>t.show('pk-friend')}><UsersRound/><span><b>フレンドを招待</b><small>部屋番号なしで対戦{!player&&'・ログインが必要'}</small></span></button>
        <button className="mode online" onClick={()=>t.show('pk-room')}><Globe/><span><b>部屋をつくる</b><small>部屋番号やQRコードで友だちを招待</small></span></button>
        <button className="mode" onClick={()=>t.show('pk-shared')}><Smartphone/><span><b>1台で遊ぶ</b><small>手札を隠して交代で遊ぶ</small></span></button>
      </div>
      <div className="mode-guides">
        <button className="link" onClick={()=>t.show('pk-learn')}><GraduationCap size={20}/>チュートリアル</button>
        <button className="link" onClick={()=>t.show('pk-guide')}><BookOpen size={18}/>遊び方</button>
        <button className="link" onClick={()=>t.show('pk-drill')}><Puzzle size={18}/>次の一手</button>
        <WeaknessLink t={t} kind="poker" className="link"/>
        <RoleButton open={()=>t.show('pk-roles')}/>
      </div>
    </div>
  </Modal>
}
