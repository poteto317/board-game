import {Fragment,useLayoutEffect,useState,type ReactNode} from 'react'
import {clearGuestSeats} from '../lib/roomResume'
import {clearGuestPractice} from '../lib/training/cache'
import {changedDaily} from '../lib/training/dailyStore'
import {usePlayer} from './usePlayer'
import type {useTable} from './useTable'

// A guest's in-memory ticket can outlive the player UI, for example while
// watching another room in this tab. Its lifetime follows the document.
export function useGuestLifetime(){
  useLayoutEffect(()=>{
    function restore(event:PageTransitionEvent){
      if(!event.persisted)return
      clearGuestSeats()
      clearGuestPractice()
    }
    // Clear before either screen handles the restoration.
    window.addEventListener('pageshow',restore,true)
    return ()=>window.removeEventListener('pageshow',restore,true)
  },[])
}

// A page in the back/forward cache keeps its entire React tree. Hide even
// top-layer dialogs before suspension and replace the tree before revealing it.
export function GuestSession({children}:{children:ReactNode}){
  const [generation,reset]=useState(0)
  useLayoutEffect(()=>{
    const html=document.documentElement
    delete html.dataset.playerHidden
    function hide(event:PageTransitionEvent){
      if(event.persisted)html.dataset.playerHidden='true'
    }
    function restore(event:PageTransitionEvent){
      if(event.persisted)reset(n=>n+1)
    }
    window.addEventListener('pagehide',hide)
    window.addEventListener('pageshow',restore)
    return ()=>{
      window.removeEventListener('pagehide',hide)
      window.removeEventListener('pageshow',restore)
      delete html.dataset.playerHidden
    }
  },[generation])
  return <Fragment key={generation}>{children}</Fragment>
}

export function useGuestPractice(t:ReturnType<typeof useTable>){
  const guest=!usePlayer()
  const finished=!!(t.pos?.outcome||t.mj.session?.match.done||t.mj.live?.record||t.df.current?.order||t.pk.current?.result)
  const studying=!!t.panel&&['drill','daily','weakness','mj-study','mj-drill','mj-daily'].includes(t.panel)
  useLayoutEffect(()=>{
    if(guest&&!studying&&!finished&&clearGuestPractice())changedDaily()
  },[guest,studying,finished])
}

export function leaveNotice(member:boolean,online:boolean,failed:boolean){
  if(online)return !member?'この画面を閉じるまではホームから部屋に戻れます。再読み込みや終了で席を失います。':
    failed?'部屋の保存に失敗しました。再読み込みや終了で席を失うことがあります。':'部屋は閉じずに残ります。ホームから対戦に戻れます。'
  if(!member)return 'ゲストの対局は保存されません。ホームに戻ると、この対局は再開できません。'
  return failed?'保存できていません。このまま戻ると進行が失われることがあります。':'対戦を中断して、アカウントに保存します。'
}
