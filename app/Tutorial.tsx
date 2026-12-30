import {useEffect,useRef,useState} from 'react'
import {ArrowRight,Check,ChevronLeft,ChevronRight,GraduationCap,List,Medal,Play,RotateCcw} from 'lucide-react'
import {allGames,titles,type GameKind} from '../lib/game'
import {PokerLesson} from './poker/Lessons'
import {DaifugoLesson} from './daifugo/Lessons'
import {MahjongLesson} from './mahjong/Lessons'
import {allCourses as courses} from '../lib/tutorial/courses'
import {firstOpen,toSummary} from '../lib/tutorial/progress'
import {completeLesson,progressConflict,readDone} from '../lib/tutorial/storage'
import {UnoArt} from './uno/Art'
import {BowlingArt} from './bowling/Art'
import {BilliardsArt} from './billiards/Art'
import {MemoryArt} from './memory/Art'
import {SpeedArt} from './speed/Art'
import {TagArt} from './tag/Art'
import {HockeyArt} from './hockey/Art'
import {Art} from './Pieces'
import {Modal} from './Modal'
import {usePlayer} from './usePlayer'
import {TutorialLesson} from './TutorialLesson'

type Progress=Record<GameKind,string[]>
type Page=number|'index'|'summary'
const intro:Record<GameKind,string>={
  reversi:'石をはさんで裏返す',
  gomoku:'相手を止めて5つ並べる',
  chess:'駒の動きからチェックメイトまで',
  shogi:'駒の向きから成り、持ち駒、詰みまで',
  poker:'2つの遊び方、ベット、役と取り分',
  daifugo:'札の強さ、出し方、革命と反則上がり',
  mahjong:'牌の読み方から、役・守り・点数まで',
  go:'9路盤で石の取り方から得点計算まで'
}

function Meter({kind,count}:{kind:GameKind;count:number}){
  const total=courses[kind].length
  return <span className="tutorial-meter">
    <progress aria-label={titles[kind]+'の進み具合'} value={count} max={total}/>
    <span>{count===total?<><Check size={15}/>完了</>:count+' / '+total+'問'}</span>
  </span>
}

function Courses({all,choose,hockey,tag,speed,memory,billiards,bowling,uno}:{all:Progress;uno:()=>void;bowling:()=>void;billiards:()=>void;memory:()=>void;speed:()=>void;tag:()=>void;hockey:()=>void;choose:(kind:GameKind)=>void}){
  return <div className="tutorial-courses">
    <p>ゲームを選んで、盤を動かしながら遊び方を覚えよう。</p>
    {allGames.map(kind=><button key={kind} data-course={kind} className="tutorial-course" onClick={()=>choose(kind)}>
      <Art kind={kind}/>
      <span className="tutorial-course-label">
        <b>{titles[kind]}</b><small>{intro[kind]}</small>
        <Meter kind={kind} count={all[kind].length}/>
      </span>
      <ChevronRight size={20}/>
    </button>)}
    <button data-course="uno" className="tutorial-course uno" onClick={uno}>
      <UnoArt/>
      <span className="tutorial-course-label"><b>UNO</b><small>色と数字・ワイルド・UNO宣言</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="bowling" className="tutorial-course bowling" onClick={bowling}>
      <BowlingArt/>
      <span className="tutorial-course-label"><b>ボウリング</b><small>ねらう・曲げる・投げる</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="billiards" className="tutorial-course billiards" onClick={billiards}>
      <BilliardsArt/>
      <span className="tutorial-course-label"><b>ビリヤード</b><small>ねらう・強さを決める・打つ</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="memory" className="tutorial-course memory" onClick={memory}>
      <MemoryArt/>
      <span className="tutorial-course-label"><b>神経衰弱</b><small>めくる・場所を覚える・ペアを作る</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="speed" className="tutorial-course speed" onClick={speed}>
      <SpeedArt/>
      <span className="tutorial-course-label"><b>スピード</b><small>札を選ぶ・台に置く・せーの</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="tag" className="tutorial-course tag" onClick={tag}>
      <TagArt/>
      <span className="tutorial-course-label"><b>鬼ごっこ</b><small>走る・タッチ・罠を避ける</small></span>
      <ChevronRight size={20}/>
    </button>
    <button data-course="hockey" className="tutorial-course hockey" onClick={hockey}>
      <HockeyArt/>
      <span className="tutorial-course-label"><b>エアホッケー</b><small>動かす・打つ・ゴールを決める</small></span>
      <ChevronRight size={20}/>
    </button>
  </div>
}

