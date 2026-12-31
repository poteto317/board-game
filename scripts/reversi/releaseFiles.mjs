import {copyFileSync,existsSync,mkdtempSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {basename,join} from 'node:path'
import {formatResults} from './publication.mjs'

export function writeRelease(results,cpu,data,direct,{csv,catalog,source},replace=renameSync){
  const files=[
    [join(results,'direct.json'),formatResults(direct)],
    [join(results,'levels.csv'),csv],
    [join(cpu,'reversiCatalog.json'),JSON.stringify(catalog,null,2)+'\n'],
    [join(cpu,'reversiOrder.ts'),source],
    // The next experiment reads this as its published history. Commit it last.
    [join(results,'evidence.json'),formatResults(data)],
  ]
  const dir=mkdtempSync(join(results,'.publish-'))
  const applied=[]
  let cleanup=true
  try{
    const prepared=files.map(([target,text])=>{
      const staged=join(dir,basename(target)+'.new')
      const backup=existsSync(target)?join(dir,basename(target)+'.old'):null
      writeFileSync(staged,text)
      if(backup)copyFileSync(target,backup)
      return {staged,target,backup}
    })
    for(const file of prepared){
      replace(file.staged,file.target)
      applied.push(file)
    }
  }catch(error){
    const failures=[]
    for(const {backup,target} of applied.reverse()){
      try{
        if(backup)renameSync(backup,target)
        else rmSync(target,{force:true})
      }catch(e){failures.push(e)}
    }
    if(failures.length){
      cleanup=false
      throw new AggregateError([error,...failures],'Release rollback incomplete. Backups kept in '+dir)
    }
    throw error
  }finally{
    if(cleanup)rmSync(dir,{recursive:true,force:true})
  }
}
