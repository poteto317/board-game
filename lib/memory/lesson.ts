import type {Board} from './game.ts'

export const practiceDeck=()=>[45,19,44,18]

const steps=[
  {hint:0,text:'光っている札をめくろう'},
  {hint:1,text:'隣の札もめくろう'},
  {hint:0,text:'左上のAをもう一度'},
  {hint:2,text:'もう1枚のAは左下'},
  {hint:1,text:'残った2枚もめくろう'},
  {hint:3,text:'最後の1枚です'}
]

export function lessonStep(board:Board):{hint?:number;text:string}|undefined{
  if(board.over)return
  if(board.open.length===2)return {text:board.match?'ペア完成！ もう一度めくれます':'数字が違うので、場所を覚えましょう'}
  return steps[board.attempts*2+board.open.length]
}
