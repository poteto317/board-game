import {useLayoutEffect,useRef,type MouseEvent,type PointerEvent,type ReactNode} from 'react'

type Props={turn:number;disabled:boolean;onFire:()=>void;children:ReactNode}
type ButtonEvent=PointerEvent<HTMLButtonElement>

/** A button can be enabled again before a pointer held across a swipe clicks. */
export function ShotButton({turn,disabled,onFire,children}:Props){
  const press=useRef<{id:number;released:boolean}|null>(null)
  useLayoutEffect(()=>{press.current=null},[disabled,turn])

  function down(e:ButtonEvent){
    if(!disabled&&e.isPrimary&&e.button===0&&e.buttons===1)press.current={id:e.pointerId,released:false}
  }
  function up(e:ButtonEvent){
    // WebKit can report a touch as a mouse click with a different pointer ID.
    // Match the two pointer events before the browser synthesizes that click.
    if(press.current?.id===e.pointerId)press.current.released=e.button===0&&e.buttons===0
  }
  function cancel(e:ButtonEvent){
    if(press.current?.id===e.pointerId)press.current=null
  }
  function click(e:MouseEvent<HTMLButtonElement>){
    // Keyboard and accessibility activations have no preceding pointerdown.
    if(e.detail!==0&&!press.current?.released)return
    press.current=null
    if(!disabled)onFire()
  }

  return <button className="primary" disabled={disabled} onPointerDown={down} onPointerUp={up} onPointerCancel={cancel} onClick={click}>
    {children}
  </button>
}
