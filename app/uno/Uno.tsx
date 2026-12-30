import {useState} from 'react'
import {Bot,ChevronLeft,Globe,GraduationCap,LogIn,Play,Smartphone,UsersRound} from 'lucide-react'
import type {Options} from '../../lib/uno/room'
import type {GameSound} from '../sound'
import type {Table} from '../useFriends'
import {usePlayer} from '../usePlayer'
import {Modal} from '../Modal'
import {UnoArt} from './Art'
import {Local} from './Local'
import {UnoFields,normalizeUnoOptions,type SetupMode} from './Setup'
import {TutorialRun} from './Tutorial'
import type {LocalOptions} from './useLocal'

export type UnoPanel='uno'|'uno-cpu'|'uno-learn'
type Props={initial:UnoPanel;t:Table;sound:GameSound;blocked:boolean}

function Menu({t,choose}:{t:Table;choose:(mode:Exclude<SetupMode,'friend'>)=>void}){
  const member=usePlayer()
  return <div className="mode-list">
    <button type="button" className="cpu-entry" disabled={t.busy} onClick={()=>choose('cpu')}><Bot/>
      <span><b>CPUと対戦</b><small>2〜4人・強さは3段階</small></span>
    </button>
    <button type="button" className="mode" disabled={t.busy} onClick={()=>choose('shared')}><Smartphone/>
      <span><b>1台で遊ぶ</b><small>2〜4人で交代・手札は隠します</small></span>
    </button>
    <button type="button" className="mode-friend" disabled={t.busy} onClick={()=>t.show('un-friend')}><UsersRound/>
      <span><b>フレンドを招待</b><small>2〜4人卓で対戦{!member&&'・ログインが必要'}</small></span>
    </button>
    <button type="button" className="mode online" disabled={t.busy} onClick={()=>choose('room')}><Globe/>
      <span><b>部屋をつくる</b><small>2〜4人・番号やQRで招待</small></span>
    </button>
    <button type="button" className="mode online" disabled={t.busy} onClick={()=>t.show('join')}><LogIn/>
      <span><b>部屋に参加</b><small>6桁の番号を入力</small></span>
    </button>
  </div>
}

export function Uno({initial,t,sound,blocked}:Props){
  const [setup,choose]=useState<Exclude<SetupMode,'friend'>|null>(initial==='uno-cpu'?'cpu':null)
  const [options,setOptions]=useState<Options>({count:2,people:initial==='uno-cpu'?1:2,level:'normal'})
  const [active,setActive]=useState<LocalOptions|null>(null)
  const [learning,setLearning]=useState(initial==='uno-learn')
  const [round,restart]=useState(0)
  const member=usePlayer()
  const close=()=>t.show(null)
  const back=()=>{setActive(null);setLearning(false);choose(null)}
  function selectMode(mode:Exclude<SetupMode,'friend'>){
    const nextPeople=mode==='cpu'?1:2
    setOptions(normalizeUnoOptions(options.count,nextPeople,options.level))
    choose(mode)
  }

  if(learning)return <TutorialRun sound={sound} blocked={blocked} close={back}/>
  if(active)return <Local key={round} options={active} sound={sound} blocked={blocked}
    home={close} menu={back} again={()=>restart(n=>n+1)}/>

  return <Modal key={setup??'menu'} title={setup==='cpu'?'CPUと対戦':setup==='shared'?'1台で遊ぶ':setup==='room'?'部屋をつくる':'UNO'} close={setup?back:close}>
    <div className="modes uno">
      <UnoArt/>
      {!setup?<Menu t={t} choose={selectMode}/>:<>
        <UnoFields mode={setup} settings={options} change={setOptions} disabled={t.busy}/>
        <button type="button" className="primary" disabled={t.busy} onClick={()=>{
          if(setup==='room')t.createUno(options)
          else setActive({mode:setup,...options})
        }}>
          {setup==='room'?<><Globe size={18}/>部屋をつくる</>:<><Play size={18} fill="currentColor"/>ゲーム開始</>}
        </button>
        <small className="uno-note">{setup==='cpu'&&member?'対戦成績に勝敗・順位・得点が残ります。':setup==='room'?'6桁の番号やQRで招待できます。':'このゲームの結果は保存されません。'}</small>
      </>}
      {t.error&&<p role="alert" className="error">{t.error}</p>}
      <div className="mode-guides">
        {setup&&<button type="button" className="link" onClick={back}><ChevronLeft size={17}/>戻る</button>}
        <button type="button" className="link" disabled={t.busy} onClick={()=>setLearning(true)}><GraduationCap size={20}/>チュートリアル</button>
      </div>
    </div>
  </Modal>
}
