import {useMemo,useState} from 'react'
import {ChartSpline,ChevronDown,Info,Puzzle} from 'lucide-react'
import {chooseSet,mixedSet} from '../lib/training/study'
import {evidence,hits,rate,series,type Scope,type Unit} from '../lib/training/trends'
import type {Question} from '../lib/drill/questions'
import type {MatchCount} from '../lib/training/reviewIndex'
import {trainingBook} from './useDrills'
import {RateChart} from './RateChart'

type Props={
  matches:MatchCount[];items:Question[];scope:Scope;view:(scope:Scope)=>void
  revision:number;begin:(questions:Question[])=>void;busy:boolean;chooseSeat:boolean
}
const units:Record<Unit,string>={single:'1回ずつ',five:'5回ずつ',day:'日別',week:'週別',month:'月別'}

// An opt-in explanation for a new installation. It never creates records,
// attempts, exercises or local storage entries.
function sample(){
  const games=[],practice=[]
  const now=new Date()
  for(let n=0;n<35;n++){
    const day=new Date(now)
    day.setDate(day.getDate()+Math.floor(n/5)-6)
    day.setHours(10,n%5*5,0,0)
    const at=day.getTime()
    const i=Math.floor(n/5)
    games.push({at,total:20,hit:[5,4,5,3,2,3,1][i],extra:1})
    const hit=Number(n%5<[1,2,2,3,4,3,5][i])
    practice.push({at,total:1,hit,extra:Number(!hit&&n%5===4)})
  }
  return {games,practice,undated:{total:0,hit:0,extra:0}}
}

export function TrendReport(props:Props){
  const [unit,setUnit]=useState<Unit>('single')
  const [illustrate,show]=useState(false)
  const [mistakes,addMistakes]=useState(false)
  const [hints,addHints]=useState(false)
  const {items,matches,scope,view,busy,chooseSeat,revision,begin}=props
  // A finished round changes stored progress while the original index
  // stays intact. Read it again without launching another analysis.
  const snapshot=useMemo(()=>({book:trainingBook(busy?[]:items),revision}),[items,revision,busy])
  const {book}=snapshot
  const group=book.groups.find(g=>g.topic===scope)
  const preview=!busy&&!matches.length&&illustrate
  const data=useMemo(()=>preview?sample():evidence(busy?[]:matches,book.rows,scope),[preview,matches,book,scope,busy])
  const games=useMemo(()=>series(data.games,unit),[data,unit])
  const practice=useMemo(()=>series(data.practice,unit),[data,unit])
  const tasks=group?chooseSet(group.active.length?group.active:group.rows,5):mixedSet(book)
  const old=data.undated
  if(busy)return <p className="trend-notice">集計が終わると、全対局の推移を表示します。</p>
  if(!matches.length&&!preview)return <div className="trend-blank">
    <ChartSpline size={36}/>
    <h3>{chooseSeat?'自分の手番を選んでください':'最初の対局から記録します'}</h3>
    <p>{chooseSeat?'下の「1台での対戦を含める」で、対局ごとに自分の手番を選べます。':
      '対局での悪手率と「次の一手」の自力正解率を比べられます。自分の手がある棋譜が対象です。'}</p>
    <button className="sub trend-example" onClick={()=>{show(true);setUnit('day')}}>グラフの見本を見る</button>
  </div>
  return <div className="trend-report">
    {preview?<div className="trend-demo"><b>グラフの見本</b><span>架空の記録</span>
      <button onClick={()=>{show(false);setUnit('single')}}>見本を閉じる</button>
    </div>:<div className="trend-scope">
      <label>テーマ
        <select aria-label="表示するテーマ" value={scope} onChange={e=>view(e.target.value as Scope)}>
          <option value="all">すべてのテーマ</option>
          {book.groups.map(g=><option key={g.topic} value={g.topic}>{g.info.name}</option>)}
        </select>
        <ChevronDown size={17}/>
      </label>
      <small>全{matches.length}局</small>
    </div>}
    <div className="trend-units" role="group" aria-label="グラフの集計単位">
      {(Object.keys(units) as Unit[]).map(u=><button key={u} onClick={()=>setUnit(u)}
        aria-pressed={unit===u} data-unit={u}>{units[u]}</button>)}
    </div>
    <p className="trend-hint">{unit==='single'?'対局も練習も古い順です。':unit==='five'?
      '直近から5局・5回ずつ集計。最も古い区切りは5件未満の場合があります。':
      (unit==='week'?'月曜始まり。':'')+'記録のある'+units[unit].slice(0,1)+'だけを表示。'}点を押すと内訳を表示します。</p>
    {group&&<p className="trend-filter-note">自分の全着手のうち「{group.info.name}」でつまずいた割合です。練習はこのテーマの問題だけを集計します。
      {!mistakes&&!group.blunders&&<strong> このテーマは疑問手だけが見つかりました。「疑問手も含む」で推移を確認できます。</strong>}</p>}
    <RateChart key={'game-'+scope} points={games} unit={unit} metric="games" include={mistakes} toggle={()=>addMistakes(!mistakes)}/>
    <RateChart key={'drill-'+scope+'-'+snapshot.revision} points={practice} unit={unit} metric="practice" include={hints} toggle={()=>addHints(!hints)}/>
    {!!old.total&&<p className="trend-notice old-visits">日時が分からない過去の{old.total}回は推移から除外しました。
      この分の{hints?'正解率':'自力正解率'}は{rate(old,hints)}%（{hits(old,hints)} / {old.total}回）です。</p>}
    {!preview&&tasks.length>0&&<button className="primary trend-start" onClick={()=>begin(tasks)}>
      <Puzzle size={19}/>{group?'このテーマを重点練習':'まとめて練習'}（{tasks.length}問）</button>}
    <details className="trend-method">
      <summary><Info size={16}/>グラフの見方<ChevronDown size={16}/></summary>
      <p>選んだ点と、そのひとつ前の点を比較します。20%から10%へ下がった場合、悪手率なら10ポイント改善です。記録が少ないときは参考値です。</p>
      <p>対局は自分が指した全手数のうち、CPUが悪手と判定した手の割合です。悪手がなかった対局も含みます。複数局をまとめるときは手数を合計して計算します。</p>
      <p>練習は最初に選んだ手の自力正解率です。ヒントでの正解も含められます。解答を先に見た回は不正解として数えます。例題、スキップだけの回、その場での解き直しは除外します。</p>
      <p>対局は終局日、練習は回答日で区切ります。バージョン1.9の練習は各問題の最後の回答だけ日時が残っています。1.8以前の正解済み・要復習は正解率には含めません。</p>
    </details>
  </div>
}
