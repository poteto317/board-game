import type {Level} from './level.ts'

// A whole step is one fixed setting. IDs in between draw once per move and
// use the next step that often. Published IDs depend on this table, so any
// change here needs a new ID prefix.
// "fours" is the longest chain of fours that is read to the end.
export type Limits={depth:number;nodes:number;fours:number;noise:number;random:number}
export const interval=1000
export const gomokuStages:readonly (Limits&{level:Level})[]=[
  {level:'easy',depth:1,nodes:2000,fours:0,noise:300,random:.8},
  {level:'easy',depth:1,nodes:2000,fours:0,noise:300,random:.5},
  {level:'easy',depth:1,nodes:2000,fours:0,noise:300,random:.25},
  {level:'normal',depth:1,nodes:2000,fours:0,noise:250,random:.1},
  {level:'normal',depth:1,nodes:2000,fours:1,noise:150,random:0},
  {level:'normal',depth:2,nodes:3000,fours:2,noise:100,random:0},
  {level:'hard',depth:4,nodes:4000,fours:3,noise:60,random:0},
  {level:'hard',depth:12,nodes:10000,fours:4,noise:40,random:0},
  {level:'hard',depth:14,nodes:40000,fours:4,noise:30,random:0},
  {level:'hard',depth:16,nodes:150000,fours:4,noise:20,random:0}
]
