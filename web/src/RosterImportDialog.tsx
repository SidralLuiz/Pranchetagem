import { useState, type ChangeEvent } from 'react'
import { Check, FileImage, FileSpreadsheet, Plus, Trash2, X } from 'lucide-react'
import { parseRosterText, readRosterFile, type ImportedPlayer } from './rosterImport'
import type { Team } from './model'

export function RosterImportDialog({ teams, onClose, onApply }: {
  teams: [Team, Team]
  onClose: () => void
  onApply: (teamId: string, players: ImportedPlayer[]) => void
}) {
  const [teamId, setTeamId] = useState(teams[0].id)
  const team = teams.find((item) => item.id === teamId) ?? teams[0]
  const [players, setPlayers] = useState<ImportedPlayer[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const starterCount = team.players.filter((player) => player.starter !== false).length

  const usePlayers = (incoming: ImportedPlayer[]) => {
    setPlayers(incoming.map((player, index) => ({
      ...player,
      starter: player.starter ?? index < starterCount,
    })))
    setMessage(`${incoming.length} jogadores encontrados. Revise antes de aplicar.`)
  }

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setMessage(/^image\//i.test(file.type) ? 'Lendo imagem com OCR Python...' : 'Lendo planilha...')
    try {
      usePlayers(await readRosterFile(file))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Não foi possível ler esse arquivo.')
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  const updatePlayer = (index: number, patch: Partial<ImportedPlayer>) => {
    setPlayers(players.map((player, itemIndex) => itemIndex === index ? { ...player, ...patch } : player))
  }

  const addPlayer = () => setPlayers([...players, { name: '', number: players.length + 1, starter: players.length < starterCount }])

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="roster-dialog" role="dialog" aria-modal="true" aria-labelledby="roster-dialog-title">
      <div className="dialog-top"><div><p className="eyebrow">ELENCO · {team.name}</p><h2 id="roster-dialog-title">Importar escalação</h2></div><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={20} /></button></div>
      <label className="field-label roster-team-select">Time<select value={teamId} onChange={(event) => { setTeamId(event.target.value); setPlayers([]); setMessage('') }}>{teams.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      <label className="roster-upload"><FileSpreadsheet size={19} /><span>Planilha CSV ou Excel (.xlsx)</span><input type="file" accept=".csv,.xlsx" onChange={(event) => void handleFile(event)} /></label>
      <label className="roster-upload"><FileImage size={19} /><span>Foto ou print da escalação</span><input type="file" accept="image/*" onChange={(event) => void handleFile(event)} /></label>
      <label className="field-label roster-paste">Ou cole a escalação<textarea value={text} placeholder={'Titulares\n1 Goleiro\n10 Camisa 10\n\nReservas\n12 Reserva'} onChange={(event) => { setText(event.target.value); setMessage(event.target.value ? 'Texto pronto para leitura.' : '') }} /></label>
      <button className="secondary-button roster-parse" type="button" onClick={() => {
        const parsed = parseRosterText(text)
        if (parsed.length) usePlayers(parsed)
        else setMessage('Não encontrei jogadores. Inclua o número e o nome em cada linha.')
      }}>Ler texto</button>
      {message && <p className={`roster-message ${busy ? 'loading' : ''}`} role="status">{message}</p>}
      {players.length > 0 && <div className="roster-preview"><div className="roster-preview-heading"><strong>Prévia</strong><span>{players.filter((player) => player.starter).length} titulares · {players.filter((player) => !player.starter).length} reservas</span></div>
        {players.map((player, index) => <div className="roster-player-row" key={`${index}-${player.number}`}><input className="roster-number" aria-label={`Número do jogador ${index + 1}`} type="number" min="0" max="99" value={player.number} onChange={(event) => updatePlayer(index, { number: Number(event.target.value) })} /><input className="roster-name" aria-label={`Nome do jogador ${index + 1}`} value={player.name} placeholder="Nome do jogador" onChange={(event) => updatePlayer(index, { name: event.target.value })} /><label className="roster-starter"><input type="checkbox" checked={Boolean(player.starter)} onChange={(event) => updatePlayer(index, { starter: event.target.checked })} />Titular</label><button type="button" className="icon-button roster-remove" aria-label={`Remover jogador ${player.name}`} onClick={() => setPlayers(players.filter((_, itemIndex) => itemIndex !== index))}><Trash2 size={16} /></button></div>)}
        <button type="button" className="text-button roster-add" onClick={addPlayer}><Plus size={16} />Adicionar jogador</button>
      </div>}
      <div className="dialog-actions"><button className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" disabled={busy || players.length === 0 || players.some((player) => !player.name.trim())} onClick={() => onApply(team.id, players)}><Check size={17} />Aplicar elenco</button></div>
    </section>
  </div>
}