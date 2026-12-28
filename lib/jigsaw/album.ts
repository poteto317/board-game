export type Design={subject:string,style:string}
export type Entry=Design&{id:string,created:number}
export type Album={pictures:Entry[],left:number,busy:boolean,enabled:boolean}
export const albumSize=12
export const playerLimit=3
export const totalLimit=10
