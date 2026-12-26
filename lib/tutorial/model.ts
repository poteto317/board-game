import {Illegal,play,type Action,type Position} from '../game.ts'

type Choice={text:string;reason?:string}
type Exercise={answers:Action[];choices?:never}|{answers?:never;choices:Choice[]}
export type Lesson=Exercise&{
  id:string
  chapter:string
  title:string
  explain:string
  task:string
  success:string
  pos:Position
  /** Context to inspect, distinct from the animated move markers. */
  focus?:number[]
  /** Hide the guided move until a hint is requested. */
  solo?:boolean
  hint?:string
}
export const move=(from:number,to:number,promotion?:string):Action=>({from,to,promotion})
export const place=(...points:number[]):Action[]=>points.map(to=>({to}))
export const correct=(text:string):Choice=>({text})
export const wrong=(text:string,reason:string):Choice=>({text,reason})

export function diagram(pos:Position,black:number[],white:number[]):Position{
  const cells=pos.cells.map(()=>'')
  for(const i of black)cells[i]='b'
  for(const i of white)cells[i]='w'
  return {...pos,cells}
}

function matches(a:Action,b:Action){
  return a.from===b.from&&a.to===b.to&&a.control===b.control&&a.drop===b.drop&&a.promotion===b.promotion
}

export function judge(lesson:Lesson,answer:Action|number):{ok:boolean;pos:Position;message:string}{
  const {pos,success,answers,choices}=lesson
  const miss=(message:string)=>({ok:false,pos,message})
  if(typeof answer==='number'){
    const choice=choices?.[answer]
    if(!choice)return miss('答えを選んでみましょう。')
    return choice.reason?miss(choice.reason):{ok:true,pos,message:success}
  }
  if(!answers)return miss('盤を見て、下の選択肢から選びましょう。')
  let next:Position
  try{next=play(pos,answer)}catch(error){
    if(!(error instanceof Illegal))throw error
    if(error.message)return miss(error.message)
    if(pos.kind==='reversi')return miss(pos.cells[answer.to]?'石のないマスを選びましょう。':'そこでは相手の石をはさめません。黒石まで白石が続く場所を探そう。')
    if(pos.kind==='gomoku')return miss('石のない交点を選びましょう。')
    if(answer.drop)return miss('そこには打てません。持ち駒を置ける空きマスを探そう。')
    if(pos.check!==undefined)return miss('そこではまだ王を守れません。相手の攻撃が届かない場所を探そう。')
    return miss('その駒はそこへ動けません。動ける方向や途中の駒を確認しよう。')
  }
  if(answers.some(a=>matches(a,answer)))return {ok:true,pos:next,message:success}
  if(answer.control)return miss('この課題では別の操作を試します。'+lesson.task)
  if(answers.some(a=>a.from===answer.from&&a.to===answer.to))return miss('その選択もできます。今回は指定の駒に変えてみよう。')
  return miss('その手も選べます。'+(lesson.solo?'課題のねらいに合う場所を探そう。':lesson.task))
}
