import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'

// Exercise the migration SQL and the real request handlers against fresh,
// in-memory data. The identity argument stands for the authenticated server
// context; no network, mock HTTP authentication route or real credentials.
export function storage(){
  const sqlite=new DatabaseSync(':memory:')
  const journal=JSON.parse(readFileSync(new URL('../drizzle/meta/_journal.json',import.meta.url),'utf8'))
  for(const {tag:name} of journal.entries){
    sqlite.exec(readFileSync(new URL('../drizzle/'+name+'.sql',import.meta.url),'utf-8'))
  }
  return {
    prepare(sql){
      const s=sqlite.prepare(sql)
      let args=[]
      return {
        bind(...a){args=a;return this},
        async first(){return s.get(...args)??null},
        async all(){return {results:s.all(...args)}},
        async run(){return {meta:s.run(...args)}}
      }
    },
    batch:items=>Promise.all(items.map(x=>x.run())),
    close:()=>sqlite.close()
  }
}
