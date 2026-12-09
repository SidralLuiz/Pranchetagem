export type ImportedPlayer = {
  name: string
  number: number
  starter?: boolean
}

const reserveSection = /\b(reservas?|suplentes?|banco)\b/i
const startingSection = /\b(titulares?|escala[cç][aã]o inicial|starting lineup)\b/i

function fromCells(rows: unknown[][]): ImportedPlayer[] {
  const parsed: ImportedPlayer[] = []
  let starterSection: boolean | undefined
  for (const row of rows) {
    const line = row.map((cell) => String(cell ?? '').trim()).filter(Boolean).join(' ')
    if (!line) continue
    if (reserveSection.test(line)) {
      starterSection = false
      continue
    }
    if (startingSection.test(line)) {
      starterSection = true
      continue
    }
    if (/\b(nome|jogador|atleta)\b/i.test(line) && /\b(n[º°.]|camisa|number|numero)\b/i.test(line)) continue

    const cells = row.map((cell) => String(cell ?? '').trim())
    const numberFirst = line.match(/^#?\s*(\d{1,2})\s*[.)\-:]?\s+(.+?)\s*$/)
    const numberLast = line.match(/^(.+?)\s+#?(\d{1,2})\s*$/)
    const match = numberFirst ?? numberLast
    if (!match) {
      if (cells.length === 1 && cells[0].length > 1) {
        parsed.push({ name: cells[0], number: parsed.length + 1, starter: starterSection })
      }
      continue
    }
    const number = Number(numberFirst ? match[1] : match[2])
    const name = (numberFirst ? match[2] : match[1]).replace(/\s+/g, ' ').trim()
    if (!name || /^\d+$/.test(name)) continue
    parsed.push({ name, number, starter: starterSection })
  }
  return parsed
}

export function parseRosterText(text: string): ImportedPlayer[] {
  return fromCells(text.split(/\r?\n/).map((line) => [line]))
}

export async function readRosterFile(file: File): Promise<ImportedPlayer[]> {
  if (/^image\//i.test(file.type)) {
    const body = new FormData()
    body.append('file', file)
    const endpoint = import.meta.env.VITE_OCR_API_URL || '/api/ocr'
    const response = await fetch(endpoint, { method: 'POST', body })
    if (!response.ok) {
      const error = await response.json().catch(() => null) as { detail?: string } | null
      throw new Error(error?.detail || 'Não foi possível ler a foto. Verifique se o serviço OCR está disponível.')
    }
    const result = await response.json() as { text?: string; lines?: string[] }
    const text = result.text || (result.lines ?? []).join('\n')
    const players = parseRosterText(text)
    if (!players.length) throw new Error('Não encontrei números e nomes legíveis. Tente uma foto mais nítida ou cole a escalação.')
    return players
  }

  if (/\.(csv|xlsx)$/i.test(file.name)) {
    const readXlsxFile = (await import('read-excel-file/browser')).default
    const workbook = await readXlsxFile(file)
    const rows = workbook[0]?.data as unknown[][] | undefined
    if (!rows) throw new Error('A planilha não tem uma aba com dados.')
    const players = fromCells(rows)
    if (!players.length) throw new Error('Não encontrei jogadores. Use colunas com número e nome, ou uma linha por jogador.')
    return players
  }

  throw new Error('Formato não suportado. Envie foto, CSV ou planilha Excel.')
}