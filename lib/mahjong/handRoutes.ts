import M from '@kobalab/majiang-core'
import {furiten,waits,type Option} from './actions.ts'
import type {Candidate} from './advice.ts'
import {fitHand,handShapes,handStock,type Fit,type Stock} from './handShapes.ts'
import {firstTurn,relative,type Hand} from './model.ts'
import {rule,shape} from './score.ts'
import {edge,honors,name as tileName,normal,tiles,type Tile} from './tiles.ts'
import type {View} from './view.ts'
import {findYaku,type Yaku} from './yaku.ts'

export type Cut={index:number;option:Option}
export type Role={article:Yaku;honor?:Tile;label:string}
export type Route=Fit&Role&{
  cut?:Cut;declare?:Option
  final:Tile;other:Tile[];ron:boolean;tsumo:boolean;blocked:boolean
}

export function position(v:View,option:Option):Cut{
  return {index:option.drawn?v.own.tiles.length:v.own.tiles.indexOf(option.tile!),option}
}

export const roleKey=({article,honor}:Role)=>article.name+(honor??'')

// The scoring engine names a specific honor. Resolve its physical face at
// this boundary so labels can change without changing which waits match.
function roleFor(name:string):Role|undefined{
  const article=findYaku(name)
  if(!article)return
  if(!['役牌','自風','場風'].includes(article.name))return {article,label:article.name}
  const i=honors.indexOf(name.trim().slice(-1).replace('発','發'))
  if(i<0)return
  const honor='z'+(i+1)
  return {article,honor,label:article.name+'・'+tileName(honor)}
}

// Deliberately omit indicators, ura and situational bonuses in forecasts.
// Only the current legal win may use events visible on this turn.
function evaluate(v:View,h:Hand,tile:Tile,ron:boolean,now=false){
  const wind=relative(v.seat,v.dealer)
  const rinshan=now&&!ron&&['kan','ankan','kakan'].includes(v.last?.type??'')
  const first=now&&firstTurn(v,v.seat)
  const params=M.Util.hule_param({
    rule,zhuangfeng:Math.floor(v.number/4),menfeng:wind,lizhi:h.riichi,
    yifa:now&&h.ippatsu,qianggang:now&&ron&&v.last?.type==='kakan',
    lingshang:rinshan,haidi:now&&!v.left&&!rinshan?(ron?2:1):0,
    tianhu:first&&!ron?(wind?2:1):0
  })
  const hand=shape({...h,draw:ron?undefined:tile})
  const result=M.Util.hule(hand,ron?tile+'+':null,params)
  return (result?.hupai??[]).flatMap(({name})=>{
    const role=roleFor(name)
    return role?[role]:[]
  })
}

export function winningRoles(v:View,win:Option){
  return evaluate(v,v.own,win.tile!,win.type==='ron',true)
}

function priority(y:Yaku){
  if(typeof y.han==='string')return 0
  if(['役牌','自風','場風','七対子'].includes(y.name))return 1
  if(['立直','ダブル立直'].includes(y.name))return 4
  if(y.name==='門前清自摸和')return 5
  return y.han>1?2:3
}

// A hand may be read as seven pairs OR as four sets, or the finishing
// tile may fit multiple groups. Use the reading that shows the chosen role.
function reading(forms:string[][],role:string,ron:boolean){
  return forms.find(form=>{
    const groups=form.map(tiles),runs=groups.filter(g=>g.length===3&&g[0]!==g[2]).map(g=>g[0])
    const triples=groups.filter(g=>g.length>=3&&g[0]===g[2]).map(g=>g[0])
    const end=form.find(s=>s.includes('!'))??''
    switch(role){
      case '七対子':return form.length===7
      case '九蓮宝燈':case '純正九蓮宝燈':return form.length===1
      case '対々和':return triples.length===4
      case '四暗刻':case '四暗刻単騎':return triples.length===4&&(tiles(end).length===2)===(role==='四暗刻単騎')
      case '三暗刻':return groups.filter((g,i)=>g.length>=3&&g[0]===g[2]&&
        !/[+=-]/.test(form[i])&&!(ron&&form[i].includes('!'))).length===3
      case '三色同刻':return triples.some(t=>['m','p','s'].every(s=>triples.includes(s+t[1])))
      case '混全帯幺九':case '純全帯幺九':return form.length===5&&runs.length>0&&groups.every(g=>g.some(edge))
      case '平和':return runs.length===4&&(/^[mps][1-6]_!\d\d$|^[mps][2-7]\d\d_!$/.test(end))
      case '一盃口':case '二盃口':return runs.length-new Set(runs).size>=(role==='一盃口'?1:2)
      case '三色同順':return runs.some(t=>['m','p','s'].every(s=>runs.includes(s+t[1])))
      case '一気通貫':return runs.some(t=>['1','4','7'].every(n=>runs.includes(t[0]+n)))
      default:return true
    }
  })
}

function illustration(form:string[],stock:Stock,cut:Cut|undefined,tile:Tile){
  const fit=fitHand(stock,form.map(tiles),cut?.index)
  if(!fit||!fit.missing.includes(tile))return
  const marked=form.findIndex(s=>s.includes('!'))
  if(marked>=0){
    const index=tiles(form[marked].split('!')[0]).length-1
    const at=fit.groups[marked][index]
    const need=fit.groups.flat().find(p=>p.index===undefined&&p.tile===tile)!
    // Allocate the missing copy to the marked run, even when the hand
    // already holds another copy of the very same number.
    if(at!==need){
      const old={...at}
      at.tile=tile
      delete at.index
      Object.assign(need,old)
    }
  }
  return fit
}

