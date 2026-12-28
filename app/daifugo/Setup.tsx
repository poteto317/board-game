import {useState} from 'react'
import {ArrowLeft,BookOpen,Bot,Flag,Globe,GraduationCap,House,MessagesSquare,Play,Smartphone,UsersRound} from 'lucide-react'
import type {Options} from '../../lib/daifugo/room'
import {leaveNotice} from '../Guest'
import {Notice} from '../Match'
import {Modal} from '../Modal'
import {Art} from '../Pieces'
import {LevelPicker} from '../Solo'
import {usePlayer} from '../usePlayer'
import type {useTable} from '../useTable'
import {Cards} from './Cards'
import {Guide,RuleBook,RulePicker} from './Rules'
import type {LocalMode} from './useDaifugo'

export type DfProps={t:ReturnType<typeof useTable>}
type Mode=LocalMode|'room'
const modes={cpu:'CPUと対戦',coach:'解説付き練習',shared:'1台で遊ぶ',room:'部屋をつくる'}
const seats=[3,4,5,6]

export function SetupFields({t,settings,change,mode}:DfProps&{
  settings:Options;change:(o:Options)=>void;mode:Mode|'friend'
}){
  const {count,people,level}=settings
  const bots=count-people
  return <div className="df-form solo-setup">
    <RulePicker rules={t.df.rules} apply={t.df.configure} disabled={t.busy}/>
    {t.df.failed&&<small role="alert">アカウントに保存できません。この画面では選んだ設定で遊べます。</small>}
    <fieldset><legend>卓の人数</legend>
      <div className="df-options">{seats.map(n=><button key={n} aria-pressed={n===count}
        onClick={()=>change({...settings,count:n,people:Math.min(people,n)})}>{n}人</button>)}</div>
    </fieldset>
    {(mode==='room'||mode==='shared')&&<fieldset><legend>{mode==='room'?'接続する人数（自分を含む）':'この端末で遊ぶ人数'}</legend>
      <div className="df-options">{Array.from({length:count-1},(_,i)=>i+2).map(n=>
        <button key={n} aria-label={n+(mode==='room'?'人で接続':'人で操作')} aria-pressed={n===people}
          onClick={()=>change({...settings,people:n})}>{n}人</button>)}</div>
    </fieldset>}
    <p className="df-summary"><UsersRound size={18}/>{people===1?'あなた':mode==='friend'?'あなたとフレンド':people+'人で参加'}{bots>0?' ＋ CPU '+bots+'人':'・CPUなし'}</p>
    {bots>0&&<fieldset><legend>CPUの強さ</legend><LevelPicker level={level} choose={v=>change({...settings,level:v})}/></fieldset>}
  </div>
}

function Setup({t,mode}:DfProps&{mode:Mode}){
  const [options,set]=useState<Options>({count:4,people:mode==='shared'||mode==='room'?2:1,level:'normal',rules:t.df.rules})
  function start(){
    const next={...options,rules:t.df.rules}
    if(mode==='room')t.createDaifugo(next)
    else{
      t.df.start(mode,next)
      t.show(null)
    }
  }
  return <Modal title={'大富豪・'+modes[mode]} className="df-setup" close={()=>t.show(null)}
    action={<button aria-label="対戦方法に戻る" className="icon" onClick={()=>t.show('df')}><ArrowLeft/></button>}>
    <SetupFields t={t} settings={options} change={set} mode={mode}/>
    <p className="df-mode-note">{mode==='coach'?'自分とCPUの手に解説が入ります。成績には残りません。':
      mode==='shared'?'次の人に渡すときは手札を隠します。交代プレイは成績に残りません。':
      mode==='room'?'6桁の部屋番号・リンク・QRコードで招待できます。設定は全員共通です。':
      '1ゲームごとに順位が決まります。同じ卓で次のゲームにも進めます。'}</p>
    <Notice text={t.error}/>
    <button className="primary df-start" onClick={start} disabled={t.busy}>{mode==='room'?<><Globe size={20}/>部屋をつくる</>:<><Play size={20} fill="currentColor"/>はじめる</>}</button>
  </Modal>
}

export function DaifugoPanels({t}:DfProps){
  const player=usePlayer(),p=t.panel,df=t.df
  const [book,showBook]=useState(false)
  const close=()=>t.show(null)
  const rules=df.options?.rules??df.rules
  if(p==='df-cpu'||p==='df-room'||p==='df-shared'||p==='df-coach')
    return <Setup t={t} mode={p.slice(3) as Mode}/>
  if(p==='df-rules')return <RuleBook rules={rules} close={close}/>
  if(p==='df-guide'||p==='help')return <Modal title="大富豪の遊び方" close={()=>t.show(p==='help'?null:'df')}>
    <Guide rules={rules} open={()=>showBook(true)}/>
    {book&&<RuleBook rules={rules} close={()=>showBook(false)}/>}
  </Modal>
  if(p==='df-log')return <Modal title="直近の手" close={close}>
    <ol className="df-timeline">{df.current?.log.map(({seat,text,cards},i)=><li key={i}>
      <b>{df.names[seat]}</b><span>{text}</span>{cards&&<Cards cards={cards}/>}</li>)}</ol>
  </Modal>
  if(p==='df-leave'||p==='df-resign'){
    const back=p==='df-leave'
    const online=!!df.live
    return <Modal title={back?'ホームに戻りますか？':'投了しますか？'} close={close}>
      <p>{back?online?leaveNotice(!!player,true,t.roomFailed):'このゲームを終了します。途中の手札と順位は保存されません。':
        '下位の順位が確定します。ほかの人はこのゲームを続けられます。投了を含むゲームからは次のゲームへ進めません。'}</p>
      <Notice text={t.error}/>
      <div className="row"><button className="sub" onClick={close}>キャンセル</button>
        <button className={back?'primary':'danger'} disabled={t.busy||!back&&t.offline} onClick={()=>{
          if(back)t.home()
          else if(online)void t.submitDaifugo('resign')
          else{df.act({key:'resign'});close()}
        }}>{back?<><House size={18}/>戻る</>:<><Flag size={18}/>投了する</>}</button></div>
    </Modal>
  }
  return <Modal title="大富豪" close={close}>
    <div className="modes daifugo">
      <Art kind="daifugo"/>
      <RulePicker rules={df.rules} apply={df.configure}/>
      <div className="mode-list">
        <button className="cpu-entry" onClick={()=>t.show('df-cpu')}><Bot/><span><b>CPUと対戦</b><small>ひとりで遊ぶ・強さは3段階</small></span></button>
        <button className="coach-entry" onClick={()=>t.show('df-coach')}><MessagesSquare/><span><b>解説付き練習</b><small>あなたとCPUの手を一手ずつ解説</small></span></button>
        <button className="mode-friend" onClick={()=>t.show('df-friend')}><UsersRound/><span><b>フレンドを招待</b><small>部屋番号なしで対戦{!player&&'・ログインが必要'}</small></span></button>
        <button className="mode online" onClick={()=>t.show('df-room')}><Globe/><span><b>部屋をつくる</b><small>部屋番号やQRコードで友だちを招待</small></span></button>
        <button className="mode" onClick={()=>t.show('df-shared')}><Smartphone/><span><b>1台で遊ぶ</b><small>この端末を交互に操作して対戦</small></span></button>
      </div>
      <div className="mode-guides">
        <button className="link" onClick={()=>t.show('df-learn')}><GraduationCap size={20}/>チュートリアル</button>
        <button className="link" onClick={()=>t.show('df-guide')}><BookOpen size={18}/>遊び方</button>
      </div>
    </div>
  </Modal>
}
