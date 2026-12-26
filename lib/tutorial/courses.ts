import type {Kind} from '../game.ts'
import type {Lesson} from './model.ts'
import {reversi,gomoku} from './short.ts'
import {chess} from './chess.ts'
import {shogi} from './shogi.ts'
import {go} from './go.ts'

export const courses:Record<Kind,Lesson[]>={reversi,gomoku,chess,shogi,go}
