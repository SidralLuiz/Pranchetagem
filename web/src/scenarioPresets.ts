import {
  createTeam,
  newId,
  snapshotScenarioPlayers,
  type BoardBall,
  type BoardMark,
  type Scenario,
  type ScenarioStep,
  type Sport,
  type Team,
} from './model'

export type ScenarioPreset = {
  key: string
  sport: Sport
  title: string
  subtitle: string
  tags: string[]
  homeCountLabel?: string
  awayCountLabel?: string
  build: (ownerId: string) => Scenario
}

function makeMark(kind: BoardMark['kind'], color: string, points: Array<{ x: number; y: number }>): BoardMark {
  return { id: newId(), kind, color, points }
}

function baseTeams(sport: Sport, homeFormation: string, awayFormation: string, homeName = 'Meu time', awayName = 'Adversário'): [Team, Team] {
  return [
    createTeam(homeName, '#d94735', homeFormation, sport, undefined, false),
    createTeam(awayName, '#2259a6', awayFormation, sport, undefined, true),
  ]
}

function stepFromTeams(teams: [Team, Team], label: string, ball?: BoardBall, marks: BoardMark[] = []): ScenarioStep {
  return {
    id: newId(),
    players: snapshotScenarioPlayers(teams),
    ball,
    marks,
    label,
  }
}

function moveSubset(teams: [Team, Team], teamIndex: 0 | 1, positions: Array<{ number: number; x: number; y: number; onField?: boolean }>): [Team, Team] {
  const map = new Map(positions.map((pos) => [pos.number, pos]))
  return teams.map((team, idx) => {
    if (idx !== teamIndex) return team
    return {
      ...team,
      players: team.players.map((player) => {
        const next = map.get(player.number)
        if (!next) return player
        return { ...player, x: next.x, y: next.y, starter: next.onField ?? player.starter }
      }),
    }
  }) as [Team, Team]
}

function setOnlyNumbersOnField(teams: [Team, Team], teamIndex: 0 | 1, numbers: number[]): [Team, Team] {
  const active = new Set(numbers)
  return teams.map((team, idx) => {
    if (idx !== teamIndex) return team
    return {
      ...team,
      players: team.players.map((player) => ({ ...player, starter: active.has(player.number) })),
    }
  }) as [Team, Team]
}

function buildScenario(ownerId: string, preset: Pick<ScenarioPreset, 'key' | 'sport' | 'title' | 'tags'>, teams: [Team, Team], steps: ScenarioStep[]): Scenario {
  const now = new Date().toISOString()
  return {
    id: newId(),
    clientId: newId(),
    ownerId,
    sport: preset.sport,
    title: preset.title,
    presetKey: preset.key,
    tags: preset.tags,
    teams,
    steps,
    stepIndex: 0,
    createdAt: now,
    updatedAt: now,
  }
}

