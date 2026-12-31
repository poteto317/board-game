// Each whole step is a fixed policy. Intermediate IDs draw once per move.
export const interval=4096
export const stages=[
  {depth:1,end:6,nodes:8000,noise:230},
  {depth:2,end:8,nodes:24000,noise:48},
  {depth:3,end:10,nodes:90000,noise:12},
  {depth:5,end:12,nodes:200000,noise:4},
  {depth:7,end:14,nodes:420000,noise:2},
  {depth:9,end:16,nodes:950000,noise:1}
] as const

// Each open interval mixes its lower boundary with the indicated stage.
// After the deepest setting, interpolate back toward stage 3. This spans
// the top band in one smooth sweep without duplicating either pure policy.
export const nextStage=[1,2,3,4,5,3] as const
