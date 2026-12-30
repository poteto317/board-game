import {cardOf,deckSize,type Color,type CardKind} from './cards.ts'
import {deal,view,type Move,type UnoView} from './game.ts'

export type LessonStep={
  id:string;title:string;prompt:string;view:UnoView
  expected:(m:Move)=>boolean;hint:string;okText:string
}

function find(color:Color|null,kind:CardKind,skip=0){
  let seen=0
  for(let id=0;id<deckSize;id++){
    const c=cardOf(id)
    if(c.color===color&&c.kind===kind){if(seen===skip)return id;seen++}
  }
  throw Error('missing card '+color+':'+kind)
}

export function lessons():LessonStep[]{
  const r5=find('red','5'),b2=find('blue','2'),g9=find('green','9'),r3=find('red','3')
  const step1=view(deal(2,0,()=>0,{hands:[[r5,b2,g9],[find('yellow','1'),find('yellow','2')]],topCard:r3,activeColor:'red',turn:0}),0)

  const w=find(null,'wild'),y1=find('yellow','1'),b8=find('blue','8'),g4=find('green','4')
  const step2=view(deal(2,0,()=>0,{hands:[[w,b8,g4],[find('yellow','2'),find('yellow','3')]],topCard:y1,activeColor:'yellow',turn:0}),0)

  const g7=find('green','7'),b4=find('blue','4'),g2=find('green','2')
  const step3=view(deal(2,0,()=>0,{hands:[[g7,b4],[find('red','1'),find('red','2')]],topCard:g2,activeColor:'green',turn:0}),0)

  const b6=find('blue','6'),b9=find('blue','9')
  const step4=view(deal(2,0,()=>0,{hands:[[b6],[find('red','8')]],topCard:b9,activeColor:'blue',turn:0}),0)

  return [
    {
      id:'match',title:'色か数字を合わせて出す',
      prompt:'場は赤の3。手札から同じ色の「赤の5」を出しましょう。',
      view:step1,expected:m=>m.key==='play'&&m.card===r5,
      hint:'光っている赤いカードを選んで出してください。',okText:'よくできました！色か数字・記号が合えば出せます。'
    },
    {
      id:'wild',title:'ワイルドで色を選ぶ',
      prompt:'黄の札がありません。ワイルドを出して好きな色（例：青）を選びましょう。',
      view:step2,expected:m=>m.key==='play'&&m.card===w&&!!m.color,
      hint:'ワイルドを押してから、4色のボタンのうち好きな色を押してください。',okText:'正解！選んだ色が次の場の色になります。'
    },
    {
      id:'uno-call',title:'残り1枚で UNO! を宣言する',
      prompt:'緑の7を出すと手札が残り1枚になります。「UNO!」をオンにしてから出しましょう。',
      view:step3,expected:m=>m.key==='play'&&m.card===g7&&m.uno===true,
      hint:'先に「UNO!」ボタンを押してオンにし、緑の7を出してください。',okText:'バッチリ！宣言を忘れると次の人に指摘されて2枚引かされます。'
    },
    {
      id:'win',title:'最後の1枚を出して上がる',
      prompt:'最後の1枚「青の6」を出して上がりましょう！',
      view:step4,expected:m=>m.key==='play'&&m.card===b6,
      hint:'青の6を選んで出してください。',okText:'上がり！他の人の残り手札の合計点があなたの得点になります。'
    }
  ]
}
