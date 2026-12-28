import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {jigsawApi} from '../../../lib/jigsaw/api'

export const dynamic='force-dynamic'

export async function POST(request:Request){
  return jigsawApi(request,env.DB,await getChatGPTUser(),env.OPENAI_API_KEY)
}