function Index({kind,done,go}:{kind:GameKind;done:string[];go:(i:number)=>void}){
  const lessons=courses[kind],start=firstOpen(lessons,done)
  const chapters=[...new Set(lessons.map(l=>l.chapter))]
  return <div className="tutorial-index">
    <div className="tutorial-banner">
      <Art kind={kind}/>
      <div><h3>{titles[kind]}</h3><p>{intro[kind]}</p><Meter kind={kind} count={done.length}/></div>
    </div>
    <button className="tutorial-start primary" onClick={()=>go(Math.max(0,start))}>
      {start<0?<><RotateCcw size={18}/>最初から復習する</>:<><Play size={17} fill="currentColor"/>
        {kind==='mahjong'?(done.length?'続きから学ぶ':'はじめから学ぶ'):done.length?'続きから学ぶ（'+(start+1)+'問目）':'最初から始める'}</>}
    </button>
    <p className="tutorial-index-note">好きな問題から選べます。練習用の例図で、成績には残りません。</p>
    {chapters.map((chapter,order)=><section key={chapter}>
      <h3>第{order+1}章　{chapter}</h3>
      {lessons.map((l,i)=>l.chapter===chapter&&<button key={l.id} data-lesson={l.id} onClick={()=>go(i)}
        className={'tutorial-row'+(done.includes(l.id)?' finished':'')}>
        <span className="tutorial-number">{done.includes(l.id)?<Check aria-label="完了" size={17}/>:i+1}</span>
        <span>{l.title}</span><ChevronRight size={17}/>
      </button>)}
    </section>)}
  </div>
}

function Summary({kind,count,start,go,play}:{kind:GameKind;count:number;start:number;go:(page:Page)=>void;play:()=>void}){
  return <div className={'tutorial-summary'+(kind==='mahjong'?' mj-complete':'')}>
    <Medal size={60} strokeWidth={1.6}/>
    <h3>{start<0?titles[kind]+'の全問クリア！':'ここまでの振り返り'}</h3>
    <p>{courses[kind].length}問中、{count}問を学びました。</p>
    {start<0?<button className="tutorial-play primary" onClick={play}>{titles[kind]}の対戦方法を選ぶ<ArrowRight size={18}/></button>:
      <button className="primary" onClick={()=>go(start)}>残りの問題へ<ArrowRight size={18}/></button>}
    <button className="link" onClick={()=>go('index')}><List size={19}/>目次に戻る</button>
  </div>
}

function SyncNotice({kind,temporary}:{kind?:GameKind;temporary:boolean}){
  const sync=usePlayer()?.sync
  if(!sync&&!kind)return <p className="tutorial-sync">ゲストの進み具合はチュートリアルを閉じると消えます。</p>
  const message=kind&&progressConflict(kind)?'別の画面の記録と重なり、このゲームの進み具合を保存できませんでした。':
    temporary?'進み具合を保存できません。この画面では続けられます。':
    sync==='conflict'?'別の画面で更新された記録があります。古い内容は上書きしていません。':
    sync==='retry'?'同期できませんでした。自動で再試行します。':''
  return message?<p className="tutorial-sync" role="status">{message}</p>:null
}

function loadProgress(){
  return Object.fromEntries(allGames.map(kind=>[kind,readDone(kind)])) as Progress
}

