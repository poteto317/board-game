import {useLayoutEffect,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'
// The history, replay and practice settings can be stacked. Restore body
// scrolling only once when the final dialog closes, in any unmount order.
let openCount=0,previousOverflow=''
export function Modal({title,children,close,className,icon,action}:{action?:ReactNode;title:string,children:ReactNode,close:()=>void,className?:string,icon?:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useLayoutEffect(()=>{
    const el=ref.current!
    if(openCount++===0)previousOverflow=document.body.style.overflow
    if(!el.open)el.showModal()
    document.body.style.overflow='hidden'
    // Close before React removes the dialog so native focus restoration still works.
    return ()=>{el.close();if(--openCount===0)document.body.style.overflow=previousOverflow}
  },[])
  // A nested file input also emits a bubbling cancel event when its picker is dismissed.
  return <dialog ref={ref} className={className} onCancel={e=>{
    if(e.target!==e.currentTarget)return
    e.preventDefault()
    e.stopPropagation()
    close()
  }} onClick={e=>{if(e.target===ref.current)close()}} aria-label={title}>
    <div className="modal-panel">
      <div className="modal-head"><h2>{icon}{title}</h2>{action}<button aria-label="閉じる" className="icon" onClick={close}><X size={21}/></button></div>
      {children}
    </div>
  </dialog>
}
