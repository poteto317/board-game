import {join} from 'node:path'
import {replaceFiles} from '../replaceFiles.mjs'
import {formatResults} from './publication.mjs'

export function writeRelease(results,cpu,data,direct,{csv,catalog,source},replace){
  const files=[
    [join(results,'direct.json'),formatResults(direct)],
    [join(results,'levels.csv'),csv],
    [join(cpu,'reversiCatalog.json'),JSON.stringify(catalog,null,2)+'\n'],
    [join(cpu,'reversiOrder.ts'),source],
    // The next experiment reads this as its published history. Commit it last.
    [join(results,'evidence.json'),formatResults(data)],
  ]
  replaceFiles(results,files,replace)
}
