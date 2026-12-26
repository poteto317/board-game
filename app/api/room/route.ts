import { env } from 'cloudflare:workers'
import { roomApi } from '../../../lib/rooms'

export const dynamic = 'force-dynamic'
export async function POST(request:Request) {
  return roomApi(request, env.DB)
}

