import {cpSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join,basename} from 'node:path'

// Every CLI integration test owns its draft ledger and output files. Never
// reserve a round in the developer's checkout or replace the real catalog.
export function isolatedLeague(root){
  const cwd=join(root,'runner')
  mkdirSync(join(cwd,'lib/cpu'),{recursive:true})
  for(const file of ['reversiProfile.ts','reversiStages.ts'])
    cpSync(new URL('../lib/cpu/'+file,import.meta.url),join(cwd,'lib/cpu',file))
  cpSync(new URL('../scripts/replaceFiles.mjs',import.meta.url),join(cwd,'scripts/replaceFiles.mjs'))
  cpSync(new URL('../scripts/reversi/',import.meta.url),join(cwd,'scripts/reversi'),
    {recursive:true,filter:file=>!['pending.json','pending.lock'].includes(basename(file))})
  return (op,dir=root)=>execFileSync(process.execPath,['--experimental-strip-types','scripts/reversi/league.mjs',op,dir,'2'],
    {cwd,windowsHide:true,stdio:'pipe'})
}
