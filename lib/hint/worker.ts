import type {Position} from '../game.ts'
import {suggest} from './suggest.ts'

self.onmessage=(event:MessageEvent<Position>)=>self.postMessage(suggest(event.data))
