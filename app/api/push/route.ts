import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {pushApi} from '../../../lib/push/api'

export const dynamic='force-dynamic'
export async function POST(request:Request){
  return pushApi(request,env.DB,await getChatGPTUser(),env.BANBIYORI_PUSH)
}
