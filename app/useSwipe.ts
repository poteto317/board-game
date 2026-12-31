import {useCallback,useLayoutEffect,useRef,useState,type MouseEvent as ReactMouseEvent,type PointerEvent} from 'react'
import type {Stroke} from './swipe'

type Event=PointerEvent<SVGSVGElement>
type Contact<A>={
  id:number
  pointerType:Event['pointerType']
  svg:SVGSVGElement
  sample:(event:Event)=>Stroke
  read:(stroke:Stroke)=>A
}

// Chrome can consume the next button tap to stop a fast fling, even on a
// touch-action:none surface. Only block native motion during an owned swipe.
function preventFling(event:TouchEvent){
  if(event.cancelable)event.preventDefault()
}

function sampler(e:Event){
  const svg=e.currentTarget,box=svg.viewBox.baseVal,matrix=svg.getScreenCTM()
  if(!matrix||!matrix.a||!matrix.d)return null
  const inverse=matrix.inverse(),x=e.clientX,y=e.clientY
  const from=new DOMPoint(x,y).matrixTransform(inverse)
  if(from.x<box.x||from.y<box.y||from.x>box.x+box.width||from.y>box.y+box.height)return null
  const span=Math.max(box.width*matrix.a,box.height*matrix.d)
  let tap=true
  return (event:Event):Stroke=>{
    const dx=event.clientX-x,dy=event.clientY-y
    // A swipe returned to its origin must never be mistaken for a tap.
    if(Math.hypot(dx,dy)>=8)tap=false
    const to=new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse)
    return {dx,dy,span,from:{x:from.x,y:from.y},to:{x:to.x,y:to.y},tap}
  }
}

/** Keep the aim at press time, including when a poll re-renders the same turn. */
export function useSwipe<A>(active:boolean,turn:number,read:(stroke:Stroke)=>A,commit:(action:A)=>void){
  const contact=useRef<Contact<A>|null>(null)
  const [preview,setPreview]=useState<{action:A|null}|null>(null)

  const cancel=useCallback(()=>{
    const held=contact.current
    if(!held)return
    contact.current=null
    setPreview(null)
    if(held.pointerType==='touch')held.svg.removeEventListener('touchmove',preventFling)
    if(held.svg.hasPointerCapture(held.id))held.svg.releasePointerCapture(held.id)
  },[])

  useLayoutEffect(()=>{
    if(!active)return
    function escape(e:KeyboardEvent){
      if(e.key==='Escape'&&contact.current){
        e.preventDefault()
        cancel()
      }
    }
    // A second mouse button can arrive as mousedown without another pointerdown.
    function chord(e:MouseEvent){
      if(e.buttons!==1&&contact.current?.pointerType==='mouse')cancel()
    }
    window.addEventListener('keydown',escape,true)
    window.addEventListener('mousedown',chord,true)
    window.addEventListener('blur',cancel)
    window.addEventListener('resize',cancel)
    document.addEventListener('visibilitychange',cancel)
    return ()=>{
      window.removeEventListener('keydown',escape,true)
      window.removeEventListener('mousedown',chord,true)
      window.removeEventListener('blur',cancel)
      window.removeEventListener('resize',cancel)
      document.removeEventListener('visibilitychange',cancel)
      cancel()
    }
  },[active,turn,cancel])

  function down(e:Event){
    if(!active||contact.current||document.hidden||!e.isPrimary||e.button!==0||e.buttons!==1)return
    const sample=sampler(e)
    if(!sample)return
    const svg=e.currentTarget
    svg.setPointerCapture(e.pointerId)
    if(e.pointerType==='touch')svg.addEventListener('touchmove',preventFling,{passive:false})
    contact.current={svg,id:e.pointerId,pointerType:e.pointerType,sample,read}
    svg.focus({preventScroll:true})
    setPreview({action:null})
  }

  function move(e:Event){
    const held=contact.current
    if(!held||held.id!==e.pointerId)return
    if(e.buttons!==1)return cancel()
    const stroke=held.sample(e)
    setPreview({action:stroke.tap?null:held.read(stroke)})
  }

  function up(e:Event){
    const held=contact.current
    if(!held||held.id!==e.pointerId)return
    cancel()
    if(active&&!document.hidden&&e.button===0&&!e.buttons)commit(held.read(held.sample(e)))
  }

  function lost(e:Event){
    if(e.pointerId===contact.current?.id)cancel()
  }
  return {
    holding:preview!==null,action:preview?.action,
    events:{onContextMenu:(e:ReactMouseEvent)=>e.preventDefault(),onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:lost,onLostPointerCapture:lost}
  }
}

export type SwipeEvents=ReturnType<typeof useSwipe>['events']
