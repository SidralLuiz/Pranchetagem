const encoder = new TextEncoder()
const MAX_BODY_BYTES = 220_000
const MAX_SNAPSHOT_BYTES = 180_000
const SESSION_TTL_MS = 8 * 60 * 60 * 1000

type JsonRecord = Record<string, unknown>

function allowedOrigins(): string[] {
  const origins = (Deno.env.get('APP_ORIGINS') ?? '').split(',').map((origin) => origin.trim()).filter(Boolean)
  return origins.filter((origin) => {
    try {
      const parsed = new URL(origin)
      const localHttp = parsed.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(parsed.hostname)
      return origin !== '*' && parsed.origin === origin && (parsed.protocol === 'https:' || localHttp)
    } catch {
      return false
    }
  })
}

function response(body: JsonRecord, status: number, origin: string | null): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  if (origin && allowedOrigins().includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'apikey, content-type')
    headers.set('Vary', 'Origin')
  }
  return new Response(JSON.stringify(body), { status, headers })
}

async function readJson(request: Request): Promise<JsonRecord> {
  if (!request.body) throw new Error('invalid_body')
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BODY_BYTES) {
      await reader.cancel()
      throw new Error('body_too_large')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid_body')
  return parsed as JsonRecord
}

async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function clientAddress(request: Request): string {
  return request.headers.get('cf-connecting-ip')
    ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? 'unknown'
}

async function rateAllowed(request: Request, action: string, limit: number, windowSeconds: number): Promise<boolean> {
  const baseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  const rateSecret = Deno.env.get('RATE_LIMIT_HMAC_KEY')
  if (!baseUrl || !serviceKey || !rateSecret) throw new Error('server_configuration')
  const keyHash = await hmac(`${action}:${clientAddress(request)}`, rateSecret)
  const result = await fetch(`${baseUrl}/rest/v1/rpc/consume_live_match_share_rate_limit`, {
    method: 'POST',
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_key_hash: keyHash, p_limit: limit, p_window_seconds: windowSeconds }),
  })
  if (!result.ok) throw new Error('rate_limit_unavailable')
  return result.json() as Promise<boolean>
}

