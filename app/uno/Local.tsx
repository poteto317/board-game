import {useState} from 'react'
import {Layers,Lock} from 'lucide-react'
import {levelNames} from '../../lib/cpu/level'
import {Modal} from '../Modal'
import type {GameSound} from '../sound'
import {Arena,type Overlay} from './Arena'
import {Summary} from './Summary'
import {RecordStatus} from './RecordStatus'
import {ExitConfirm} from './Rules'
import {useLocal,type LocalOptions} from './useLocal'

type Props={options:LocalOptions;sound:GameSound;blocked:boolean;home:()=>void;menu:()=>void;again:()=>void}

export function Local({options,sound,blocked,home,menu,again}:Props){
  const [dialog,show]=useState<Overlay>(null)
  const local=useLocal(options,blocked||!!dialog)
  const {view:v,names,shared,botTurn,curtain,saved}=local
  const subtitle=shared?'1台で '+options.count+'人':'CPU '+levelNames[options.level]
  const over=!!v.order
  const title=v.draw?'引き分け！':shared?names[v.winner!]+'の勝ち！':v.winner===0?'あなたの勝ち！':'CPUの勝ち'

  // Do not mount any hand DOM nodes while handing the device to the next player,
  // even when an exit or help dialog is opened on top of the curtain.
  if(curtain){
    const dismiss=()=>show(null)
    return <>
      <Modal title="UNO" className="uno-dialog" icon={<Layers size={21}/>} close={()=>show('exit')}>
        <section className="uno-curtain">
          <Lock size={34} aria-hidden="true"/>
          <h3>{names[v.turn]}の番です</h3>
          <p>次の人に端末を渡してから押してください。</p>
          <button type="button" className="primary" onClick={local.openHand}>手札を見る</button>
        </section>
      </Modal>
      {dialog==='exit'&&<ExitConfirm close={dismiss} leave={home}/>}
    </>
  }

  return <Arena view={v} names={names} subtitle={subtitle} sound={sound}
    locked={blocked||!!dialog||botTurn||over} dialog={dialog} show={show} leave={home} act={local.act}>
    {over&&<Summary title={title} detail={v.draw?'全員パスで同点です':'ゲーム終了'}
      view={v} names={names} again={again} menu={menu} home={home}>
      {saved&&<RecordStatus row={saved}/>}
    </Summary>}
  </Arena>
}
