export type Sport = 'football' | 'futsal' | 'basketball'
export type MatchStatus = 'live' | 'finished'
export type EventKind = 'goal' | 'yellow' | 'red' | 'foul' | 'penalty' | 'substitution'

export type Player = {
  id: string
  name: string
  number: number
  x: number
  y: number
  starter?: boolean
}

export type BoardMark = {
  id: string
  kind: 'freehand' | 'line' | 'arrow'
  color: string
  points: Array<{ x: number; y: number }>
}

export type Team = {
  id: string
  name: string
  color: string
  logo?: string
  formation: string
  players: Player[]
}

export type MatchEvent = {
  id: string
  clientId: string
  kind: EventKind
  teamId: string
  teamName: string
  playerName: string
  detail?: string
  createdAt: string
  minute: number
}

export type Match = {
  id: string
  clientId: string
  ownerId?: string
  sport: Sport
  teams: [Team, Team]
  events: MatchEvent[]
  boardMarks?: BoardMark[]
  status: MatchStatus
  startedAt: string
  finishedAt?: string
  createdAt: string
  updatedAt: string
}

export const sportNames: Record<Sport, string> = {
  football: 'Futebol',
  futsal: 'Futsal',
  basketball: 'Basquete',
}

export const formationOptions: Record<Sport, string[]> = {
  football: ['4-3-3', '4-4-2', '3-5-2'],
  futsal: ['3-1', '2-2', '1-2-1'],
  basketball: ['2-1-2', '1-2-2', '3-2'],
}

export const eventLabels: Record<EventKind, string> = {
  goal: 'Gol',
  yellow: 'Amarelo',
  red: 'Vermelho',
  foul: 'Falta',
  penalty: 'Pênalti',
  substitution: 'Substituição',
}

export const eventSymbols: Record<EventKind, string> = {
  goal: '●',
  yellow: '▰',
  red: '▰',
  foul: '!',
  penalty: '◉',
  substitution: '↔',
}

export function newId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function createTeam(name: string, color: string, formation: string, sport: Sport, logo?: string, away = false): Team {
  const rows = formation.split('-').map(Number)
  const positions: Array<{ x: number; y: number }> = []
  const hasGoalkeeper = sport !== 'basketball'
  if (hasGoalkeeper) positions.push({ x: 50, y: 90 })

  const rowYs = sport === 'football' ? [72, 50, 28] : rows.length === 3 ? [68, 50, 32] : [68, 32]
  rows.forEach((count, rowIndex) => {
    const y = rowYs[rowIndex] ?? 50
    for (let index = 0; index < count; index += 1) {
      positions.push({ x: ((index + 1) * 100) / (count + 1), y })
    }
  })

  const players = positions.map((position, index) => ({
    id: newId(),
    name: `Jogador ${index + 1}`,
    number: index + 1,
    x: sport === 'basketball' ? (away ? position.y * 0.4 + 8 : 92 - position.y * 0.4) : position.x,
    y: sport === 'basketball' ? position.x : away ? 100 - position.y : position.y,
    starter: true,
  }))

  return { id: newId(), name, color, logo, formation, players }
}

export function scoreFor(match: Match, teamId: string): number {
  return match.events.filter((event) => event.kind === 'goal' && event.teamId === teamId).length
}