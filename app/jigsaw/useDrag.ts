import {useCallback,useEffect,useRef,useState,type PointerEvent as ReactPointer,type MouseEvent} from 'react'
import {hit} from '../../lib/jigsaw/board'

type Point={id:number,x:number,y:number}
type Press=Point&{pointer:number,moved:boolean,button:HTMLButtonElement}
type Preview=Point&{target:number,width:number}

export function useDrag(side:number,drop:(piece:number,slot:number)=>void){
  const board=useRef<HTMLDivElement>(null)
  const press=useRef<Press|null>(null)
  const suppressClick=useRef(false)
  const [preview,show]=useState<Preview|null>(null)

  const release=useCallback(()=>{
    const active=press.current
    if(!active)return false
    press.current=null
    suppressClick.current=true
    if(active.button.hasPointerCapture(active.pointer))active.button.releasePointerCapture(active.pointer)
    show(null)
    return true
  },[])

  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&release())e.preventDefault()
    }
    window.addEventListener('blur',release)
    window.addEventListener('resize',release)
    window.addEventListener('keydown',escape)
    document.addEventListener('visibilitychange',release)
    return ()=>{
      window.removeEventListener('blur',release)
      window.removeEventListener('resize',release)
      window.removeEventListener('keydown',escape)
      document.removeEventListener('visibilitychange',release)
    }
  },[release])

  function handlers(id:number,select:()=>void){
    const owns=(e:ReactPointer)=>press.current?.pointer===e.pointerId&&press.current.id===id
    return {
      onPointerDown(e:ReactPointer<HTMLButtonElement>){
        if(press.current||!e.isPrimary||e.button!==0)return
        e.currentTarget.setPointerCapture(e.pointerId)
        suppressClick.current=false
        press.current={id,x:e.clientX,y:e.clientY,pointer:e.pointerId,moved:false,button:e.currentTarget}
      },
      onPointerMove(e:ReactPointer){
        const active=press.current
        if(!active||!owns(e)||!board.current)return
        // Releasing left with another button held only emits pointermove.
        if(e.pointerType==='mouse'&&!(e.buttons&1)){release();return}
        const x=e.clientX,y=e.clientY
        if(!active.moved&&Math.hypot(x-active.x,y-active.y)<4)return
        active.moved=true
        const rect=board.current.getBoundingClientRect()
        show({id,x,y,target:hit(side,rect,x,y),width:Math.max(94,rect.width/side*1.48)})
      },
      onPointerUp(e:ReactPointer){
        if(!owns(e))return
        if(e.button!==0){release();return}
        if(press.current?.moved&&board.current){
          const slot=hit(side,board.current.getBoundingClientRect(),e.clientX,e.clientY)
          release()
          drop(id,slot)
        }else{
          press.current=null
        }
      },
      onLostPointerCapture(e:ReactPointer){if(owns(e))release()},
      onPointerCancel(e:ReactPointer){if(owns(e))release()},
      onClick(e:MouseEvent){
        if(press.current||e.detail>0&&suppressClick.current)return
        select()
      },
      onContextMenu(e:MouseEvent){e.preventDefault()}
    }
  }
  // Capture starts at pointerdown, before movement creates a visible preview.
  function isHolding(){return press.current!==null}
  return {board,preview,release,handlers,isHolding}
}
