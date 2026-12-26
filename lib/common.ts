export type Side=0|1
export class Illegal extends Error {}
export const other=(side:Side):Side=>side===0?1:0
export const stone=(side:Side)=>side===0?'b':'w'
export const validIndex=(n:unknown,len:number):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<len

