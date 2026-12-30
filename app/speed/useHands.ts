import {useCallback,useEffect,useLayoutEffect,useRef,useState,type PointerEvent as Press,type KeyboardEvent as KeyPress} from 'react'
import type {Side} from '../../lib/common'
import {check,type Board,type Fault,type Play,type Pair} from '../../lib/speed/match'
import {target,pick,shortcut,type PickCard} from './input'
import type {GameSound} from '../hockey/useRink'

type Drag={seat:Side;p:PickCard;pile?:Side;node:HTMLElement;x:number;y:number;ghost?:SVGSVGElement}
type Choices=Pair<PickCard|null>
type OnPlay=(seat:Side,move:Play)=>Fault|null
const notes:Record<Fault,string>={
  side:'自分の台を選んでね',stale:'台が変わったよ。選び直そう',
  number:'数字がつながらないよ',wait:'少し待ってね',invalid:'もう一度選んでね'
}

export function useHands(b:Board,seat:Side,duo:boolean,disabled:boolean,sound:GameSound,onPlay:OnPlay){
  const held=useRef(new Map<number,Drag>())
  const [choices,setChoices]=useState<Choices>([null,null])
  const [notice,setNotices]=useState<Pair<string>>(['',''])
  const timers=useRef<Pair<ReturnType<typeof setTimeout>|null>>([null,null])

  const reset=useCallback(()=>{
    for(const d of held.current.values())d.ghost?.remove()
    held.current.clear()
    for(const t of timers.current)if(t!==null)clearTimeout(t)
  },[])
  useLayoutEffect(()=>{
    const cancel=()=>{reset();setChoices([null,null]);setNotices(['',''])}
    cancel()
    window.addEventListener('blur',cancel)
    document.addEventListener('visibilitychange',cancel)
    return ()=>{
      reset()
      window.removeEventListener('blur',cancel)
      document.removeEventListener('visibilitychange',cancel)
    }
  },[b.phase,disabled,reset])

  function update(s:Side,p:PickCard|null){
    setChoices(old=>s===0?[p,old[1]]:[old[0],p])
    setNotices(old=>s===0?['',old[1]]:[old[0],''])
  }

  function commit(s:Side,p:PickCard,pile:Side){
    update(s,null)
    const move=target(p,pile)
    const fault=check(b,s,move)??onPlay(s,move)
    if(fault){
      setNotices(old=>s===0?[notes[fault],old[1]]:[old[0],notes[fault]])
      const t=timers.current[s]
      if(t!==null)clearTimeout(t)
      timers.current[s]=setTimeout(()=>setNotices(old=>s===0?['',old[1]]:[old[0],'']),1150)
    }
    if(sound.enabled)sound.tap(!!fault,fault?0.025:0.05)
  }

  function busy(s:Side){
    return disabled||b.winner!==null||b.ready[s]||Array.from(held.current.values()).some(d=>d.seat===s)
  }

  function select(s:Side,slot:number){
    const p=pick(b,s,slot)
    if(!p)return
    update(s,choices[s]?.card===p.card?null:p)
    if(sound.enabled)sound.tap(false,0.018)
  }

  function press(s:Side,slot?:number,pile?:Side){
    if(busy(s))return
    const p=choices[s]
    if(slot!==undefined)select(s,slot)
    else if(p&&pile!==undefined)commit(s,p,pile)
  }

  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(disabled||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||
        (e.target instanceof HTMLElement&&e.target.closest('input,textarea,select,[contenteditable=true]')))return
      const k=shortcut(e.key,duo,seat)
      if(!k)return
      e.preventDefault()
      if(!e.repeat)press(k.seat,k.slot,k.pile)
    }
    window.addEventListener('keydown',key)
    return ()=>window.removeEventListener('keydown',key)
  })

  function release(id:number){
    const d=held.current.get(id)
    d?.ghost?.remove()
    held.current.delete(id)
    return d
  }

  function move(e:Press<HTMLButtonElement>){
    const d=held.current.get(e.pointerId)
    if(!d)return
    if(e.buttons!==1){release(e.pointerId);return}
    if(d.pile!==undefined||Math.hypot(e.clientX-d.x,e.clientY-d.y)<7&&!d.ghost)return
    if(!d.ghost){
      const ghost=d.node.querySelector<SVGSVGElement>('.sp-paper')?.cloneNode(true) as SVGSVGElement|undefined
      if(!ghost)return
      ghost.classList.add('sp-ghost')
      ghost.style.width=d.node.getBoundingClientRect().width+'px'
      ghost.style.position='fixed'
      d.node.closest<HTMLElement>('.sp-field')?.appendChild(ghost)
      d.ghost=ghost
    }
    d.ghost.style.left=e.clientX+'px'
    d.ghost.style.top=e.clientY+'px'
  }

  function end(e:Press<HTMLButtonElement>){
    const d=release(e.pointerId)
    if(!d||disabled||e.button!==0||e.buttons!==0||d.p.phase!==b.phase)return
    const hit=document.elementFromPoint(e.clientX,e.clientY)
    const pile=hit?.closest<HTMLElement>('[data-pile]')
    const id=pile?.dataset.pile
    if(pile&&d.node.closest('.sp-field')?.contains(pile)&&(id==='0'||id==='1')){
      const dest=id==='0'?0:1
      if(d.pile===undefined||d.pile===dest&&d.node.contains(hit))commit(d.seat,d.p,dest)
    }else if(d.pile===undefined&&hit&&d.node.contains(hit)&&!d.ghost){
      if(choices[d.seat]?.card===d.p.card)update(d.seat,null)
      else update(d.seat,d.p)
      if(sound.enabled)sound.tap(false,0.018)
    }else update(d.seat,null)
  }

  function bind(s:Side,slot?:number,pile?:Side){
    return {
      // The slot keeps focus after a play. Native Enter repeats must
      // never select its replacement card without another key press.
      onKeyDown(e:KeyPress<HTMLButtonElement>){
        if(e.repeat&&e.key==='Enter')e.preventDefault()
      },
      onPointerDown(e:Press<HTMLButtonElement>){
        if(e.button!==0||e.buttons!==1||busy(s))return
        const p=slot===undefined?choices[s]:pick(b,s,slot)
        if(!p)return
        e.currentTarget.setPointerCapture(e.pointerId)
        held.current.set(e.pointerId,{seat:s,p,pile,node:e.currentTarget,x:e.clientX,y:e.clientY})
      },
      onPointerMove:move,onPointerUp:end,
      onPointerCancel:(e:Press)=>{release(e.pointerId)},
      onLostPointerCapture:(e:Press)=>{release(e.pointerId)},
      onClick:(e:{detail:number})=>{if(e.detail===0)press(s,slot,pile)}
    }
  }
  return {choices,notice,bind}
}
