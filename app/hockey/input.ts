import {logical,type Controls} from '../../lib/hockey/controls'
import {H,W} from '../../lib/hockey/physics'
import {border} from './rink'

export function bindInput(el:HTMLCanvasElement,input:Controls,wide:()=>boolean,active:()=>boolean){
  const owners=new Set<number>()
  let mouse:number|undefined,chord=false
  function point(e:PointerEvent){
    const b=el.getBoundingClientRect(),turn=wide()
    const x=(e.clientX-b.left)/b.width,y=(e.clientY-b.top)/b.height
    const unit=(n:number,size:number)=>(n*(size+2*border)-border)/size
    return logical(unit(x,turn?H:W),unit(y,turn?W:H),turn)
  }
  function start(e:PointerEvent){
    if(!active()||!input.start(e.pointerId,point(e),e.pointerType,e.button))return
    e.preventDefault()
    el.focus({preventScroll:true})
    owners.add(e.pointerId)
    if(e.pointerType==='mouse'){mouse=e.pointerId;chord=false}
    if(el.isConnected&&e.isTrusted)el.setPointerCapture(e.pointerId)
  }
  function forget(id:number){
    owners.delete(id)
    if(mouse===id){mouse=undefined;chord=false}
  }
  function move(e:PointerEvent){
    if(!active()||!owners.has(e.pointerId))return
    if(mouse===e.pointerId&&(e.buttons&2))chord=true
    if(!input.move(e.pointerId,point(e),e.buttons))forget(e.pointerId)
  }
  function context(e:MouseEvent){
    if(mouse===undefined)return
    chord=true
    e.preventDefault()
  }
  function end(e:PointerEvent){
    if(!owners.has(e.pointerId))return
    // A secondary click may drop capture while the primary drag is live.
    // Only that case and ordinary releases have meaningful button state.
    const fromMenu=e.type==='lostpointercapture'&&chord&&mouse===e.pointerId
    const buttons=e.type==='pointerup'||fromMenu?e.buttons:0
    if(!input.release(e.pointerId,buttons))forget(e.pointerId)
  }
  function key(e:KeyboardEvent){
    if(!active())return
    const modified=e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey
    if(e.type==='keyup'){
      if(input.key(e.code,false)&&!modified)e.preventDefault()
    }else if(!modified&&!e.repeat&&input.key(e.code,true))e.preventDefault()
  }
  function clear(){
    mouse=undefined;chord=false
    input.clear()
    for(const id of owners)if(el.hasPointerCapture(id))el.releasePointerCapture(id)
    owners.clear()
  }
  el.addEventListener('pointerdown',start)
  el.addEventListener('contextmenu',context)
  window.addEventListener('pointermove',move,true)
  window.addEventListener('pointerup',end,true)
  window.addEventListener('pointercancel',end,true)
  el.addEventListener('lostpointercapture',end)
  el.addEventListener('keydown',key)
  el.addEventListener('keyup',key)
  el.addEventListener('blur',clear)
  return {clear,dispose(){
    clear()
    el.removeEventListener('pointerdown',start)
    el.removeEventListener('contextmenu',context)
    window.removeEventListener('pointermove',move,true)
    window.removeEventListener('pointerup',end,true)
    window.removeEventListener('pointercancel',end,true)
    el.removeEventListener('lostpointercapture',end)
    el.removeEventListener('keydown',key)
    el.removeEventListener('keyup',key)
    el.removeEventListener('blur',clear)
  }}
}
