import {copyFileSync,existsSync,mkdtempSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {basename,join} from 'node:path'

// Prepare every new file and every backup before the first replacement.
// A failure puts the earlier files back in reverse order.
export function replaceFiles(results,files,replace=renameSync){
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
