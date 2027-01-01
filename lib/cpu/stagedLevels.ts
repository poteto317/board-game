import type {Level,Strength} from './level.ts'
import type {Profile} from './stagedProfile.ts'

// Numbered levels: a ranking of strategies, and a catalog of every ID that
// has ever been published. The catalog also lists an original CPU, which has
// no ID, if it has left the ranking.
export function stagedLevels({field,index,strength}:Profile,order:readonly string[],published:readonly string[]){
  const isProfile=(id:unknown,level:unknown,known=published):id is string=>
    typeof id==='string'&&known.includes(id)&&strength(id).level===level&&strength(id)[field]===id

  // A strategy that has left the ranking can still finish its saved games.
  function rank(cpu:Partial<Strength>,ranking=order,known=published){
    const id=cpu[field],place=ranking.indexOf(id??cpu.level??'')
    if(place>=0)return place+1
    if(id?isProfile(id,cpu.level,known):known.includes(cpu.level??''))return null
    throw RangeError('Unknown CPU strategy')
  }
  return {
    isProfile,rank,
    at(n:number,ranking=order){
      if(!Number.isInteger(n)||n<1||n>ranking.length)throw RangeError('Invalid CPU level')
      return strength(ranking[n-1])
    },
    name(cpu:Partial<Strength>,ranking=order,known=published){
      const place=rank(cpu,ranking,known)
      return place===null?'旧CPU #'+(known.indexOf(cpu[field]??cpu.level!)+1):'Lv.'+place
    },
    history(played:ReadonlySet<string|undefined>){
      return [...new Set([...order,...published])].filter(id=>played.has(id)).map(strength)
    },
    policy(id:string,level:Level){
      if(!isProfile(id,level))throw RangeError('Unknown CPU strategy')
      return index(id)
    }
  }
}
