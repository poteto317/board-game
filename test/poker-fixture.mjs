export function cards(text){
  return text.split(' ').map(s=>{
    const rank='3456789TJQKA2'.indexOf(s[0]),suit='shdc'.indexOf(s[1])
    if(s.length!==2||rank<0||suit<0)throw new Error('Bad card '+s)
    return rank*4+suit
  })
}
export function seeded(seed=1){
  let n=seed
  return size=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0
    return Math.floor(size*n/4294967296)
  }
}