async function databaseRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const baseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!baseUrl || !serviceKey) throw new Error('server_configuration')
  return fetch(`${baseUrl}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
      ...init.headers,
    },
  })
}

async function findShare(column: 'reader_token_hash' | 'writer_token_hash', hash: string): Promise<JsonRecord | null> {
  const query = new URLSearchParams({ [column]: `eq.${hash}`, select: 'id,match_id,snapshot,expires_at', limit: '1' })
  const result = await databaseRequest(`live_match_shares?${query}`, { method: 'GET' })
  if (!result.ok) throw new Error('database_unavailable')
  const rows = await result.json() as JsonRecord[]
  return rows[0] ?? null
}

function validToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
}

function validSnapshot(snapshot: unknown, matchId: unknown): snapshot is JsonRecord {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return false
  const value = snapshot as JsonRecord
  if (typeof matchId !== 'string' || matchId.length < 1 || matchId.length > 100 || value.id !== matchId) return false
  if (!['football', 'futsal', 'basketball'].includes(String(value.sport))) return false
  if (!['live', 'finished'].includes(String(value.status))) return false
  if (typeof value.startedAt !== 'string' || Number.isNaN(Date.parse(value.startedAt))) return false
  if (typeof value.updatedAt !== 'string' || Number.isNaN(Date.parse(value.updatedAt))) return false
  if (!Array.isArray(value.events) || value.events.length > 500 || !Array.isArray(value.teams) || value.teams.length !== 2) return false
  const teamIds = new Set<string>()
  for (const candidate of value.teams) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) return false
    const team = candidate as JsonRecord
    if (typeof team.id !== 'string' || !team.id || teamIds.has(team.id)) return false
    teamIds.add(team.id)
    if (typeof team.name !== 'string' || team.name.length > 80) return false
    if (typeof team.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(team.color)) return false
    if (typeof team.formation !== 'string' || team.formation.length > 20) return false
    if (team.logo !== undefined) return false
    if (!Array.isArray(team.players) || team.players.length > 40) return false
    for (const candidatePlayer of team.players) {
      if (!candidatePlayer || typeof candidatePlayer !== 'object' || Array.isArray(candidatePlayer)) return false
      const player = candidatePlayer as JsonRecord
      if (typeof player.id !== 'string' || typeof player.name !== 'string' || player.name.length > 80) return false
      if (!Number.isInteger(player.number) || Number(player.number) < 0 || Number(player.number) > 99) return false
      if (typeof player.x !== 'number' || !Number.isFinite(player.x) || player.x < 0 || player.x > 100) return false
      if (typeof player.y !== 'number' || !Number.isFinite(player.y) || player.y < 0 || player.y > 100) return false
      if (player.starter !== undefined && typeof player.starter !== 'boolean') return false
    }
  }
  const eventKinds = new Set(['goal', 'yellow', 'red', 'foul', 'penalty', 'substitution'])
  for (const candidateEvent of value.events) {
    if (!candidateEvent || typeof candidateEvent !== 'object' || Array.isArray(candidateEvent)) return false
    const event = candidateEvent as JsonRecord
    if (typeof event.id !== 'string' || typeof event.clientId !== 'string' || !eventKinds.has(String(event.kind))) return false
    if (typeof event.teamId !== 'string' || !teamIds.has(event.teamId)) return false
    if (typeof event.teamName !== 'string' || event.teamName.length > 80) return false
    if (typeof event.playerName !== 'string' || event.playerName.length > 120) return false
    if (typeof event.createdAt !== 'string' || Number.isNaN(Date.parse(event.createdAt))) return false
    if (!Number.isInteger(event.minute) || Number(event.minute) < 0 || Number(event.minute) > 1000) return false
  }
  if (value.boardMarks !== undefined) {
    if (!Array.isArray(value.boardMarks) || value.boardMarks.length > 300) return false
    let totalPoints = 0
    for (const candidateMark of value.boardMarks) {
      if (!candidateMark || typeof candidateMark !== 'object' || Array.isArray(candidateMark)) return false
      const mark = candidateMark as JsonRecord
      if (!['freehand', 'line', 'arrow'].includes(String(mark.kind))) return false
      if (typeof mark.color !== 'string' || !/^#[0-9a-f]{6}$/i.test(mark.color)) return false
      if (!Array.isArray(mark.points) || mark.points.length < 2 || mark.points.length > 1000) return false
      totalPoints += mark.points.length
      if (totalPoints > 5000) return false
      for (const point of mark.points) {
        if (!point || typeof point !== 'object' || Array.isArray(point)) return false
        const coordinates = point as JsonRecord
        if (typeof coordinates.x !== 'number' || coordinates.x < 0 || coordinates.x > 100) return false
        if (typeof coordinates.y !== 'number' || coordinates.y < 0 || coordinates.y > 100) return false
      }
    }
  }
  return encoder.encode(JSON.stringify(snapshot)).byteLength <= MAX_SNAPSHOT_BYTES
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    if (!origin || !allowedOrigins().includes(origin)) return response({ error: 'origin_not_allowed' }, 403, null)
    return response({}, 200, origin)
  }
  if (request.method !== 'POST') return response({ error: 'method_not_allowed' }, 405, origin)
  if (!origin || !allowedOrigins().includes(origin)) return response({ error: 'origin_not_allowed' }, 403, null)
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return response({ error: 'unsupported_media_type' }, 415, origin)

  const expectedApiKey = Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY')
  if (!expectedApiKey || request.headers.get('apikey') !== expectedApiKey) return response({ error: 'unauthorized' }, 401, origin)

  let body: JsonRecord
  try {
    body = await readJson(request)
  } catch (error) {
    const tooLarge = error instanceof Error && error.message === 'body_too_large'
    return response({ error: tooLarge ? 'payload_too_large' : 'invalid_request' }, tooLarge ? 413 : 400, origin)
  }

  const action = body.action
  if (!['create', 'update', 'read', 'close'].includes(String(action))) return response({ error: 'invalid_action' }, 400, origin)
  const rateSettings: Record<string, [number, number]> = {
    create: [10, 3600],
    update: [120, 60],
    read: [120, 60],
    close: [10, 60],
  }
  try {
    const [limit, windowSeconds] = rateSettings[String(action)]
    if (!await rateAllowed(request, String(action), limit, windowSeconds)) return response({ error: 'rate_limited' }, 429, origin)

    if (action === 'create') {
      const { readerToken, writerToken, matchId, snapshot } = body
      if (!validToken(readerToken) || !validToken(writerToken) || readerToken === writerToken || !validSnapshot(snapshot, matchId)) {
        return response({ error: 'invalid_share' }, 400, origin)
      }
      const now = new Date()
      const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString()
      const cleanup = await databaseRequest(`live_match_shares?expires_at=lt.${encodeURIComponent(now.toISOString())}`, { method: 'DELETE' })
      if (!cleanup.ok) throw new Error('database_unavailable')
      const inserted = await databaseRequest('live_match_shares', {
        method: 'POST',
        body: JSON.stringify({
          match_id: matchId,
          reader_token_hash: await sha256(readerToken),
          writer_token_hash: await sha256(writerToken),
          snapshot,
          created_at: now.toISOString(),
          updated_at: now.toISOString(),
          expires_at: expiresAt,
        }),
      })
      if (!inserted.ok) throw new Error('database_unavailable')
      return response({ expiresAt }, 201, origin)
    }

    if (action === 'read') {
      if (!validToken(body.readerToken)) return response({ error: 'invalid_share' }, 400, origin)
      const share = await findShare('reader_token_hash', await sha256(body.readerToken))
      if (!share || new Date(String(share.expires_at)).getTime() <= Date.now()) return response({ error: 'share_expired' }, 410, origin)
      return response({ match: share.snapshot, expiresAt: share.expires_at }, 200, origin)
    }

    if (action === 'update') {
      if (!validToken(body.writerToken) || !validSnapshot(body.snapshot, body.matchId)) return response({ error: 'invalid_share' }, 400, origin)
      const share = await findShare('writer_token_hash', await sha256(body.writerToken))
      if (!share || share.match_id !== body.matchId || new Date(String(share.expires_at)).getTime() <= Date.now()) {
        return response({ error: 'share_expired' }, 410, origin)
      }
      const updated = await databaseRequest(`live_match_shares?id=eq.${encodeURIComponent(String(share.id))}`, {
        method: 'PATCH',
        body: JSON.stringify({ snapshot: body.snapshot, updated_at: new Date().toISOString() }),
      })
      if (!updated.ok) throw new Error('database_unavailable')
      return response({ ok: true }, 200, origin)
    }

    if (!validToken(body.writerToken)) return response({ error: 'invalid_share' }, 400, origin)
    const closed = await databaseRequest(`live_match_shares?writer_token_hash=eq.${await sha256(body.writerToken)}`, { method: 'DELETE' })
    if (!closed.ok) throw new Error('database_unavailable')
    return response({ ok: true }, 200, origin)
  } catch {
    return response({ error: 'service_unavailable' }, 503, origin)
  }
})