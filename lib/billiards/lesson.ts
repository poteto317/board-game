import type {Game} from './game.ts'
import type {Balls,Shot} from './physics.ts'

/** Ball 1 sits on the line from the cue ball to the bottom right pocket. */
export function practice():{game:Game;shot:Shot}{
  const balls:Balls=Array(16).fill(null)
  balls[0]={x:550,y:200}
  balls[1]={x:775,y:350}
  balls[8]={x:220,y:380}
  const d=Math.sqrt(225*225+150*150)
  return {
    game:{balls,players:1,turn:0,groups:[null,null],hand:false,shots:0,fouls:0,over:false,winner:null},
    shot:{dx:225/d,dy:150/d,power:50}
  }
}
