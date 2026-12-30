import {start,type Game,type Shot} from './game.ts'

/** A throw into the pocket just right of the head pin. */
export function practice():{game:Game;shot:Shot}{
  return {game:start(1),shot:{x:0,aim:2.5,curve:0,power:60}}
}
