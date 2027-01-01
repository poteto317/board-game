import type {GoSize} from '../go.ts'
import type {Level} from './level.ts'

// A whole step is one fixed setting. IDs in between draw once per move and
// use the next step that often. Published IDs depend on both tables, so any
// change here needs a new ID prefix.
// "random" is how often a move is drawn from every useful point instead.
export type Limits={playouts:number;random:number}
export const interval=1000
export const goStages:readonly (Limits&{level:Level})[]=[
  {level:'easy',playouts:8,random:.6},
  {level:'easy',playouts:8,random:.35},
  {level:'easy',playouts:12,random:.15},
  {level:'normal',playouts:30,random:0},
  {level:'normal',playouts:90,random:0},
  {level:'normal',playouts:250,random:0},
  {level:'hard',playouts:700,random:0},
  {level:'hard',playouts:1800,random:0},
  {level:'hard',playouts:4500,random:0},
  {level:'hard',playouts:11000,random:0}
]
// Playouts are given for 9x9. Longer games on larger boards get fewer.
export const boardRate:Record<GoSize,number>={9:1,13:.6,19:.3}