type Target={h:Hand;tile:Tile;cut?:Cut;declare?:Option;blocked:boolean;canDraw:boolean}
function examples(v:View,stock:Stock,{h,tile,cut,declare,blocked,canDraw}:Target){
  const draws=canDraw?evaluate(v,h,tile,false):[]
  const fromPlayer=blocked?[]:evaluate(v,h,tile,true)
  const roles=new Map([...draws,...fromPlayer].map(item=>[roleKey(item),item]))
  const result:Route[]=[]
  let forms:string[][]|undefined
  for(const [key,role] of roles){
    const {article}=role
    // Declaring is an extra choice, never a condition silently imposed on
    // every other route with the same discard.
    if(declare&&!['立直','ダブル立直'].includes(article.name))continue
    const ron=fromPlayer.some(r=>roleKey(r)===key),tsumo=draws.some(r=>roleKey(r)===key)
    // Calls and concealed kans decide which reading is valid. Only remove
    // them when matching the remaining groups to positions in the rack.
    forms??=M.Util.hule_mianzi(shape({...h,draw:tile}),null)
    const form=reading(forms,article.name,ron)
    if(!form)continue
    const fit=illustration(form.slice(0,form.length-h.melds.length),stock,cut,tile)
    if(!fit)continue
    result.push({...fit,...role,cut,final:tile,ron,tsumo,blocked,declare,other:[]})
  }
  return result
}

function readyRoutes(v:View,stock:Stock,rows:Candidate[],canDraw:boolean){
  const result:Route[]=[]
  const options=rows.length?rows.filter(c=>!c.distance):[undefined]
  // The table records a missed win only when the last reply arrives.
  // While waiting, the offered tile and this seat's waits are public to us.
  const passed=v.responding&&v.turn!==v.seat&&!v.options.length&&
    !!v.last?.tile&&v.waiting.includes(normal(v.last.tile))
  for(const c of options){
    const cut=c&&position(v,c.option)
    // A discard after calling clears temporary furiten. The river and
    // any permanent block after reaching still count towards every wait.
    const h={...v.own,blocked:cut&&!v.own.riichi?false:v.own.blocked,tiles:stock.rack.filter((_,i)=>i!==cut?.index),draw:undefined,
      river:cut?[...v.own.river,{tile:cut.option.tile!}]:v.own.river}
    const waiting=waits(h),blocked=passed||furiten(h,waiting)
    for(const kind of waiting){
      const tile=stock.unseen.get(kind)?.[0]
      if(!tile)continue
      const target={h,tile,cut,blocked,canDraw}
      result.push(...examples(v,stock,target))
      if(c?.ready){
        const first=firstTurn(v,v.seat)
        result.push(...examples(v,stock,{...target,declare:c.ready,cut:position(v,c.ready),
          h:{...h,riichi:first?2:1}}))
      }
    }
  }
  for(const a of result){
    const same=result.filter(b=>a!==b&&roleKey(b)===roleKey(a)&&a.cut?.index===b.cut?.index&&
      a.ron===b.ron&&a.tsumo===b.tsumo&&a.final!==b.final)
    a.other=same.map(b=>b.final)
  }
  return result
}

function plannedRoutes(v:View,stock:Stock,rows:Candidate[],budget:number){
  const result:Route[]=[]
  const cuts=rows.map(c=>position(v,c.option))
  const fits=handShapes(v,stock).map(g=>fitHand(stock,g)).filter((m):m is Fit=>!!m&&m.missing.length>=2)
  let max=budget
  for(const match of fits.sort((a,b)=>a.missing.length-b.missing.length)){
    if(match.missing.length>max)break
    const cut=cuts.find(c=>match.spare.includes(c.index))
    if(cuts.length&&!cut)continue
    const pieces=match.groups.flat().map(p=>p.tile)
    const river=[...v.own.river,...match.spare.map(i=>({tile:stock.rack[i]}))]
    // Try each distinct final tile: e.g. pinfu specifically needs a
    // two-sided finish. Keep the actual color throughout.
    for(const tile of new Set(match.missing)){
      const hand=pieces.slice()
      hand.splice(hand.indexOf(tile),1)
      const h={...v.own,tiles:hand,draw:undefined,river,blocked:false}
      const waiting=waits(h)
      if(!waiting.includes(normal(tile)))continue
      const options=examples(v,stock,{h,tile,cut,blocked:furiten(h,waiting),canDraw:true})
      if(options.length)max=Math.min(max,match.missing.length+2)
      result.push(...options)
    }
  }
  return result
}

export function handRoutes(v:View,rows:Candidate[]){
  if(!v.left||v.result)return []
  const stock=handStock(v)
  const untilDraw=relative(v.seat,v.turn)||4
  const budget=Math.floor((v.left+4-untilDraw)/4)
  const list=readyRoutes(v,stock,rows,budget>0)
  if(!list.length&&!v.own.riichi&&budget>=2)list.push(...plannedRoutes(v,stock,rows,budget))
  const order=new Map(rows.map((c,i)=>[c.option.tile,i]))
  const cost=(a:Route)=>a.missing.length*100+priority(a.article)*10+
    (a.ron?0:4)+(a.tsumo?0:2)-Math.min(4,a.other.length)+(order.get(a.cut?.option.tile)??0)/15
  list.sort((a,b)=>cost(a)-cost(b))
  const result:Route[]=[]
  for(const a of list){
    if(result.some(b=>roleKey(a)===roleKey(b)||a.honor&&a.honor===b.honor))continue
    result.push(a)
    if(result.length===3)break
  }
  return result
}
