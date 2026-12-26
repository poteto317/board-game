// Local development only. Generate a distinct test key set once. Never
// use this file for a deployment or overwrite a developer's existing keys.
import {writeFile} from 'node:fs/promises'
import {randomBytes,generateKeyPairSync} from 'node:crypto'
const {x,y,d}=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'jwk'})
const publicKey=Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url')
const config=JSON.stringify({publicKey,privateKey:d,storageKey:randomBytes(32).toString('base64url')})
try{
  await writeFile(new URL('../.dev.vars.push-local',import.meta.url),"BANBIYORI_PUSH='"+config+"'\n",{mode:0o600,flag:'wx'})
  console.log('Created .dev.vars.push-local for local Web Push tests.')
}catch(e){
  if(e.code!=='EEXIST')throw e
  console.log('Reusing local Web Push configuration.')
}
