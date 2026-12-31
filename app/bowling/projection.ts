import {clamp,lane,limits} from '../../lib/bowling/physics.ts'

// Compress the approach, but leave enough depth to distinguish all four pin rows.
// Vary the board width continuously so the alley, hit test and replay agree.
export const view={w:136,h:200}
const deck=688,near=178,join=88,far=14
const depth=(y:number)=>y<deck?near+(join-near)*y/deck:join+(far-join)*(y-deck)/(lane.end-deck)
const distance=(sy:number)=>sy>join?(sy-near)*deck/(join-near):deck+(sy-join)*(lane.end-deck)/(far-join)
const across=(sy:number)=>1.16+sy*.007

export const laneWidth=(half:number,sy=near)=>half*2*across(sy)
export function toScreen(x:number,y:number){
  const sy=depth(y)
  return {x:view.w/2+x*across(sy),y:sy}
}
export const toLane=(x:number,y:number)=>({x:(x-view.w/2)/across(y),y:distance(y)})

const tenth=(value:number)=>Math.round(value*10)/10

/** The aim whose straight line runs from the ball through a touched point. */
export function aimThrough(x:number,point:{x:number;y:number}){
  return point.y<40?null:tenth(clamp(x+(point.x-x)*lane.head/point.y,limits.aim))
}
export const position=(value:number)=>tenth(clamp(value,limits.x))
export const aimed=(value:number)=>tenth(clamp(value,limits.aim))
