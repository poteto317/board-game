import {catalog,type Yaku} from './yakuExamples.ts'
export {catalog,type Yaku,type Han} from './yakuExamples.ts'

export const filters={all:'すべて',beginner:'入門',open:'鳴ける',closed:'門前限定',limit:'役満'}
export type Filter=keyof typeof filters

// The score sheet names the exact dragon or wind, the guide teaches
// the rule once for all applicable tiles.
export function findYaku(name:string){
  const label=name.replace(/\s+/g,'')
  const key=/^翻牌[白發発中]$/.test(label)?'役牌':label.replace(/^(自風|場風)[東南西北]$/,'$1')
  return catalog.find(y=>y.name===key)
}

export function findResultArticle(name:string){
  return ['ドラ','赤ドラ','裏ドラ'].includes(name)?'ドラ' as const:findYaku(name)
}

function kana(s:string){
  return s.normalize('NFKC').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96)).replace(/\s+/g,'')
}

function matches(y:Yaku,filter:Filter){
  switch(filter){
    case 'all':return true
    case 'beginner':return y.beginner
    case 'open':return !!y.open
    case 'closed':return !y.open
    case 'limit':return typeof y.han==='string'
  }
}

export function filterYaku(query:string,filter:Filter){
  const text=kana(query),result=findYaku(text)
  return catalog.filter(y=>matches(y,filter)&&(!text||y===result||
    [y.name,y.reading,y.alias,y.rule].some(label=>label&&kana(label).includes(text))))
}
