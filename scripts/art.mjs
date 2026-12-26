import sharp from 'sharp'
for(const kind of (process.argv.length>2?process.argv.slice(2):['reversi','chess','gomoku','go','shogi'])){
  await sharp('work/'+kind+'.png').resize(900).blur(.54).webp({quality:95}).toFile('public/'+kind+'.webp')
}
for(const side of [180,192,512]){
  const name=side===180?'apple':'icon-'+side
  await sharp('public/favicon.svg',{density:600}).resize(side,side).flatten({background:'#aa8bff'}).png().toFile('public/'+name+'.png')
}
