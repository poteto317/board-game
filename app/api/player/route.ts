import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {playerApi} from '../../../lib/player/api'

export const dynamic='force-dynamic'

export async function GET(request:Request){
  return playerApi(request,env.DB,await getChatGPTUser())
}
export async function POST(request:Request){
  return playerApi(request,env.DB,await getChatGPTUser())
}
