import {sideName,square,type Action,type Position} from './game.ts'
import {shogiSquare,symbols} from './shogi.ts'

export const pieceNames:Record<string,string>={k:'キング',q:'クイーン',b:'ビショップ',r:'ルーク',n:'ナイト',p:'ポーン'}
export const pointName=(i:number,n:number)=>'ABCDEFGHJKLMNOPQRST'[i%n]+String(n-Math.floor(i/n))

// Replay and analysis must refer to the same squares, even on a rotated board.
export function notation(p:Position,previous?:Position){
  const {kind,last}=p
  if(!previous)return p.ply?p.ply+'手目から再生':'初期局面'
  if(!last)return '対局を再開'
  return sideName(kind,previous.turn)+' '+moveText(previous,last)
}

export function moveText(previous:Position,last:Action):string{
  const {kind}=previous
  const {from,to,control,promotion,drop}=last
  if(control==='pass')return 'パス'
  if(control==='declare')return '入玉宣言'
  switch(kind){
    case 'shogi':{
      const piece=drop??previous.cells[from!][1]
      return shogiSquare(to)+symbols[piece]+(drop?'打':promotion?'成':'')+
        (from===undefined?'':'（'+shogiSquare(from)+'）')
    }
    case 'chess':{
      const piece=previous.cells[from!][1]
      if(piece==='k'&&Math.abs(to-from!)===2)return 'キャスリング（'+square(to)+'）'
      return pieceNames[piece]+' '+square(from!)+' → '+square(to)+(promotion?' ＝ '+pieceNames[promotion]:'')
    }
    case 'go':return pointName(to,previous.go!.n)
    case 'gomoku':return String.fromCharCode(65+to%15)+(15-Math.floor(to/15))
    case 'reversi':return square(to).toUpperCase()
  }
}
