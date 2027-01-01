import {runLeague} from '../levels/league.mjs'
import {setup} from './setup.mjs'

await runLeague(setup,process.argv.slice(2))
