import {calibrate,readings} from '../levels/calibrate.mjs'
import {player} from './player.mjs'

// "Strong" finishes most searches early, so it plays itself until enough
// moves have run out of time. The other two never read the clock.
calibrate({player,opponent:'hard',file:process.argv[2],enough:rows=>readings(rows,'hard').length>=100,limitsOf:hard=>({hard})})