type Props={uno:()=>void;bowling:()=>void;billiards:()=>void;memory:()=>void;speed:()=>void;tag:()=>void;hockey:()=>void;initialKind?:GameKind;close:()=>void;open:(kind:GameKind)=>void}
export function Tutorial({initialKind,close,open,hockey,tag,speed,memory,billiards,bowling,uno}:Props){
  const [kind,select]=useState(initialKind)
  const [all,update]=useState(loadProgress)
  const [page,setPage]=useState<Page>('index')
  const [attempt,retry]=useState(0)
  const [next,setNext]=useState<Page>()
  const [failed,setFailed]=useState<GameKind[]>([])
  const content=useRef<HTMLDivElement>(null)
  const atStep=typeof page==='number'
  const lessons=kind?courses[kind]:[]
  const done=kind?all[kind]:[]
  const title=kind&&atStep?titles[kind]+'　'+(page+1)+' / '+lessons.length:'チュートリアル'

  useEffect(()=>{
    const el=content.current
    if(!el)return
    const dialog=el.closest('dialog')
    if(dialog)dialog.scrollTop=0
    el.focus({preventScroll:true})
  },[kind,page,attempt])
  useEffect(()=>{
    if(next===undefined)return
    const nav=content.current?.querySelector('.tutorial-nav')
    if(nav)nav.scrollIntoView({block:'nearest'})
  },[next])
  function go(to:Page){
    setNext(undefined)
    setPage(to)
    retry(n=>n+1)
  }
  function complete(){
    if(!kind||!atStep||next!==undefined)return
    const id=lessons[page].id
    const {before,after,saved}=completeLesson(kind,done,id)
    setNext(toSummary(lessons,before,page)?'summary':page+1)
    update({...all,[kind]:after})
    setFailed(list=>saved?list.filter(k=>k!==kind):[...new Set([...list,kind])])
  }
  const back=kind&&(atStep?<button className="link" onClick={()=>go('index')}><List size={18}/>目次</button>:
    page==='index'?<button className="link" onClick={()=>select(undefined)}><ChevronLeft size={17}/>一覧</button>:null)
  return <Modal className={'tutorial'+(atStep&&kind!=='mahjong'&&kind!=='daifugo'&&kind!=='poker'?' learning':'')} title={title} icon={<GraduationCap size={24}/>} close={close} action={back}>
    <div ref={content} className="tutorial-content" tabIndex={-1} role="group"
      aria-label={atStep?lessons[page].title:kind?titles[kind]+'のチュートリアル':'ゲームの一覧'}>
      <SyncNotice kind={kind} temporary={!!kind&&failed.includes(kind)}/>
      {!kind?<Courses uno={uno} bowling={bowling} billiards={billiards} memory={memory} speed={speed} tag={tag} all={all} choose={select} hockey={hockey}/>:
        page==='index'?<Index kind={kind} done={done} go={go}/>:
        page==='summary'?<Summary kind={kind} count={done.length} start={firstOpen(lessons,done)} go={go} play={()=>open(kind)}/>:
        <>
          {kind==='poker'?<PokerLesson key={attempt} lesson={courses.poker[page]} solved={complete}/>:
            kind==='daifugo'?<DaifugoLesson key={attempt} lesson={courses.daifugo[page]} solved={complete}/>:
            kind==='mahjong'?<MahjongLesson key={attempt} lesson={courses.mahjong[page]} solved={complete}/>:
            <TutorialLesson key={attempt} lesson={courses[kind][page]} solved={complete}/>}
          <div className="tutorial-nav">
            <button className="link" onClick={()=>go(page===0?'index':page-1)}><ChevronLeft size={18}/>{page===0?'目次へ':'前へ'}</button>
            <button className="link" onClick={()=>go(page)}><RotateCcw size={16}/>やり直す</button>
            <button className="tutorial-next primary" disabled={next===undefined} onClick={()=>next!==undefined&&go(next)}>
              {next==='summary'?'まとめへ':kind==='mahjong'?'次の問題':'次へ'}<ArrowRight size={18}/>
            </button>
          </div>
        </>}
    </div>
  </Modal>
}
