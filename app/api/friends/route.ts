import {notifications} from '../../../lib/push/send'
import {env,waitUntil} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {friendsApi} from '../../../lib/friends/api'

export const dynamic='force-dynamic'
export async function POST(request:Request){
  return friendsApi(request,env.DB,await getChatGPTUser(),notifications(env.DB,env.BANBIYORI_PUSH,waitUntil))
}
