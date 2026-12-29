import {packGame,unpackGame} from '../lib/player/suspended.ts'

// Browser-only fixture for screens requiring a resumable board or a saved
// history. Keep each simulated player's server rows in an isolated tab.
// Real identity, conflicts, logout and rooms are exercised by player-flow.
export async function memberBook(page){
  await page.addInitScript(()=>{
    const tag='0123456789',profile={tag,name:'テスト'}
    const key='test-member-book'
    const rows=JSON.parse(sessionStorage.getItem(key)||'{}')
    const save=()=>sessionStorage.setItem(key,JSON.stringify(rows))
    window.testBook=Object.defineProperties(rows,{
      getItem:{value:k=>rows[k]??null},
      setItem:{value:(k,v)=>{rows[k]=String(v);save()}},
      removeItem:{value:k=>{delete rows[k];save()}}
    })
    localStorage.setItem('banbiyori-player-mode','on')
    const original=window.fetch.bind(window)
    window.fetch=async(input,options)=>{
      const path=new URL(input instanceof Request?input.url:input,location.href).pathname
      const reply=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}})
      if(path==='/api/friends')return reply({contacts:[]})
      if(path==='/api/push')return reply({ok:true})
      if(path!=='/api/player')return original(input,options)
      if(!options?.body)return reply({tag,profile})
      const cmd=JSON.parse(options.body)
      if(cmd.op==='load')return reply({entries:Object.entries(rows).map(([key,value])=>
        ({key,value:key.startsWith('banbiyori-hk-film-v1-')?'@':value,revision:1})),next:null})
      if(cmd.op==='hockeyFilm')return reply({value:rows['banbiyori-hk-film-v1-'+cmd.id]??null})
      if(cmd.op!=='save')throw Error('Unexpected account request')
      if(window.failTestSave)return new Response(null,{status:503})
      const saved=cmd.entries.map(({key,value})=>{
        if(value===null)delete rows[key]
        else rows[key]=value
        return true
      })
      save()
      return reply({saved})
    }
  })
}

export async function readGame(page,key){
  const raw=await page.evaluate(k=>testBook.getItem(k),key)
  return raw?JSON.parse(JSON.stringify(unpackGame(key,raw))):null
}

export async function seedGame(page,key,game){
  await page.evaluate(([k,v])=>testBook.setItem(k,v),[key,packGame(game)])
}
