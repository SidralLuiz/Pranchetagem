import {
  applyScenarioStepToTeams,
  eventLabels,
  scoreFor,
  sportNames,
  type BoardMark,
  type Match,
  type Scenario,
  type ScenarioStep,
  type Sport,
} from './model'

export type ExportFormat = 'default' | '1:1' | '9:16'

const CANVAS_SIZES: Record<ExportFormat, { width: number; height: number }> = {
  default: { width: 1080, height: 1350 },
  '1:1': { width: 1080, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'pranchetagem'
}

async function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('Falha ao gerar imagem.'))
    }, 'image/png')
  })
}

async function shareOrDownload(files: File[], title: string): Promise<'shared' | 'downloaded'> {
  if (typeof navigator.canShare === 'function' && navigator.canShare({ files })) {
    try {
      await navigator.share({ files, title })
      return 'shared'
    } catch {
      // Fall through to direct download when user cancels or browser blocks share
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file)
    const link = document.createElement('a')
    link.href = url
    link.download = file.name
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return 'downloaded'
}

function drawPitch(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, sport: Sport) {
  ctx.save()
  ctx.fillStyle = sport === 'basketball' ? '#b97444' : sport === 'futsal' ? '#3e806d' : '#467f57'
  ctx.fillRect(x, y, w, h)

  // subtle stripes
  ctx.fillStyle = 'rgba(0,0,0,0.05)'
  if (sport === 'basketball') {
    for (let i = 0; i < w; i += 64) ctx.fillRect(x + i, y, 32, h)
  } else {
    for (let i = 0; i < h; i += 72) ctx.fillRect(x, y + i, w, 36)
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.65)'
  ctx.lineWidth = 3
  const pad = 16
  ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2)

  if (sport === 'basketball') {
    ctx.beginPath()
    ctx.moveTo(x + w / 2, y + pad)
    ctx.lineTo(x + w / 2, y + h - pad)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.14, 0, Math.PI * 2)
    ctx.stroke()

    const boxW = w * 0.18
    const boxH = h * 0.44
    ctx.strokeRect(x + pad, y + (h - boxH) / 2, boxW, boxH)
    ctx.strokeRect(x + w - pad - boxW, y + (h - boxH) / 2, boxW, boxH)
  } else {
    ctx.beginPath()
    ctx.moveTo(x + pad, y + h / 2)
    ctx.lineTo(x + w - pad, y + h / 2)
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.12, 0, Math.PI * 2)
    ctx.stroke()

    const boxW = w * 0.48
    const boxH = h * 0.15
    ctx.strokeRect(x + (w - boxW) / 2, y + pad, boxW, boxH)
    ctx.strokeRect(x + (w - boxW) / 2, y + h - pad - boxH, boxW, boxH)
  }
  ctx.restore()
}

function drawMarks(ctx: CanvasRenderingContext2D, marks: BoardMark[], x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const mark of marks) {
    if (mark.points.length < 2) continue
    ctx.strokeStyle = mark.color
    ctx.lineWidth = 6
    ctx.beginPath()
    mark.points.forEach((pt, idx) => {
      const px = x + (pt.x / 100) * w
      const py = y + (pt.y / 100) * h
      if (idx === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    })
    ctx.stroke()

    if (mark.kind === 'arrow') {
      const prev = mark.points[mark.points.length - 2]
      const end = mark.points[mark.points.length - 1]
      const angle = Math.atan2(((end.y - prev.y) / 100) * h, ((end.x - prev.x) / 100) * w)
      const ex = x + (end.x / 100) * w
      const ey = y + (end.y / 100) * h
      const head = 20
      ctx.fillStyle = mark.color
      ctx.beginPath()
      ctx.moveTo(ex, ey)
      ctx.lineTo(ex - head * Math.cos(angle - Math.PI / 6), ey - head * Math.sin(angle - Math.PI / 6))
      ctx.lineTo(ex - head * Math.cos(angle + Math.PI / 6), ey - head * Math.sin(angle + Math.PI / 6))
      ctx.closePath()
      ctx.fill()
    }
  }
  ctx.restore()
}

