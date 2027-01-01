import type {Position} from '../game.ts'
import type {Method} from '../cpu/decision.ts'
import type {Note} from './session.ts'
import {disks,five} from './stones.ts'
import {territory} from './go.ts'
import {pieces} from './royal.ts'

export type Explanation={title:string;detail:string;why?:string}

// Separate a visible effect from the CPU's real reason for selecting a
// move. In particular, a lucky move on easy did not come from a deep read.
function decision(method:Method,p:Position,hasReply:boolean):string{
  switch(method){
    case 'only':return 'ルール上、選べる手がこれ一つでした。'
    case 'random':return '今回は候補の中からランダムに選びました。'
    case 'flips':return '一度に多く返せる上位2手からランダムに選びました。'
    case 'shortlist':return p.kind==='gomoku'?'攻めと守りの評価が高い候補からランダムに選びました。':
      '駒の損得や位置などで候補を上位5手までに絞り、ランダムに選びました。'
    case 'opening':return '最初は列を伸ばしやすい中央付近からランダムに選びました。'
    case 'center':return '最初はどの方向にも伸ばせる真ん中を選ぶ設定です。'
    case 'win':return '今すぐ勝てる手を見つけたので優先しました。'
    case 'block':return '次の一手であなたが五目を作れる場所を優先してふさぎました。'
    case 'fork':return '次に五目になる場所を二つ以上作れる手を優先しました。'
    case 'top':return 'CPUの列とあなたの列の両方を比べ、いちばん高く評価した場所です。'
    case 'ranked':return '伸ばす手と止める手を比べ、上位の候補からランダムに選びました。'
    case 'nearby':return 'すでに置かれた石の近くからランダムに選びました。'
    case 'quick':return '先読みが時間内に終わらず、先に選んでおいた候補を使いました。'
    case 'endgame':return '終局まで先を読み、勝敗と最後の石の枚数差を比べました。'
    case 'onePly':return 'この一手での石の位置や打てる場所の数を比べました。'
    case 'search':return p.kind==='reversi'?'先を読み、角の取りやすさや次に打てる場所の数を比べました。':
      // Every chess level adds an error to its evaluation, from tiny to large.
      p.kind==='chess'?'先を読んで駒の損得や王の守りを比べ、評価にランダムな誤差を加えて選びました。最善の手とは限りません。':
      // True for a deep search, a single-move look and a forced win alike.
      p.kind==='gomoku'?'並んだ石の形や先の進行を比べて選びました。最善の手とは限りません。':
      '先を読み、駒の損得や王の守りを比べました。'
    case 'goPool':return '呼吸点や周りの石を調べ、利点があると評価した場所すべてからランダムに選びました。'
    case 'goShortlist':return '呼吸点や石の取り合いで評価した上位の候補からランダムに選びました。'
    case 'goTop':return '石の取り合いや広さを比べ、評価の高い候補からランダムに選びました。'
    case 'goReply':return hasReply?'ここに打つ利点と、あなたが打ち返して得られる利点を比べました。':
      'この手の後にあなたが打ち返す候補が見つからず、この手の利点で評価しました。'
    case 'answerPass':return 'あなたがパスしたので、CPUもパスして地の確認に進む仕組みです。'
    case 'noGain':return '調べた場所に十分な利点が見つからず、パスしました。'
    case 'longGame':return '対局が長くなったので、終局を提案するためパスしました。'
  }
}

export function explain(note:Note,after:Position):Explanation{
  const {before,move,method}=note
  const text=before.kind==='reversi'?disks(before,after,move.to)
    :before.kind==='gomoku'?five(before,after,move.to)
    :before.kind==='go'?territory(before,after,move)
    :pieces(before,after,move)
  // "Opponent" switches perspective twice every turn. Use the same
  // names in the explanation as on the seats around the board.
  const identify=(s:string)=>s.replace(/自分|味方/g,method?'CPU':'あなた').replaceAll('相手',method?'あなた':'CPU')
  return {title:identify(text.title),detail:identify(text.detail),why:method?decision(method,before,!!note.reply):undefined}
}
