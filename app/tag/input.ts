import type {Input} from '../../lib/tag/motion.ts'

const gameKeys=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight',
  'Space','ShiftLeft','ShiftRight'])

export function controls(win:Window,stick:HTMLElement,field:HTMLElement,dash:HTMLElement,update:(v:Input)=>void){
  const keys=new Set<string>()
  const off:VoidFunction[]=[]
  let finger:number|null=null,boost:number|null=null
  let x=0,y=0,baseX=0,baseY=0
  function read():Input{
    const held=(a:string,b:string)=>Number(keys.has(a)||keys.has(b))
    const dx=finger===null?held('KeyD','ArrowRight')-held('KeyA','ArrowLeft'):x
    const dy=finger===null?held('KeyS','ArrowDown')-held('KeyW','ArrowUp'):y
    const len=Math.hypot(dx,dy)
    return {x:len?dx/len:0,y:len?dy/len:0,dash:boost!==null||keys.has('Space')||!!held('ShiftLeft','ShiftRight')}
  }
  function clear(){
    finger=boost=null
    x=y=0
    keys.clear()
    update(read())
  }
  function key(e:KeyboardEvent){
    if(!gameKeys.has(e.code))return
    if(e.type==='keyup')keys.delete(e.code)
    else{
      if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.repeat&&!keys.has(e.code))return
      const tag=(e.target as HTMLElement)?.tagName
      if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA')return
      if(tag==='BUTTON'&&e.code==='Space'&&e.target!==dash&&!keys.size&&finger===null)return
      keys.add(e.code)
    }
    e.preventDefault()
    update(read())
  }
  function steer(e:PointerEvent){
    if(finger!==e.pointerId)return
    x=e.clientX-baseX
    y=e.clientY-baseY
    if(Math.hypot(x,y)<5)x=y=0
    e.preventDefault()
    update(read())
  }
  function down(e:PointerEvent){
    if(e.button!==0)return
    const target=e.currentTarget as HTMLElement
    e.preventDefault()
    if(target===dash){
      if(boost!==null)return
      boost=e.pointerId
    }else{
      if(finger!==null)return
      finger=e.pointerId
      const rect=stick.getBoundingClientRect()
      baseX=target===field?e.clientX:rect.left+rect.width/2
      baseY=target===field?e.clientY:rect.top+rect.height/2
      steer(e)
    }
    // Synthetic accessibility events may not have a native pointer.
    try{target.setPointerCapture(e.pointerId)}catch{}
    update(read())
  }
  function up(e:PointerEvent){
    if(e.pointerId===finger){
      finger=null
      x=y=0
    }else if(e.pointerId===boost)boost=null
    else return
    update(read())
  }
  function listen<T extends Event>(el:EventTarget,event:string,fn:(e:T)=>void){
    el.addEventListener(event,fn as EventListener,{passive:false})
    off.push(()=>el.removeEventListener(event,fn as EventListener))
  }
  for(const el of [stick,field,dash]){
    listen(el,'pointerdown',down)
    listen(el,'lostpointercapture',up)
  }
  listen(win,'pointermove',steer)
  for(const name of ['pointerup','pointercancel'])listen(win,name,up)
  for(const name of ['keydown','keyup'])listen(win,name,key)
  for(const name of ['blur','resize','orientationchange','pagehide'])listen(win,name,clear)
  if(win.document)listen(win.document,'visibilitychange',clear)
  return {read,clear,dispose(){for(const remove of off)remove();clear()}}
}
