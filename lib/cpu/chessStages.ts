import type {Level} from './level.ts'

// A whole step is one fixed setting. IDs in between draw once per move and
// use the next step that often. Published IDs depend on this table, so any
// change here needs a new ID prefix.
export type Limits={depth:number;nodes:number;noise:number;random:number}
export const interval=1000
export const chessStages:readonly (Limits&{level:Level})[]=[
  {level:'easy',depth:1,nodes:2000,noise:400,random:.8},
  {level:'easy',depth:1,nodes:2000,noise:350,random:.5},
  {level:'easy',depth:1,nodes:2000,noise:260,random:.25},
  {level:'normal',depth:1,nodes:2000,noise:190,random:.08},
  {level:'normal',depth:1,nodes:2000,noise:110,random:0},
  {level:'hard',depth:2,nodes:5000,noise:40,random:0},
  {level:'hard',depth:3,nodes:14000,noise:20,random:0},
  {level:'hard',depth:5,nodes:36000,noise:10,random:0},
  {level:'hard',depth:7,nodes:90000,noise:5,random:0},
  {level:'hard',depth:12,nodes:250000,noise:2,random:0}
]
