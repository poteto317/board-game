import {useEffect} from 'react'

export function useTableClickGuard(){
  // The second tap after closing a dialog can land on a discard OR on
  // the global header outside this component. Track only gestures begun
  // at this table, and stop listening when leaving the game.
  useEffect(()=>{
    let last:{x:number;y:number;time:number;target:Element}|undefined
    function protect(e:MouseEvent){
      if(e.detail===0){last=undefined;return}
      if(!(e.target instanceof Element))return
      const target=e.target.closest('button')??(e.target instanceof HTMLDialogElement?e.target:null)
      if(!target)return
      const x=e.clientX,y=e.clientY,time=performance.now()
      if(last&&time-last.time<420&&Math.hypot(x-last.x,y-last.y)<24&&last.target!==target){
        e.preventDefault();e.stopPropagation();return
      }
      last=target.closest('.mj-table')?{x,y,time,target}:undefined
    }
    document.addEventListener('click',protect,true)
    return ()=>document.removeEventListener('click',protect,true)
  },[])
}
