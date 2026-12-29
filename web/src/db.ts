import Dexie, { type Table } from 'dexie'
import type { Match, MatchEvent, Scenario } from './model'

class MatchDatabase extends Dexie {
  matches!: Table<Match, string>
  scenarios!: Table<Scenario, string>
}

export const database = new MatchDatabase('pranchetagem-local')
database.version(1).stores({ matches: 'id, status, updatedAt' })
database.version(2).stores({ matches: 'id, status, updatedAt, ownerId' })
database.version(3).stores({
  matches: 'id, status, updatedAt, ownerId',
  scenarios: 'id, ownerId, sport, updatedAt, deletedAt',
})

export const pendingEventKey = 'pranchetagem-pending-event'

export async function loadMatchesForUser(userId: string): Promise<Match[]> {
  return database.transaction('rw', database.matches, async () => {
    const stored = await database.matches.toArray()
    const legacy = stored.filter((match) => !match.ownerId)
    if (legacy.length) {
      await database.matches.bulkPut(legacy.map((match) => ({ ...match, ownerId: userId })))
    }
    const owned = await database.matches.where('ownerId').equals(userId).toArray()
    return owned.sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
  })
}

export async function loadScenariosForUser(userId: string): Promise<Scenario[]> {
  const owned = await database.scenarios.where('ownerId').equals(userId).toArray()
  return owned
    .filter((scenario) => !scenario.deletedAt)
    .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
}

export async function recoverInterruptedEvent(userId: string): Promise<void> {
  const pending = localStorage.getItem(pendingEventKey)
  if (!pending) return

  try {
    const journal = JSON.parse(pending) as { matchId: string; event: MatchEvent }
    const match = await database.matches.get(journal.matchId)
    if (!match) {
      const { track } = await import('./telemetry')
      track('offline_data_lost', { matchId: journal.matchId, eventId: journal.event.id })
    } else if (match.ownerId !== userId) {
      return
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
