export type Sport = 'football' | 'futsal' | 'basketball'
export type MatchStatus = 'live' | 'finished'
export type EventKind = 'goal' | 'yellow' | 'red' | 'foul' | 'penalty' | 'substitution' | 'note'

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

export type BoardBall = {
  x: number
  y: number
}

export type Team = {
  id: string
  name: string
  color: string
  logo?: string
  formation: string
  players: Player[]
}

export type BoardState = {
  id: string
  sport: Sport
  teams: [Team, Team]
  marks: BoardMark[]
  ball?: BoardBall
}

export type MatchClock = {
  elapsedMs: number
  runningSince?: string
  period: number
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
  period?: number
}

export type Match = {
  id: string
  clientId: string
  ownerId?: string
  sport: Sport
  teams: [Team, Team]
  events: MatchEvent[]
  boardMarks?: BoardMark[]
  clock?: MatchClock
  postMatchNote?: string
  status: MatchStatus
  startedAt: string
  finishedAt?: string
  createdAt: string
  updatedAt: string
}

export type ScenarioPlayerState = {
  teamIndex: 0 | 1
  playerId: string
  x: number
  y: number
  onField: boolean
}

export type ScenarioStep = {
  id: string
  players: ScenarioPlayerState[]
  ball?: BoardBall
  marks: BoardMark[]
  label: string
}

export type Scenario = {
  id: string
  clientId: string
  ownerId?: string
  sport: Sport
  title: string
  presetKey?: string
  tags: string[]
  favorite?: boolean
  teams: [Team, Team]
  steps: ScenarioStep[]
  stepIndex: number
  createdAt: string
  updatedAt: string
  lastUsedAt?: string
  deletedAt?: string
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
  note: 'Nota tática',
}

export const eventSymbols: Record<EventKind, string> = {
  goal: '●',
  yellow: '▰',
  red: '▰',
  foul: '!',
  penalty: '◉',
  substitution: '↔',
  note: '✎',
}

export function periodsForSport(sport: Sport): number {
  return sport === 'basketball' ? 4 : 2
}

export function periodLabel(sport: Sport, period: number): string {
  return sport === 'basketball' ? `${period}º período` : `${period}º tempo`
}

export function clockElapsedMs(match: Match, now = Date.now()): number {
  if (!match.clock) return Math.max(0, now - new Date(match.startedAt).getTime())
  const running = match.clock.runningSince ? Math.max(0, now - new Date(match.clock.runningSince).getTime()) : 0
  return match.clock.elapsedMs + running
}

export function formatClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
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

export function applyScenarioStepToTeams(teams: [Team, Team], step: ScenarioStep): [Team, Team] {
  const stateByKey = new Map(step.players.map((state) => [`${state.teamIndex}:${state.playerId}`, state]))
  return teams.map((team, teamIndex) => ({
    ...team,
    players: team.players.map((player) => {
      const state = stateByKey.get(`${teamIndex}:${player.id}`)
      if (!state) return player
      return { ...player, x: state.x, y: state.y, starter: state.onField }
    }),
  })) as [Team, Team]
}

export function snapshotScenarioPlayers(teams: [Team, Team]): ScenarioPlayerState[] {
  return teams.flatMap((team, teamIndex) =>
    team.players.map((player) => ({
      teamIndex: teamIndex as 0 | 1,
      playerId: player.id,
      x: player.x,
      y: player.y,
      onField: player.starter !== false,
    })),
  )
}
