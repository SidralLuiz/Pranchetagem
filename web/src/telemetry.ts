type AnalyticsEvent = {
  id: string
  event_name: string
  client_id: string
  properties: Record<string, unknown>
  created_at: string
}

const queueKey = 'pranchetagem-analytics-queue'
const profileKey = 'pranchetagem-first-session'
const sessionKey = 'pranchetagem-session-opened-at'
const sessionOpenedAt = Number(sessionStorage.getItem(sessionKey) ?? Date.now())
sessionStorage.setItem(sessionKey, String(sessionOpenedAt))

function clientId(): string {
  const existing = localStorage.getItem('pranchetagem-client-id')
  if (existing) return existing
  const created = crypto.randomUUID()
  localStorage.setItem('pranchetagem-client-id', created)
  return created
}

function browserFamily(): string {
  const agent = navigator.userAgent
  if (/iPad|iPhone|iPod/.test(agent)) return 'iOS Safari'
  if (/Android/.test(agent) && /Chrome/.test(agent)) return 'Android Chrome'
  if (/Safari/.test(agent) && !/Chrome/.test(agent)) return 'Safari'
  if (/Firefox/.test(agent)) return 'Firefox'
  if (/Chrome/.test(agent)) return 'Chrome'
  return 'other'
}

function firstSession(): Record<string, unknown> {
  const existing = localStorage.getItem(profileKey)
  if (existing) return JSON.parse(existing) as Record<string, unknown>
  const query = new URLSearchParams(location.search)
  const profile = {
    browser_family: browserFamily(),
    utm_source: query.get('utm_source'),
    ref: document.referrer || query.get('ref'),
    first_session_at: new Date().toISOString(),
  }
  localStorage.setItem(profileKey, JSON.stringify(profile))
  return profile
}

async function flushQueue(): Promise<void> {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key || !navigator.onLine) return

  let queue: AnalyticsEvent[]
  try {
    queue = JSON.parse(localStorage.getItem(queueKey) ?? '[]') as AnalyticsEvent[]
  } catch {
    queue = []
  }

  while (queue.length) {
    try {
      const response = await fetch(`${url}/rest/v1/growth_events`, {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(queue[0]),
      })
      if (!response.ok) break
      queue.shift()
      localStorage.setItem(queueKey, JSON.stringify(queue))
    } catch {
      break
    }
  }
}

export function track(eventName: string, properties: Record<string, unknown> = {}): void {
  const event: AnalyticsEvent = {
    id: crypto.randomUUID(),
    event_name: eventName,
    client_id: clientId(),
    properties: { ...firstSession(), ...properties },
    created_at: new Date().toISOString(),
  }
  try {
    const queue = JSON.parse(localStorage.getItem(queueKey) ?? '[]') as AnalyticsEvent[]
    queue.push(event)
    localStorage.setItem(queueKey, JSON.stringify(queue))
    void flushQueue()
  } catch {
    return
  }
}

export function initializeAnalytics(): void {
  const standalone = matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  if (standalone) track('standalone_open')
  if (!navigator.onLine) track('offline_session_started')
  window.addEventListener('offline', () => track('offline_session_started'))
  window.addEventListener('online', () => void flushQueue())
  void flushQueue()
}

export function sessionDurationMs(): number {
  return Math.max(0, Date.now() - sessionOpenedAt)
}

export function trackInstallAccepted(): void {
  if (localStorage.getItem('pranchetagem-install-accepted')) return
  track('install_accepted')
  localStorage.setItem('pranchetagem-install-accepted', 'true')
}