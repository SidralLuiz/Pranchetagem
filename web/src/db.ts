import Dexie, { type Table } from 'dexie'
import type { Match, MatchEvent } from './model'

class MatchDatabase extends Dexie {
  matches!: Table<Match, string>
}

export const database = new MatchDatabase('pranchetagem-local')
database.version(1).stores({ matches: 'id, status, updatedAt' })

export const pendingEventKey = 'pranchetagem-pending-event'

export async function recoverInterruptedEvent(): Promise<void> {
  const pending = localStorage.getItem(pendingEventKey)
  if (!pending) return

  try {
    const journal = JSON.parse(pending) as { matchId: string; event: MatchEvent }
    const match = await database.matches.get(journal.matchId)
    if (!match) {
      const { track } = await import('./telemetry')
      track('offline_data_lost', { matchId: journal.matchId, eventId: journal.event.id })
    } else if (!match.events.some((event) => event.id === journal.event.id)) {
      await database.matches.put({ ...match, events: [...match.events, journal.event], updatedAt: journal.event.createdAt })
    }
  } catch {
    const { track } = await import('./telemetry')
    track('offline_data_lost', { reason: 'event_recovery_failed' })
  } finally {
    localStorage.removeItem(pendingEventKey)
  }
}