export function renderScenarioStepCanvas(scenario: Scenario, step: ScenarioStep, stepIndex: number, format: ExportFormat): HTMLCanvasElement {
  const { width, height } = CANVAS_SIZES[format]
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  // Background paper
  ctx.fillStyle = '#f5f4ed'
  ctx.fillRect(0, 0, width, height)

  // Top bar
  const headerH = format === '9:16' ? 230 : 180
  ctx.fillStyle = '#173f35'
  ctx.fillRect(0, 0, width, headerH)

  ctx.fillStyle = '#f07850'
  ctx.fillRect(0, headerH - 8, width, 8)

  ctx.fillStyle = '#d3ded7'
  ctx.font = '700 24px "Avenir Next", sans-serif'
  ctx.fillText(`PRANCHETAGEM · ${sportNames[scenario.sport].toUpperCase()}`, 56, format === '9:16' ? 88 : 64)

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 54px Impact, "Arial Narrow", sans-serif'
  ctx.fillText(scenario.title.toUpperCase().slice(0, 28), 56, format === '9:16' ? 162 : 132)

  // Step counter pill
  const badgeText = `PASSO ${stepIndex + 1}/${scenario.steps.length}`
  ctx.font = '700 24px "Avenir Next", sans-serif'
  const badgeW = ctx.measureText(badgeText).width + 44
  ctx.fillStyle = '#f07850'
  ctx.fillRect(width - badgeW - 56, format === '9:16' ? 62 : 42, badgeW, 48)
  ctx.fillStyle = '#17241f'
  ctx.fillText(badgeText, width - badgeW - 34, format === '9:16' ? 94 : 74)

  // Pitch area
  const footerH = format === '9:16' ? 210 : 160
  const pitchX = 56
  const pitchY = headerH + 40
  const pitchW = width - 112
  const pitchH = height - headerH - footerH - 72

  drawPitch(ctx, pitchX, pitchY, pitchW, pitchH, scenario.sport)
  drawMarks(ctx, step.marks, pitchX, pitchY, pitchW, pitchH)

  // Ball
  if (step.ball) {
    const bx = pitchX + (step.ball.x / 100) * pitchW
    const by = pitchY + (step.ball.y / 100) * pitchH
    ctx.beginPath()
    ctx.arc(bx, by, 14, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 4
    ctx.strokeStyle = '#17241f'
    ctx.stroke()
  }

  // Players
  const teams = applyScenarioStepToTeams(scenario.teams, step)
  teams.forEach((team, teamIndex) => {
    team.players
      .filter((player) => player.starter !== false)
      .forEach((player) => {
        const px = pitchX + (player.x / 100) * pitchW
        const py = pitchY + (player.y / 100) * pitchH
        const radius = 24
        ctx.fillStyle = team.color
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 4
        if (teamIndex === 1) {
          ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2)
          ctx.strokeRect(px - radius, py - radius, radius * 2, radius * 2)
        } else {
          ctx.beginPath()
          ctx.arc(px, py, radius, 0, Math.PI * 2)
          ctx.fill()
          ctx.stroke()
        }
        ctx.fillStyle = '#ffffff'
        ctx.font = '800 22px "Avenir Next", sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(String(player.number), px, py + 1)

        ctx.font = '700 18px "Avenir Next", sans-serif'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(player.name.replace('Jogador ', 'J').slice(0, 10), px, py + radius + 16)
      })
  })
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'

  // Footer
  const footerY = height - footerH
  ctx.fillStyle = '#17241f'
  ctx.font = '700 32px "Avenir Next", sans-serif'
  ctx.fillText((step.label || 'Sem legenda').slice(0, 48), 56, footerY + 58)

  ctx.fillStyle = '#78817b'
  ctx.font = '700 22px "Avenir Next", sans-serif'
  const homeCount = teams[0].players.filter((p) => p.starter !== false).length
  const awayCount = teams[1].players.filter((p) => p.starter !== false).length
  ctx.fillText(`${teams[0].name} ${homeCount}×${awayCount} ${teams[1].name}`, 56, footerY + 104)

  ctx.fillStyle = '#173f35'
  ctx.font = '800 20px "Avenir Next", sans-serif'
  ctx.fillText('PRANCHETAGEM.APP', width - 260, footerY + 104)

  return canvas
}

