import type { Match } from './model'

export type ShareStatus = 'connecting' | 'connected' | 'error'
type ShareAction = 'create' | 'update' | 'read' | 'close'

class ShareApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

function configuration(): { url: string; key: string } {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) throw new Error('Configure o URL e a chave pública Supabase para compartilhar partidas.')
  const parsedUrl = new URL(url)
  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost' && parsedUrl.hostname !== '127.0.0.1') {
    throw new Error('A URL Supabase de produção precisa usar HTTPS.')
  }
  return { url: parsedUrl.origin, key }
}

async function callFunction<T>(action: ShareAction, payload: Record<string, unknown>): Promise<T> {
  const { url, key } = configuration()
  let response: Response
  try {
    response = await fetch(`${url}/functions/v1/live-match-share`, {
      method: 'POST',
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...payload }),
    })
  } catch {
    throw new ShareApiError('Serviço de compartilhamento indisponível.', 0)
  }
  if (!response.ok) {
    const error = await response.json().catch(() => null) as { error?: string } | null
    throw new ShareApiError(error?.error || 'Não foi possível compartilhar a partida.', response.status)
  }
  return response.json() as Promise<T>
}

function createCapabilityToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function makeShareUrl(readerToken: string): string {
  const url = new URL(location.href)
  url.searchParams.delete('watch')
  url.hash = new URLSearchParams({ watch: readerToken }).toString()
  return url.toString()
}

function prepareSnapshot(match: Match): Match {
  const snapshot = structuredClone(match)
  delete snapshot.ownerId
  snapshot.teams.forEach((team) => { delete team.logo })
  if (new TextEncoder().encode(JSON.stringify(snapshot)).byteLength > 180_000) {
    throw new Error('A partida excede o limite seguro para compartilhamento.')
  }
  return snapshot
}

export async function startMatchShare(initialMatch: Match, onStatus: (status: ShareStatus) => void) {
  onStatus('connecting')
  const readerToken = createCapabilityToken()
  const writerToken = createCapabilityToken()
  const match = prepareSnapshot(initialMatch)
  const created = await callFunction<{ expiresAt: string }>('create', {
    readerToken,
    writerToken,
    matchId: match.id,
    snapshot: match,
  })
  onStatus('connected')
  let updates = Promise.resolve()

  return {
    url: makeShareUrl(readerToken),
    expiresAt: created.expiresAt,
    publish(nextMatch: Match) {
      const snapshot = prepareSnapshot(nextMatch)
      updates = updates.then(() => callFunction('update', {
        writerToken,
        matchId: snapshot.id,
        snapshot,
      })).then(() => onStatus('connected')).catch(() => onStatus('error'))
    },
    async close() {
      try {
        await callFunction('close', { writerToken })
      } catch {
        onStatus('error')
      }
    },
  }
}

export async function joinMatchShare(readerToken: string, onMatch: (match: Match | null) => void, onStatus: (status: ShareStatus) => void) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(readerToken)) throw new Error('Link de acompanhamento inválido.')
  let active = true
  let polling = false
  let lastUpdatedAt = ''

  const poll = async () => {
    if (!active || polling) return
    polling = true
    try {
      const response = await callFunction<{ match: Match }>('read', { readerToken })
      const snapshot = response.match
      if (snapshot?.id && Array.isArray(snapshot.events) && snapshot.updatedAt !== lastUpdatedAt) {
        lastUpdatedAt = snapshot.updatedAt
        onMatch(snapshot)
      }
      onStatus('connected')
    } catch (error) {
      onStatus('error')
      if (error instanceof ShareApiError && [401, 404, 410].includes(error.status)) {
        onMatch(null)
        active = false
      }
    } finally {
      polling = false
    }
  }

  void poll()
  const timer = window.setInterval(() => void poll(), 2000)
  return async () => {
    active = false
    window.clearInterval(timer)
  }
}