import {readFileSync} from 'node:fs'

const clock=JSON.parse(readFileSync(new URL('./clock.json',import.meta.url),'utf8'))
export const experiment={
  seed:'reversi-51-v1',
  panel:[800,2600,4600,6700,8600,9800,15500,20000].map(n=>'v1-'+n),
  limits:clock.limits
}

export const pilotTrials=id=>id==='hard'?4:256

export function candidates(){
  const ids=['easy','normal','hard']
  for(let n=100;n<=20000;){
    ids.push('v1-'+n)
    n+=n<8000?100:n<9600?50:n<10000?25:250
  }
  for(let n=20500;n<=30000;n+=500)ids.push('v1-'+n)
  return ids
}
