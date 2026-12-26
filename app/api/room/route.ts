import { notifications } from '../../../lib/push/send'
import { env,waitUntil } from 'cloudflare:workers'
import { getChatGPTUser } from '../../chatgpt-auth'
import { actorFor } from '../../../lib/player/access'
import { profileHeader } from '../../../lib/player/identity'
import { roomApi } from '../../../lib/rooms'

export const dynamic = 'force-dynamic'
export async function POST(request:Request) {
  const user=request.headers.has(profileHeader)?await getChatGPTUser():null
  return roomApi(request, env.DB,await actorFor(user),notifications(env.DB,env.BANBIYORI_PUSH,waitUntil))
}
