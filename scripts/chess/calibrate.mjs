import {calibrate} from '../levels/calibrate.mjs'
import {player} from './player.mjs'

// "Normal" gets the same speed for its shorter time (255 of 840 ms).
calibrate({player,opponent:'normal',file:process.argv[2],enough:(_,games)=>games===4,
  limitsOf:speed=>({normal:Math.round(speed*255/840),hard:speed})})
