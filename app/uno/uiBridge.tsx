import './uno.css'
import type {ReactNode} from 'react'
import {ChevronRight,Play} from 'lucide-react'
import type {Options as UnoOptions} from '../../lib/uno/room'
import type {UnoResult} from '../../lib/uno/result'
import type {RoomKind} from '../../lib/roomKinds'
import type {GameSound} from '../sound'
import type {Table} from '../useFriends'
import type {Panel} from '../useTable'
import {UnoArt} from './Art'
import {UnoPast} from './History'
import {UnoFields} from './Setup'
import {Uno,type UnoPanel} from './Uno'

export {UnoCard} from './Art'
export {Online as UnoOnline} from './Online'

export const unoRecordHelpSuffix = 'UNOはCPU戦とオンライン対戦の勝敗・順位・獲得点を保存します。'
export const unoRecordNote = 'UNOはCPU戦とオンライン対戦の勝敗・順位・獲得点を記録します。'
export const unoFriendExitPrompt = 'フレンド一覧を開くとUNOを終了します。'
export const unoResultLabel = 'UNO'
// The sixteenth filter button needs a wider grid.
export const unoResultsGridClass = 'grid-16'

export function renderUnoArt(kind:RoomKind):ReactNode{
  return kind==='uno'?<UnoArt/>:null
}

export function renderUnoPast(record:UnoResult,key:string):ReactNode{
  return <UnoPast key={key} r={record}/>
}

export function UnoHelpSection(){
  return <>
    <h3>UNOの遊び方</h3>
    <p>手札を最初に0枚にした人の勝ちです。現在の色か、場の札と同じ数字・記号を出せます。ワイルドはいつでも出せて色を選べ、ワイルドドロー4は手札に現在の色の札が無いときだけ出せます。</p>
    <p>2人戦（残り2人を含む）のリバースはスキップと同じ扱いで、ドローカードの重ね出しはありません。残り1枚になるときは「UNO!」をオンにして出してください。忘れると次の人に指摘されて2枚引かされます。2〜4人でCPU戦・1台交代・オンライン対戦ができます。</p>
  </>
}

export function UnoSoloEntry({open}:{open:()=>void}){
  return <button className="solo-game uno" onClick={open}>
    <UnoArt/><b>UNO</b><Play size={18} fill="currentColor"/>
  </button>
}

export function UnoTutorialCourse({open}:{open:()=>void}){
  return <button data-course="uno" className="tutorial-course uno" onClick={open}>
    <UnoArt/>
    <span className="tutorial-course-label"><b>UNO</b><small>色と数字・ワイルド・UNO宣言</small></span>
    <ChevronRight size={20}/>
  </button>
}

export function UnoFriendFields({selected,disabled,settings,change}:{
  selected?:RoomKind;disabled:boolean;settings:UnoOptions;change:(next:UnoOptions)=>void
}){
  if(selected!=='uno')return null
  return <UnoFields disabled={disabled} mode="friend" settings={settings} change={change}/>
}

export function isUnoPanelName(panel:unknown):panel is UnoPanel{
  return panel==='uno'||panel==='uno-cpu'||panel==='uno-learn'
}

export function UnoPanelView({panel,t,sound,blocked}:{
  panel:Panel;t:Table;sound:GameSound;blocked:boolean
}){
  if(!isUnoPanelName(panel))return null
  return <Uno initial={panel} t={t} sound={sound} blocked={blocked}/>
}
