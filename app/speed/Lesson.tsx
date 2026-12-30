import {useState} from 'react'
import {ChevronLeft,ChevronRight,GraduationCap} from 'lucide-react'
import type {Side} from '../../lib/common'
import {advance,place,visible,type Match,type Play} from '../../lib/speed/match'
import type {GameSound} from '../hockey/useRink'
import {Modal} from '../Modal'
import {Field} from './Field'

const steps=[
  {title:'前後の数字を置こう',hand:[5,17,37,41],piles:[0,28],
    prompt:'下の ♥4 を選び、左の ♠3 をタップ。ドラッグでも置けます。',
    after:'3には2か4が置けます。置いたところに山から1枚補充されます。'},
  {title:'Kの次はA',hand:[45,5,21,33],piles:[40,12],
    prompt:'♥A を左の ♠K へ。マークも赤・黒の色も関係ありません。',
    after:'数字は輪のようにつながっています。K ⇄ A ⇄ 2 の両方向で置けます。'},
  {title:'置き先も自分で選ぼう',hand:[49,13,17,33],piles:[44,24],
    prompt:'♥2 が置ける台を探そう。間違えても札は減りません。',
    after:'Aの隣に2を置けました。相手が先に台を変えたら選び直そう。'},
  {title:'出せないときは「せーの」',hand:[17,37,null,null],piles:[0,28],
    prompt:'2人とも出せず、あなたの山も空。好きな札を選んで左の台に置こう。',
    after:'山があれば自動でめくります。赤は左、黒は右。先に残り0枚にした人の勝ち！'}
]

function example(i:number):Match{
  const stuck=i===3,{hand,piles}=steps[i]
  return {
    hands:[hand.slice(),stuck?[40,36,null,null]:[7,16,32,43]],
    piles:[piles[0],piles[1]],packs:stuck?[[],[]]:[[25],[20]],stock:stuck?[0,0]:[1,1],
    phase:stuck?1:0,winner:null,ready:[false,stuck],flipAt:null,stuck,reserved:[null,stuck?0:null]
  }
}

export function Lesson({sound,blocked,back}:{sound:GameSound;blocked:boolean;back:()=>void}){
  const [index,set]=useState(0)
  const [done,finish]=useState(false)
  const [board,show]=useState(()=>visible(example(0)))
  const current=steps[index],last=index===steps.length-1
  function go(n:number){
    set(n)
    show(visible(example(n)))
    finish(false)
  }
  function onPlay(s:Side,p:Play){
    const m=example(index)
    const error=place(m,s,p,0)
    if(!error){
      if(last)advance(m,1000)
      show(visible(m))
      finish(true)
    }
    return error
  }
  return <Modal title="スピードの遊び方" icon={<GraduationCap/>} className="sp-game sp-lesson" close={back}>
    <div className="sp-desk">
      <div className="sp-instructions">
        <h3><span>{index+1} / 4</span>{current.title}</h3>
        <p role="status">{done?current.after:current.prompt}</p>
      </div>
      <Field key={index} seat={0} board={board} lesson sound={sound} disabled={blocked||done} onPlay={onPlay}/>
      <div className="sp-advance">
        <button onClick={()=>index?go(index-1):back()}><ChevronLeft/>戻る</button>
        <button className="primary" disabled={!done} onClick={()=>last?back():go(index+1)}>
          {last?'練習を終える':'次へ'}<ChevronRight/>
        </button>
      </div>
    </div>
  </Modal>
}
