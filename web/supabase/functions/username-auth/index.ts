const encoder = new TextEncoder()
const MAX_BODY_BYTES = 4096
const PLACEHOLDER_EMAIL_DOMAIN = 'accounts.pranchetagem.invalid'
const USERNAME_PATTERN = /^[a-z0-9][a-z0-9._-]{2,31}$/

type JsonRecord = Record<string, unknown>
type UsernameAuthSession = {
  access_token: string
  refresh_token: string
}

class AuthError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code)
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readKeyMap(name: string): JsonRecord | null {
  const raw = Deno.env.get(name)
  if (!raw) return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isRecord(parsed)) return parsed
  } catch {
    console.error(`username-auth environment variable ${name} is not valid JSON`)
  }
  return null
}

function normalizedUsername(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const username = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '.')
  return USERNAME_PATTERN.test(username) ? username : null
}

function configuration() {
  const url = Deno.env.get('SUPABASE_URL')
  const secretKeys = readKeyMap('SUPABASE_SECRET_KEYS')
  const publishableKeys = readKeyMap('SUPABASE_PUBLISHABLE_KEYS')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    ?? (typeof secretKeys?.default === 'string' ? secretKeys.default : undefined)
  const publicKeys = [
    Deno.env.get('SUPABASE_ANON_KEY'),
    Deno.env.get('SUPABASE_PUBLISHABLE_KEY'),
    ...Object.values(publishableKeys ?? {}).filter((key): key is string => typeof key === 'string'),
  ]
    .filter((key): key is string => Boolean(key))
  const rateSecret = Deno.env.get('RATE_LIMIT_HMAC_KEY')
  const missing: string[] = []
  if (!url) missing.push('SUPABASE_URL')
  if (!serviceKey) missing.push('SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEYS.default')
  if (!publicKeys.length) missing.push('SUPABASE_ANON_KEY, SUPABASE_PUBLISHABLE_KEY, or SUPABASE_PUBLISHABLE_KEYS')
  if (!rateSecret || rateSecret.length < 32) missing.push('RATE_LIMIT_HMAC_KEY (at least 32 characters)')
  if (!url || !serviceKey || !publicKeys.length || !rateSecret || rateSecret.length < 32) {
    console.error('username-auth configuration is missing:', missing.join(', '))
    throw new AuthError(503, 'server_configuration')
  }
  return { url, serviceKey, publicKeys, rateSecret }
}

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

function jsonResponse(body: JsonRecord, status: number, origin: string | null): Response {
  const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  if (origin && allowedOrigins().includes(origin)) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS')
    headers.set('Access-Control-Allow-Headers', 'apikey, authorization, content-type, x-client-info')
    headers.set('Vary', 'Origin')
  }
  return new Response(JSON.stringify(body), { status, headers })
}

async function readJson(request: Request): Promise<JsonRecord> {
  if (!request.body) throw new AuthError(400, 'invalid_request')
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_BODY_BYTES) {
      await reader.cancel()
      throw new AuthError(413, 'payload_too_large')
    }
    chunks.push(value)
  }
  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new AuthError(400, 'invalid_request')
  }
  if (!isRecord(parsed)) throw new AuthError(400, 'invalid_request')
  return parsed
}

function clientAddress(request: Request): string {
  return request.headers.get('cf-connecting-ip')
    ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim()
    ?? 'unknown'
}

async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const digest = await crypto.subtle.sign('HMAC', key, encoder.encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function rateAllowed(
  action: string,
  identity: string,
  limit: number,
  windowSeconds: number,
  config: ReturnType<typeof configuration>,
): Promise<boolean> {
  const keyHash = await hmac(`${action}:${identity}`, config.rateSecret)
  const result = await fetch(`${config.url}/rest/v1/rpc/consume_username_auth_rate_limit`, {
    method: 'POST',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_key_hash: keyHash, p_limit: limit, p_window_seconds: windowSeconds }),
  })
  if (!result.ok) throw new AuthError(503, 'rate_limit_unavailable')
  const allowed: unknown = await result.json()
  if (typeof allowed !== 'boolean') throw new AuthError(503, 'rate_limit_unavailable')
  return allowed
}

async function adminRequest(
  path: string,
  config: ReturnType<typeof configuration>,
  init: RequestInit = {},
): Promise<Response> {
  return fetch(`${config.url}/auth/v1/admin/${path}`, {
    ...init,
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      ...init.headers,
    },
  })
}

async function safeAuthErrorDetails(response: Response): Promise<string> {
  let payload: unknown
  try {
    payload = await response.clone().json()
  } catch {
    return 'unreadable_error_response'
  }
  if (!isRecord(payload)) return 'unknown_error_response'

  const code = typeof payload.code === 'string' ? payload.code : ''
  const message = typeof payload.message === 'string'
    ? payload.message
    : typeof payload.msg === 'string' ? payload.msg : ''
  const safeMessage = message
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 200)
  return [code, safeMessage].filter(Boolean).join(': ') || 'unknown_error_response'
}

