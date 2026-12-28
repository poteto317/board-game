import {lessons as poker} from '../poker/lessons.ts'
import {lessons as daifugo} from '../daifugo/lessons.ts'
import {lessons as mahjong} from '../mahjong/lessons.ts'
import type {Kind} from '../game.ts'
import type {Lesson} from './model.ts'
import {reversi,gomoku} from './short.ts'
import {chess} from './chess.ts'
import {shogi} from './shogi.ts'
import {go} from './go.ts'

export const courses:Record<Kind,Lesson[]>={reversi,gomoku,chess,shogi,go}
export const allCourses={...courses,mahjong,daifugo,poker}
