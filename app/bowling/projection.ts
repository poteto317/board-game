import {clamp,lane,limits} from '../../lib/bowling/physics'

// The real lane is nineteen times longer than wide. The drawing squeezes the
// run-up and stretches the pin deck so both the ball and the pins stay large.
export const view={w:100,h:200}
// Screen height per lane distance, in two straight pieces: run-up, then deck.
const across=1.9,near=0,deck=688,far=800,bottom=184,line=92,top=4

const depth=(y:number)=>y<deck?bottom+(y-near)*(line-bottom)/(deck-near):line+(y-deck)*(top-line)/(far-deck)
const distance=(sy:number)=>sy>line?near+(sy-bottom)*(deck-near)/(line-bottom):deck+(sy-line)*(far-deck)/(top-line)

export const laneWidth=(half:number)=>half*2*across
export const toScreen=(x:number,y:number)=>({x:view.w/2+x*across,y:depth(y)})
export const toLane=(x:number,y:number)=>({x:(x-view.w/2)/across,y:distance(y)})

const tenth=(value:number)=>Math.round(value*10)/10

/** The aim whose straight line runs from the ball through a touched point. */
export function aimThrough(x:number,point:{x:number;y:number}){
  return point.y<40?null:tenth(clamp(x+(point.x-x)*lane.head/point.y,limits.aim))
}
export const position=(value:number)=>tenth(clamp(value,limits.x))
export const aimed=(value:number)=>tenth(clamp(value,limits.aim))