export const scenarioPresets: ScenarioPreset[] = [
  // FOOTBALL (7 presets)
  {
    key: 'fb-build-out',
    sport: 'football',
    title: 'Saída de bola',
    subtitle: '11×11 · saída apoiada pelo zagueiro e volante',
    tags: ['saída', 'construção'],
    build: (ownerId) => {
      const teams = baseTeams('football', '4-3-3', '4-4-2')
      const s1 = stepFromTeams(teams, 'Goleiro aciona zagueiro aberto', { x: 50, y: 88 }, [
        makeMark('arrow', '#ffe05c', [{ x: 50, y: 88 }, { x: 25, y: 74 }]),
      ])
      const t2 = moveSubset(teams, 0, [
        { number: 2, x: 16, y: 66 },
        { number: 5, x: 84, y: 66 },
        { number: 6, x: 46, y: 62 },
      ])
      const s2 = stepFromTeams(t2, 'Lateral sobe e volante oferece apoio', { x: 24, y: 72 }, [
        makeMark('arrow', '#ffffff', [{ x: 25, y: 72 }, { x: 46, y: 62 }]),
      ])
      const t3 = moveSubset(t2, 0, [
        { number: 8, x: 64, y: 46 },
        { number: 10, x: 35, y: 42 },
      ])
      const s3 = stepFromTeams(t3, 'Quebra de linha para o meia', { x: 46, y: 62 }, [
        makeMark('arrow', '#9ce7bd', [{ x: 46, y: 62 }, { x: 64, y: 46 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-build-out', sport: 'football', title: 'Saída de bola', tags: ['saída', 'construção'] }, teams, [s1, s2, s3])
    },
  },
  {
    key: 'fb-construction',
    sport: 'football',
    title: 'Construção no meio',
    subtitle: 'Triangulação pelo corredor lateral',
    tags: ['construção', 'triangulação'],
    build: (ownerId) => {
      const teams = baseTeams('football', '4-3-3', '4-3-3')
      const s1 = stepFromTeams(teams, 'Bola no volante central', { x: 50, y: 50 }, [
        makeMark('arrow', '#ffe05c', [{ x: 50, y: 50 }, { x: 75, y: 50 }]),
      ])
      const t2 = moveSubset(teams, 0, [
        { number: 11, x: 86, y: 32 },
        { number: 8, x: 72, y: 42 },
      ])
      const s2 = stepFromTeams(t2, 'Meia aproxima para tabela', { x: 75, y: 48 }, [
        makeMark('arrow', '#ffffff', [{ x: 75, y: 48 }, { x: 86, y: 32 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-construction', sport: 'football', title: 'Construção no meio', tags: ['construção'] }, teams, [s1, s2])
    },
  },
  {
    key: 'fb-high-press',
    sport: 'football',
    title: 'Pressão alta',
    subtitle: 'Induzir passe para a lateral e fechar',
    tags: ['pressão', 'marcação'],
    build: (ownerId) => {
      let teams = baseTeams('football', '4-3-3', '4-3-3')
      teams = moveSubset(teams, 0, [
        { number: 9, x: 50, y: 24 },
        { number: 10, x: 26, y: 28 },
        { number: 11, x: 74, y: 28 },
        { number: 7, x: 38, y: 40 },
        { number: 8, x: 62, y: 40 },
      ])
      const s1 = stepFromTeams(teams, 'Atacante corta passe central', { x: 50, y: 12 }, [
        makeMark('arrow', '#f07850', [{ x: 50, y: 24 }, { x: 34, y: 18 }]),
      ])
      const t2 = moveSubset(teams, 0, [
        { number: 10, x: 20, y: 20 },
        { number: 7, x: 28, y: 34 },
      ])
      const s2 = stepFromTeams(t2, 'Ponta salta na lateral e fecha linha', { x: 18, y: 22 }, [
        makeMark('line', '#f07850', [{ x: 20, y: 20 }, { x: 48, y: 34 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-high-press', sport: 'football', title: 'Pressão alta', tags: ['pressão'] }, teams, [s1, s2])
    },
  },
  {
    key: 'fb-corner',
    sport: 'football',
    title: 'Escanteio ofensivo',
    subtitle: 'Bloco no 1º pau e ataque ao 2º pau',
    tags: ['bola parada', 'escanteio'],
    build: (ownerId) => {
      let teams = baseTeams('football', '4-4-2', '4-4-2')
      teams = moveSubset(teams, 0, [
        { number: 7, x: 96, y: 4 },
        { number: 9, x: 56, y: 14 },
        { number: 4, x: 44, y: 16 },
        { number: 5, x: 50, y: 22 },
        { number: 10, x: 68, y: 26 },
      ])
      teams = moveSubset(teams, 1, [
        { number: 1, x: 50, y: 6 },
        { number: 3, x: 55, y: 12 },
        { number: 4, x: 45, y: 14 },
        { number: 5, x: 50, y: 18 },
      ])
      const s1 = stepFromTeams(teams, 'Cobrança fechada no 1º pau', { x: 96, y: 4 }, [
        makeMark('arrow', '#ffe05c', [{ x: 96, y: 4 }, { x: 56, y: 12 }]),
        makeMark('arrow', '#9ce7bd', [{ x: 44, y: 16 }, { x: 48, y: 8 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-corner', sport: 'football', title: 'Escanteio ofensivo', tags: ['escanteio', 'bola parada'] }, teams, [s1])
    },
  },
  {
    key: 'fb-free-kick',
    sport: 'football',
    title: 'Falta lateral',
    subtitle: 'Linha alta com ataque coordenado à área',
    tags: ['bola parada', 'falta'],
    build: (ownerId) => {
      let teams = baseTeams('football', '4-3-3', '4-4-2')
      teams = moveSubset(teams, 0, [
        { number: 10, x: 14, y: 24 },
        { number: 9, x: 46, y: 16 },
        { number: 4, x: 58, y: 16 },
        { number: 5, x: 52, y: 24 },
      ])
      const s1 = stepFromTeams(teams, 'Cruzamento diagonal para o 2º pau', { x: 14, y: 24 }, [
        makeMark('arrow', '#ffe05c', [{ x: 14, y: 24 }, { x: 58, y: 14 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-free-kick', sport: 'football', title: 'Falta lateral', tags: ['falta', 'bola parada'] }, teams, [s1])
    },
  },
  {
    key: 'fb-2v1',
    sport: 'football',
    title: 'Ataque 2v1',
    subtitle: 'Fixar o defensor e soltar no espaço',
    tags: ['2v1', 'superioridade'],
    build: (ownerId) => {
      let teams = baseTeams('football', '4-3-3', '4-4-2')
      teams = setOnlyNumbersOnField(teams, 0, [9, 11])
      teams = setOnlyNumbersOnField(teams, 1, [4])
      teams = moveSubset(teams, 0, [
        { number: 9, x: 38, y: 60 },
        { number: 11, x: 66, y: 60 },
      ])
      teams = moveSubset(teams, 1, [{ number: 4, x: 48, y: 38 }])
      const s1 = stepFromTeams(teams, 'Condução para atrair o zagueiro', { x: 38, y: 58 }, [
        makeMark('arrow', '#ffffff', [{ x: 38, y: 58 }, { x: 46, y: 44 }]),
        makeMark('arrow', '#9ce7bd', [{ x: 66, y: 60 }, { x: 66, y: 34 }]),
      ])
      const t2 = moveSubset(teams, 0, [
        { number: 9, x: 45, y: 42 },
        { number: 11, x: 66, y: 32 },
      ])
      const s2 = stepFromTeams(t2, 'Passe na passada para finalização', { x: 64, y: 32 }, [
        makeMark('arrow', '#ffe05c', [{ x: 45, y: 42 }, { x: 66, y: 32 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-2v1', sport: 'football', title: 'Ataque 2v1', tags: ['2v1', 'superioridade'] }, teams, [s1, s2])
    },
  },
  {
    key: 'fb-inferiority',
    sport: 'football',
    title: 'Inferioridade 10×11',
    subtitle: 'Bloco médio compacto com um a menos',
    tags: ['inferioridade', 'defesa'],
    build: (ownerId) => {
      let teams = baseTeams('football', '4-4-2', '4-3-3')
      teams = setOnlyNumbersOnField(teams, 0, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
      teams = moveSubset(teams, 0, [
        { number: 9, x: 50, y: 46 },
        { number: 6, x: 34, y: 58 },
        { number: 7, x: 50, y: 58 },
        { number: 8, x: 66, y: 58 },
        { number: 10, x: 50, y: 50 },
      ])
      const s1 = stepFromTeams(teams, 'Fechar corredor central em 4-4-1', { x: 50, y: 34 }, [
        makeMark('line', '#f07850', [{ x: 24, y: 58 }, { x: 76, y: 58 }]),
      ])
      return buildScenario(ownerId, { key: 'fb-inferiority', sport: 'football', title: 'Inferioridade 10×11', tags: ['inferioridade', 'defesa'] }, teams, [s1])
    },
  },

  // FUTSAL (4 presets)
  {
    key: 'fs-build-out',
    sport: 'futsal',
    title: 'Saída 3-1',
    subtitle: 'Fixo e alas abrindo a quadra',
    tags: ['saída', '3-1'],
    build: (ownerId) => {
      const teams = baseTeams('futsal', '3-1', '2-2')
      const s1 = stepFromTeams(teams, 'Goleiro aciona fixo para atrair pressão', { x: 50, y: 88 }, [
        makeMark('arrow', '#ffe05c', [{ x: 50, y: 88 }, { x: 50, y: 68 }]),
      ])
      const t2 = moveSubset(teams, 0, [
        { number: 2, x: 18, y: 56 },
        { number: 4, x: 82, y: 56 },
      ])
      const s2 = stepFromTeams(t2, 'Alas ganham amplitude para bola paralela', { x: 50, y: 68 }, [
        makeMark('arrow', '#9ce7bd', [{ x: 50, y: 68 }, { x: 82, y: 56 }]),
      ])
      return buildScenario(ownerId, { key: 'fs-build-out', sport: 'futsal', title: 'Saída 3-1', tags: ['saída', '3-1'] }, teams, [s1, s2])
    },
  },
  {
    key: 'fs-press',
    sport: 'futsal',
    title: 'Pressão na saída',
    subtitle: 'Marcação alta em losango 1-2-1',
    tags: ['pressão'],
    build: (ownerId) => {
      let teams = baseTeams('futsal', '1-2-1', '3-1')
      teams = moveSubset(teams, 0, [
        { number: 5, x: 50, y: 26 },
        { number: 3, x: 24, y: 40 },
        { number: 4, x: 76, y: 40 },
      ])
      const s1 = stepFromTeams(teams, 'Pivô fecha o fixo adversário', { x: 50, y: 12 }, [
        makeMark('arrow', '#f07850', [{ x: 50, y: 26 }, { x: 50, y: 15 }]),
      ])
      return buildScenario(ownerId, { key: 'fs-press', sport: 'futsal', title: 'Pressão na saída', tags: ['pressão'] }, teams, [s1])
    },
  },
  {
    key: 'fs-2v1',
    sport: 'futsal',
    title: 'Contra-ataque 2v1',
    subtitle: 'Superioridade rápida na quadra',
    tags: ['2v1', 'transição'],
    build: (ownerId) => {
      let teams = baseTeams('futsal', '2-2', '2-2')
      teams = setOnlyNumbersOnField(teams, 0, [3, 4])
      teams = setOnlyNumbersOnField(teams, 1, [2])
      teams = moveSubset(teams, 0, [
        { number: 3, x: 30, y: 64 },
        { number: 4, x: 70, y: 64 },
      ])
      teams = moveSubset(teams, 1, [{ number: 2, x: 50, y: 40 }])
      const s1 = stepFromTeams(teams, 'Atraia o marcador e solte no 2º pau', { x: 30, y: 62 }, [
        makeMark('arrow', '#ffe05c', [{ x: 30, y: 62 }, { x: 68, y: 34 }]),
      ])
      return buildScenario(ownerId, { key: 'fs-2v1', sport: 'futsal', title: 'Contra-ataque 2v1', tags: ['2v1'] }, teams, [s1])
    },
  },
  {
    key: 'fs-powerplay-def',
    sport: 'futsal',
    title: 'Inferioridade 4×5',
    subtitle: 'Quadrado fechado protegendo o meio',
    tags: ['inferioridade', 'goleiro-linha'],
    build: (ownerId) => {
      let teams = baseTeams('futsal', '2-2', '3-1')
      teams = setOnlyNumbersOnField(teams, 0, [1, 2, 3, 4])
      teams = moveSubset(teams, 0, [
        { number: 2, x: 34, y: 68 },
        { number: 3, x: 66, y: 68 },
        { number: 4, x: 50, y: 50 },
      ])
      const s1 = stepFromTeams(teams, 'Proteção do corredor central', { x: 50, y: 30 }, [
        makeMark('line', '#f07850', [{ x: 30, y: 68 }, { x: 70, y: 68 }]),
      ])
      return buildScenario(ownerId, { key: 'fs-powerplay-def', sport: 'futsal', title: 'Inferioridade 4×5', tags: ['inferioridade'] }, teams, [s1])
    },
  },

  // BASKETBALL (4 presets)
  {
    key: 'bk-build-out',
    sport: 'basketball',
    title: 'Saída de bola',
    subtitle: 'Armação no topo com corte na ala',
    tags: ['saída', 'ataque'],
    build: (ownerId) => {
      const teams = baseTeams('basketball', '2-1-2', '2-1-2')
      const s1 = stepFromTeams(teams, 'Armador inicia do topo da quadra', { x: 60, y: 50 }, [
        makeMark('arrow', '#ffe05c', [{ x: 60, y: 50 }, { x: 74, y: 26 }]),
      ])
      return buildScenario(ownerId, { key: 'bk-build-out', sport: 'basketball', title: 'Saída de bola', tags: ['saída'] }, teams, [s1])
    },
  },
  {
    key: 'bk-press',
    sport: 'basketball',
    title: 'Pressão meia quadra',
    subtitle: 'Armadilha na linha lateral',
    tags: ['pressão', 'defesa'],
    build: (ownerId) => {
      let teams = baseTeams('basketball', '1-2-2', '2-1-2')
      teams = moveSubset(teams, 0, [
        { number: 1, x: 54, y: 24 },
        { number: 2, x: 46, y: 28 },
      ])
      const s1 = stepFromTeams(teams, 'Dobra na bola perto da lateral', { x: 48, y: 22 }, [
        makeMark('arrow', '#f07850', [{ x: 54, y: 24 }, { x: 48, y: 22 }]),
      ])
      return buildScenario(ownerId, { key: 'bk-press', sport: 'basketball', title: 'Pressão meia quadra', tags: ['pressão'] }, teams, [s1])
    },
  },
  {
    key: 'bk-2v1',
    sport: 'basketball',
    title: 'Transição 2v1',
    subtitle: 'Ataque rápido em superioridade',
    tags: ['2v1', 'transição'],
    build: (ownerId) => {
      let teams = baseTeams('basketball', '2-1-2', '2-1-2')
      teams = setOnlyNumbersOnField(teams, 0, [1, 2])
      teams = setOnlyNumbersOnField(teams, 1, [3])
      teams = moveSubset(teams, 0, [
        { number: 1, x: 56, y: 28 },
        { number: 2, x: 56, y: 72 },
      ])
      teams = moveSubset(teams, 1, [{ number: 3, x: 26, y: 50 }])
      const s1 = stepFromTeams(teams, 'Atraia o defensor e passe para bandeja', { x: 56, y: 28 }, [
        makeMark('arrow', '#9ce7bd', [{ x: 56, y: 28 }, { x: 24, y: 66 }]),
      ])
      return buildScenario(ownerId, { key: 'bk-2v1', sport: 'basketball', title: 'Transição 2v1', tags: ['2v1'] }, teams, [s1])
    },
  },
  {
    key: 'bk-inferiority',
    sport: 'basketball',
    title: 'Inferioridade 4×5',
    subtitle: 'Proteção do garrafão em zona',
    tags: ['inferioridade', 'defesa'],
    build: (ownerId) => {
      let teams = baseTeams('basketball', '2-1-2', '3-2')
      teams = setOnlyNumbersOnField(teams, 0, [1, 2, 3, 4])
      teams = moveSubset(teams, 0, [
        { number: 1, x: 70, y: 34 },
        { number: 2, x: 70, y: 66 },
        { number: 3, x: 84, y: 34 },
        { number: 4, x: 84, y: 66 },
      ])
      const s1 = stepFromTeams(teams, 'Fechar garrafão e contestar arremesso', { x: 54, y: 50 }, [
        makeMark('line', '#f07850', [{ x: 70, y: 34 }, { x: 70, y: 66 }]),
      ])
      return buildScenario(ownerId, { key: 'bk-inferiority', sport: 'basketball', title: 'Inferioridade 4×5', tags: ['inferioridade'] }, teams, [s1])
    },
  },
]

export function presetsForSport(sport: Sport): ScenarioPreset[] {
  return scenarioPresets.filter((preset) => preset.sport === sport)
}