async function getProfileId(username: string, config: ReturnType<typeof configuration>): Promise<string | null> {
  const query = new URLSearchParams({ username: `eq.${username}`, select: 'id', limit: '1' })
  const result = await fetch(`${config.url}/rest/v1/profiles?${query}`, {
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
    },
  })
  if (!result.ok) throw new AuthError(503, 'account_lookup_unavailable')
  const rows: unknown = await result.json()
  if (!Array.isArray(rows) || !rows.length || !isRecord(rows[0]) || typeof rows[0].id !== 'string') return null
  return rows[0].id
}

async function getCreatedUserId(response: Response): Promise<string> {
  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    throw new AuthError(503, 'account_creation_failed')
  }
  if (!isRecord(payload)) throw new AuthError(503, 'account_creation_failed')
  const user = isRecord(payload.user) ? payload.user : payload
  if (typeof user.id !== 'string') throw new AuthError(503, 'account_creation_failed')
  return user.id
}

async function setProfileUsername(
  userId: string,
  username: string,
  config: ReturnType<typeof configuration>,
): Promise<void> {
  const query = new URLSearchParams({
    id: `eq.${userId}`,
    username: 'is.null',
    select: 'id',
  })
  const result = await fetch(`${config.url}/rest/v1/profiles?${query}`, {
    method: 'PATCH',
    headers: {
      apikey: config.serviceKey,
      Authorization: `Bearer ${config.serviceKey}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: JSON.stringify({ username }),
  })
  if (result.status === 409) throw new AuthError(409, 'username_unavailable')
  if (!result.ok) {
    console.error('username-auth profile finalization failed with status', result.status)
    throw new AuthError(503, 'account_finalization_failed')
  }
  let rows: unknown
  try {
    rows = await result.json()
  } catch {
    throw new AuthError(503, 'account_finalization_failed')
  }
  if (!Array.isArray(rows) || rows.length !== 1 || !isRecord(rows[0]) || rows[0].id !== userId) {
    throw new AuthError(503, 'account_finalization_failed')
  }
}

async function deleteAuthUser(userId: string, config: ReturnType<typeof configuration>): Promise<void> {
  const result = await adminRequest(`users/${encodeURIComponent(userId)}`, config, { method: 'DELETE' })
  if (!result.ok) {
    console.error('username-auth failed to remove an incomplete account', {
      status: result.status,
      details: await safeAuthErrorDetails(result),
    })
  }
}

async function getAuthEmail(userId: string, config: ReturnType<typeof configuration>): Promise<string | null> {
  const result = await adminRequest(`users/${encodeURIComponent(userId)}`, config)
  if (!result.ok) throw new AuthError(503, 'account_lookup_unavailable')
  const payload: unknown = await result.json()
  if (!isRecord(payload)) throw new AuthError(503, 'account_lookup_unavailable')
  const user = isRecord(payload.user) ? payload.user : payload
  return typeof user.email === 'string' ? user.email : null
}

async function createAuthSession(
  email: string,
  password: string,
  publicKey: string,
  config: ReturnType<typeof configuration>,
): Promise<UsernameAuthSession | null> {
  const result = await fetch(`${config.url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: publicKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })
  if (result.status === 400 || result.status === 401) return null
  if (!result.ok) throw new AuthError(503, 'auth_service_unavailable')
  const session: unknown = await result.json()
  if (!isRecord(session) || typeof session.access_token !== 'string' || typeof session.refresh_token !== 'string') {
    throw new AuthError(503, 'auth_service_unavailable')
  }
  return { access_token: session.access_token, refresh_token: session.refresh_token }
}

async function signIn(
  username: string,
  password: string,
  publicKey: string,
  config: ReturnType<typeof configuration>,
): Promise<UsernameAuthSession> {
  const userId = await getProfileId(username, config)
  const email = userId
    ? await getAuthEmail(userId, config)
    : `not-found@${PLACEHOLDER_EMAIL_DOMAIN}`
  const session = email ? await createAuthSession(email, password, publicKey, config) : null
  if (!userId || !session) throw new AuthError(401, 'invalid_credentials')
  return session
}

async function createAccount(
  username: string,
  displayName: string,
  password: string,
  publicKey: string,
  config: ReturnType<typeof configuration>,
): Promise<UsernameAuthSession> {
  if (await getProfileId(username, config)) throw new AuthError(409, 'username_unavailable')

  const email = `${username}@${PLACEHOLDER_EMAIL_DOMAIN}`
  const bootstrapEmail = `username-auth-${crypto.randomUUID()}@bootstrap.pranchetagem.invalid`
  const created = await adminRequest('users', config, {
    method: 'POST',
    body: JSON.stringify({
      email: bootstrapEmail,
      password,
      email_confirm: true,
      user_metadata: { display_name: displayName, username, must_change_password: false },
    }),
  })
  if (!created.ok) {
    if (created.status === 409 || created.status === 422) {
      if (await getProfileId(username, config)) throw new AuthError(409, 'username_unavailable')
    }
    console.error('username-auth account creation failed', {
      status: created.status,
      details: await safeAuthErrorDetails(created),
    })
    throw new AuthError(400, 'account_creation_failed')
  }

  let userId: string
  try {
    userId = await getCreatedUserId(created)
  } catch (error) {
    console.error('username-auth created account response did not contain a user id')
    throw error
  }
  try {
    const finalized = await adminRequest(`users/${encodeURIComponent(userId)}`, config, {
      method: 'PUT',
      body: JSON.stringify({
        email,
        email_confirm: true,
        app_metadata: { provider: 'email', providers: ['email'], username_auth: true },
      }),
    })
    if (!finalized.ok) {
      console.error('username-auth account finalization failed', {
        status: finalized.status,
        details: await safeAuthErrorDetails(finalized),
      })
      if (finalized.status === 409 || finalized.status === 422) {
        throw new AuthError(409, 'username_unavailable')
      }
      throw new AuthError(503, 'account_finalization_failed')
    }

    await setProfileUsername(userId, username, config)
  } catch (error) {
    try {
      await deleteAuthUser(userId, config)
    } catch {
      console.error('username-auth cleanup request failed for an incomplete account')
    }
    throw error
  }

  const session = await createAuthSession(email, password, publicKey, config)
  if (!session) throw new AuthError(503, 'account_created_signin_failed')
  return session
}

Deno.serve(async (request: Request): Promise<Response> => {
  const origin = request.headers.get('origin')
  if (request.method === 'OPTIONS') {
    if (!origin || !allowedOrigins().includes(origin)) return jsonResponse({ error: 'origin_not_allowed' }, 403, null)
    return jsonResponse({}, 200, origin)
  }
  if (request.method !== 'POST') return jsonResponse({ error: 'method_not_allowed' }, 405, origin)
  if (!origin || !allowedOrigins().includes(origin)) return jsonResponse({ error: 'origin_not_allowed' }, 403, null)
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return jsonResponse({ error: 'unsupported_media_type' }, 415, origin)
  }

  let config: ReturnType<typeof configuration>
  try {
    config = configuration()
  } catch (error) {
    if (error instanceof AuthError) return jsonResponse({ error: error.code }, error.status, origin)
    throw error
  }

  const suppliedKey = request.headers.get('apikey')
  const publicKey = config.publicKeys.find((key) => key === suppliedKey)
  if (!publicKey) return jsonResponse({ error: 'unauthorized' }, 401, origin)

  try {
    const body = await readJson(request)
    const action = body.action
    const username = normalizedUsername(body.username)
    if (!username) throw new AuthError(400, 'invalid_username')

    const address = clientAddress(request)
    if (action === 'sign-up') {
      const displayName = typeof body.displayName === 'string' ? body.displayName.trim() : ''
      const password = body.password
      if (!displayName || displayName.length > 40 || /[\u0000-\u001f]/.test(displayName)) {
        throw new AuthError(400, 'invalid_display_name')
      }
      if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
        throw new AuthError(400, 'password_too_short')
      }
      if (!await rateAllowed('signup-ip', address, 8, 3600, config)
        || !await rateAllowed('signup-username', username, 3, 3600, config)) {
        throw new AuthError(429, 'rate_limited')
      }
      const session = await createAccount(username, displayName, password, publicKey, config)
      return jsonResponse(session, 200, origin)
    }

    if (action === 'sign-in') {
      const password = body.password
      if (typeof password !== 'string' || password.length < 1 || password.length > 128) {
        throw new AuthError(400, 'invalid_credentials')
      }
      if (!await rateAllowed('signin-ip', address, 60, 900, config)
        || !await rateAllowed('signin-username', `${address}:${username}`, 10, 900, config)) {
        throw new AuthError(429, 'rate_limited')
      }
      const session = await signIn(username, password, publicKey, config)
      return jsonResponse(session, 200, origin)
    }

    throw new AuthError(400, 'invalid_action')
  } catch (error) {
    if (error instanceof AuthError) return jsonResponse({ error: error.code }, error.status, origin)
    console.error('username-auth request failed')
    return jsonResponse({ error: 'service_unavailable' }, 503, origin)
  }
})
