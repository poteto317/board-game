import {env} from 'cloudflare:workers'
import {getChatGPTUser} from '../../chatgpt-auth'
import {friendsApi} from '../../../lib/friends/api'

export const dynamic='force-dynamic'
export async function POST(request:Request){
  return friendsApi(request,env.DB,await getChatGPTUser())
}
