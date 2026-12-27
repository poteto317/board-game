import {createContext,useContext,useEffect,useId,useState,type ReactNode} from 'react'
import {Lightbulb,Settings,Volume2,VolumeX} from 'lucide-react'
import {Modal} from './Modal'
import {usePlayer} from './usePlayer'

export const HintsEnabled=createContext(true)
export const useHintsEnabled=()=>useContext(HintsEnabled)

// Dismiss visible help on disable. Whether a problem was solved with help
// is part of its attempt, and is tracked separately by the quiz.
export function useHintDisplay<T>(empty:T){
  const enabled=useHintsEnabled()
  const [hint,set]=useState(empty)
  if(!enabled&&hint!==empty)set(empty)
  return [enabled,enabled?hint:empty,set] as const
}

export function useDeviceSwitch(key:'banbiyori-hints'|'banbiyori-audio'){
  const [enabled,set]=useState(()=>{
    try{return localStorage.getItem(key)!=='off'}catch{return true}
  })
  const [unsaved,warn]=useState(false)
  useEffect(()=>{
    function changed(e:StorageEvent){
      if(e.key!==key&&e.key!==null)return
      try{
        if(e.storageArea!==localStorage)return
        set(localStorage.getItem(key)!=='off')
        warn(false)
      }catch{}
    }
    window.addEventListener('storage',changed)
    return ()=>window.removeEventListener('storage',changed)
  },[key])
  function toggle(){
    set(!enabled)
    try{
      localStorage.setItem(key,enabled?'off':'on')
      warn(false)
    }catch{warn(true)}
  }
  return {enabled,toggle,unsaved}
}

type Option=ReturnType<typeof useDeviceSwitch>
function Switch({label,option,icon,children}:{label:string;option:Option;icon:ReactNode;children:ReactNode}){
  const description=useId()
  return <button type="button" className="setting-row" role="switch" aria-label={label} aria-describedby={description}
    aria-checked={option.enabled} onClick={option.toggle}>
    <span className="setting-icon">{icon}</span>
    <span className="setting-label"><b>{label}</b><small id={description}>{children}</small></span>
    <span className="setting-state" aria-hidden="true">{option.enabled?'ON':'OFF'}<i/></span>
  </button>
}

export function SettingsDialog({hints,sound,close}:{hints:Option;sound:Option;close:()=>void}){
  const player=usePlayer()
  return <Modal title="設定" className="game-settings" icon={<Settings size={22}/>} close={close}>
    <div className="setting-list">
      <Switch label="ヒント" option={hints} icon={<Lightbulb size={22}/>}>
        対局や練習、教材の<wbr/>ヒントボタンを表示
      </Switch>
      <Switch label="効果音" option={sound} icon={sound.enabled?<Volume2 size={22}/>:<VolumeX size={22}/>}>
        石や駒を動かすときに音を鳴らす
      </Switch>
    </div>
    <div className="setting-note">
      <p>麻雀の手牌ガイドはいつでも使えます。</p>
      {hints.unsaved||sound.unsaved?<p role="status">変更を保存できませんでした。この画面を開いている間だけ有効です。</p>:
        <p>設定はこの端末のアプリまたはブラウザで共通です。</p>}
      {!player&&<p>ゲストの対局・練習記録は保存されません。</p>}
    </div>
  </Modal>
}