export async function exportScenarioStep(scenario: Scenario, stepIndex: number, format: ExportFormat): Promise<'shared' | 'downloaded'> {
  const step = scenario.steps[stepIndex] ?? scenario.steps[0]
  const canvas = renderScenarioStepCanvas(scenario, step, stepIndex, format)
  const blob = await canvasToBlob(canvas)
  const file = new File([blob], `${slugify(scenario.title)}-passo-${stepIndex + 1}.png`, { type: 'image/png' })
  return shareOrDownload([file], `${scenario.title} — Passo ${stepIndex + 1}`)
}

export async function exportScenarioCarousel(scenario: Scenario, format: ExportFormat): Promise<'shared' | 'downloaded'> {
  const files: File[] = []
  for (let i = 0; i < scenario.steps.length; i += 1) {
    const canvas = renderScenarioStepCanvas(scenario, scenario.steps[i], i, format)
    const blob = await canvasToBlob(canvas)
    files.push(new File([blob], `${slugify(scenario.title)}-${String(i + 1).padStart(2, '0')}.png`, { type: 'image/png' }))
  }
  return shareOrDownload(files, `${scenario.title} — Carrossel (${files.length} passos)`)
}

export async function exportMatchSummaryImage(match: Match): Promise<'shared' | 'downloaded'> {
  const width = 1080
  const height = 1080
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#f5f4ed'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#173f35'
  ctx.fillRect(0, 0, width, 240)
  ctx.fillStyle = '#f07850'
  ctx.fillRect(0, 232, width, 8)

  ctx.fillStyle = '#d3ded7'
  ctx.font = '700 24px "Avenir Next", sans-serif'
  ctx.fillText(`PRANCHETAGEM · ${sportNames[match.sport].toUpperCase()} · RESUMO`, 64, 78)

  const home = match.teams[0]
  const away = match.teams[1]
  const homeScore = scoreFor(match, home.id)
  const awayScore = scoreFor(match, away.id)

  ctx.fillStyle = '#ffffff'
  ctx.font = '700 44px "Avenir Next", sans-serif'
  ctx.fillText(`${home.name}  ${homeScore} × ${awayScore}  ${away.name}`.slice(0, 34), 64, 152)

  ctx.fillStyle = '#d3ded7'
  ctx.font = '600 22px "Avenir Next", sans-serif'
  ctx.fillText(new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date(match.startedAt)), 64, 198)

  ctx.fillStyle = '#17241f'
  ctx.font = '800 26px "Avenir Next", sans-serif'
  ctx.fillText(`PRINCIPAIS EVENTOS (${match.events.length})`, 64, 316)

  const visibleEvents = match.events.slice(-8)
  let y = 378
  for (const item of visibleEvents) {
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(64, y - 34, width - 128, 62)
    ctx.strokeStyle = '#dedfd7'
    ctx.lineWidth = 2
    ctx.strokeRect(64, y - 34, width - 128, 62)

    ctx.fillStyle = '#173f35'
    ctx.font = '800 24px "Avenir Next", sans-serif'
    ctx.fillText(`${item.minute}'`, 88, y + 6)

    ctx.fillStyle = '#17241f'
    ctx.font = '700 24px "Avenir Next", sans-serif'
    ctx.fillText(`${eventLabels[item.kind]} · ${item.teamName}`.slice(0, 28), 164, y + 6)

    ctx.fillStyle = '#78817b'
    ctx.font = '600 20px "Avenir Next", sans-serif'
    ctx.textAlign = 'right'
    ctx.fillText((item.playerName || item.detail || '').slice(0, 22), width - 88, y + 5)
    ctx.textAlign = 'left'
    y += 74
  }

  ctx.fillStyle = '#173f35'
  ctx.font = '800 22px "Avenir Next", sans-serif'
  ctx.fillText('PRANCHETAGEM.APP', 64, height - 48)

  const blob = await canvasToBlob(canvas)
  const file = new File([blob], `resumo-${slugify(home.name)}-x-${slugify(away.name)}.png`, { type: 'image/png' })
  return shareOrDownload([file], `${home.name} ${homeScore}×${awayScore} ${away.name}`)
}
