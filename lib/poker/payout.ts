export type Pot={
  amount:number;eligible:number[];winners:number[];shares:number[];refund:boolean
}
export type Award={won:number[];pots:Pot[]}

// Keep dead money in the pot. A folded stack ending does not by itself
// create a new pot (which could otherwise move an extra odd chip).
export function tiers(paid:number[],folded:boolean[]){
  const layers:{amount:number;eligible:number[];refund:boolean}[]=[]
  const seats=paid.map((_,i)=>i)
  let previous=0
  for(const limit of [...new Set(paid)].sort((a,b)=>a-b)){
    if(!limit)continue
    const contributors=seats.filter(i=>paid[i]>=limit)
    const eligible=contributors.filter(i=>!folded[i])
    const amount=contributors.length*(limit-previous)
    previous=limit
    const last=layers.at(-1)
    const refund=contributors.length===1
    if(last&&(!eligible.length||(!refund&&last.eligible.length===eligible.length)))last.amount+=amount
    else layers.push({amount,eligible:eligible.length?eligible:seats.filter(i=>!folded[i]),refund})
  }
  return layers
}

export function split(layer:Pick<Pot,'eligible'|'amount'>,scores:number[],dealer:number){
  const {eligible,amount}=layer
  const high=Math.max(...eligible.map(i=>scores[i]))
  const winners=eligible.filter(i=>scores[i]===high)
  const shares=scores.map(()=>0)
  for(const i of winners)shares[i]=Math.floor(amount/winners.length)
  let spare=amount%winners.length
  for(let offset=1;spare>0;offset++){
    const seat=(dealer+offset)%scores.length
    if(winners.includes(seat)){shares[seat]++;spare--}
  }
  return {shares,winners}
}

export function award(paid:number[],folded:boolean[],scores:number[],dealer:number):Award{
  const won=paid.map(()=>0)
  const pots=tiers(paid,folded).map(layer=>{
    const {shares,winners}=split(layer,scores,dealer)
    for(const i of winners)won[i]+=shares[i]
    return {...layer,winners,shares}
  })
  return {won,pots}
}
