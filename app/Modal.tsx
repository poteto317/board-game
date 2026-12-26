import {useEffect,useRef,type ReactNode} from 'react'
import {X} from 'lucide-react'
export function Modal({title,children,close,className,icon}:{title:string,children:ReactNode,close:()=>void,className?:string,icon?:ReactNode}){
  const ref=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=ref.current!,previous=document.body.style.overflow
    if(!el.open)el.showModal()
    document.body.style.overflow='hidden'
    return ()=>{el.close();document.body.style.overflow=previous}
  },[])
  return <dialog ref={ref} className={className} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}} aria-label={title}>
    <div className="modal-panel">
      <div className="modal-head"><h2>{icon}{title}</h2><button aria-label="閉じる" className="icon" onClick={close}><X size={21}/></button></div>
      {children}
    </div>
  </dialog>
}
