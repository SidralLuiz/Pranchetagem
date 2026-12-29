import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, ArrowRight, Check, Copy, Download, LockKeyhole, Maximize2, Minimize2,
  Plus, Save, Sparkles, Trash2, X,
} from 'lucide-react'
import { database, loadScenariosForUser } from './db'
import { exportScenarioCarousel, exportScenarioStep, type ExportFormat } from './exportCanvas'
import {
  applyScenarioStepToTeams,
  createTeam,
  newId,
  sportNames,
  type BoardBall,
  type BoardMark,
  type BoardState,
  type Player,
  type Scenario,
  type ScenarioStep,
  type Sport,
} from './model'
import { presetsForSport, type ScenarioPreset } from './scenarioPresets'
import { TacticalBoard } from './TacticalBoard'
import { track } from './telemetry'

const PRO_CHECKOUT_URL = 'https://www.asaas.com/000/c/u7crfwhi6worv0fy'

function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false

    const acquire = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> } }
        if (!nav.wakeLock || cancelled) return
        sentinel = await nav.wakeLock.request('screen')
      } catch {
        // Wake lock may be denied on low battery or unsupported contexts
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') void acquire()
    }

    void acquire()
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      void sentinel?.release?.().catch(() => undefined)
    }
  }, [active])
}

export function ScenariosView({
  ownerId,
  isPro,
  onToast,
  onProAction,
}: {
  ownerId: string
  isPro: boolean
  onToast: (message: string) => void
  onProAction: (feature: string) => void
}) {
  const [sportFilter, setSportFilter] = useState<Sport>('football')
  const [scenarios, setScenarios] = useState<Scenario[]>([])
  const [active, setActive] = useState<Scenario | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportFormat, setExportFormat] = useState<ExportFormat>('1:1')
  const [exporting, setExporting] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [editingPlayer, setEditingPlayer] = useState<{ teamIndex: 0 | 1; player: Player } | null>(null)
  const [playerNameDraft, setPlayerNameDraft] = useState('')
  const [playerNumberDraft, setPlayerNumberDraft] = useState('')
  const [playerOnFieldDraft, setPlayerOnFieldDraft] = useState(true)

  useWakeLock(presenting)

  useEffect(() => {
    track('scenario_tab_opened', { isPro })
    if (!isPro) {
      track('scenario_pro_blocked', { source: 'scenarios_tab' })
      return
    }
    void loadScenariosForUser(ownerId).then(setScenarios)
  }, [ownerId, isPro])

  const filteredPresets = useMemo(() => presetsForSport(sportFilter), [sportFilter])
  const filteredSaved = useMemo(() => scenarios.filter((item) => item.sport === sportFilter), [scenarios, sportFilter])

  if (!isPro) {
    return (
      <section className="scenarios-pro-preview">
        <div className="scenarios-pro-header">
          <span className="pro-badge"><LockKeyhole size={13} /> EXCLUSIVO DO PLANO PRO</span>
          <h1>Cenários<br /><em>passo a passo.</em></h1>
          <p className="home-intro">Monte situações de jogo prontas para editar, avançar lance a lance no intervalo e exportar em imagem ou carrossel — mesmo sem conexão.</p>
        </div>

        <div className="scenarios-preview-card" aria-label="Prévia da aba Cenários">
          <div className="scenarios-preview-pitch">
            <div className="pitch-lines"><span className="pitch-midline" /><span className="pitch-circle" /><span className="pitch-box top" /><span className="pitch-box bottom" /></div>
            <span className="preview-chip chip-a">4</span>
            <span className="preview-chip chip-b">8</span>
            <span className="preview-chip chip-c">10</span>
            <span className="preview-chip chip-d">9</span>
            <svg className="board-drawings" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <path d="M 32 68 Q 48 48 64 36" fill="none" stroke="#ffe05c" strokeWidth="1.6" strokeDasharray="2 1.5" />
            </svg>
          </div>
          <div className="scenarios-preview-copy">
            <span className="eyebrow">O QUE ESTÁ INCLUSO NO PRO</span>
            <ul className="pro-benefits">
              <li><Check size={17} /><span><strong>Presets por modalidade</strong><small>Saída de bola, pressão, escanteio, 2v1 e inferioridade numérica.</small></span></li>
              <li><Check size={17} /><span><strong>Passos manuais com desenhos</strong><small>Avance lance a lance com undo/redo real, bola e legenda editável.</small></span></li>
              <li><Check size={17} /><span><strong>Exportar PNG e carrossel (1:1 / 9:16)</strong><small>Pronto para post, story e WhatsApp, funcionando offline.</small></span></li>
              <li><Check size={17} /><span><strong>Modo apresentação no intervalo</strong><small>Tela cheia sem a tela apagar (Wake Lock).</small></span></li>
            </ul>
            <a className="primary-button upgrade-close" href={PRO_CHECKOUT_URL} target="_blank" rel="noopener noreferrer" onClick={() => track('scenario_pro_blocked', { source: 'scenarios_cta' })}>
              <Sparkles size={17} /> Assinar plano Pro
            </a>
          </div>
        </div>
      </section>
    )
  }

  const persistScenario = async (next: Scenario, message?: string) => {
    const updated = { ...next, updatedAt: new Date().toISOString() }
    await database.scenarios.put(updated)
    setActive(updated)
    setScenarios(await loadScenariosForUser(ownerId))
    if (message) onToast(message)
  }

  const openPreset = (preset: ScenarioPreset) => {
    const created = preset.build(ownerId)
    track('scenario_preset_applied', { presetKey: preset.key, sport: preset.sport })
    setActive(created)
  }

  const saveAsNew = async () => {
    if (!active) return
    const now = new Date().toISOString()
    const copy: Scenario = {
      ...active,
      id: newId(),
      clientId: newId(),
      title: `${active.title} (cópia)`,
      createdAt: now,
      updatedAt: now,
    }
    await persistScenario(copy, 'Salvo como novo cenário.')
    track('scenario_saved', { sport: copy.sport, asNew: true, stepCount: copy.steps.length })
  }

  const saveCurrent = async () => {
    if (!active) return
    await persistScenario(active, 'Cenário salvo offline.')
    track('scenario_saved', { sport: active.sport, stepCount: active.steps.length })
  }

  const deleteScenario = async (scenario: Scenario) => {
    await database.scenarios.put({ ...scenario, deletedAt: new Date().toISOString(), updatedAt: new Date().toISOString() })
    if (active?.id === scenario.id) setActive(null)
    setScenarios(await loadScenariosForUser(ownerId))
    onToast('Cenário excluído.')
  }

  const duplicateSaved = async (scenario: Scenario) => {
    const now = new Date().toISOString()
    const copy: Scenario = {
      ...scenario,
      id: newId(),
      clientId: newId(),
      title: `${scenario.title} (cópia)`,
      createdAt: now,
      updatedAt: now,
    }
    await database.scenarios.put(copy)
    setScenarios(await loadScenariosForUser(ownerId))
    onToast('Cenário duplicado.')
  }

  if (active) {
    const currentStep = active.steps[active.stepIndex] ?? active.steps[0]
    const stepTeams = applyScenarioStepToTeams(active.teams, currentStep)
    const board: BoardState = {
      id: `${active.id}:${currentStep.id}`,
      sport: active.sport,
      teams: stepTeams,
      marks: currentStep.marks,
      ball: currentStep.ball ?? { x: 50, y: 50 },
    }

    const updateCurrentStep = (patch: Partial<ScenarioStep>) => {
      const steps = active.steps.map((step, index) => (index === active.stepIndex ? { ...step, ...patch } : step))
      setActive({ ...active, steps, updatedAt: new Date().toISOString() })
    }

    const movePlayer = (teamId: string, playerId: string, x: number, y: number) => {
      const teamIndex: 0 | 1 = active.teams[0].id === teamId ? 0 : 1
      const players = currentStep.players.map((p) => (p.teamIndex === teamIndex && p.playerId === playerId ? { ...p, x, y } : p))
      updateCurrentStep({ players })
    }

    const moveBall = (ball: BoardBall) => {
      updateCurrentStep({ ball })
    }

    const updateMarks = (marks: BoardMark[]) => {
      updateCurrentStep({ marks })
    }

    const resetPositions = () => {
      const resetTeams = active.teams.map((team, idx) => {
        const defaults = createTeam(team.name, team.color, team.formation, active.sport, team.logo, idx === 1).players
        let starterIdx = 0
        return {
          ...team,
          players: team.players.map((player) => {
            if (player.starter === false) return player
            const pos = defaults[starterIdx++]
            return pos ? { ...player, x: pos.x, y: pos.y } : player
          }),
        }
      }) as Scenario['teams']
      const players = currentStep.players.map((p) => {
        const target = resetTeams[p.teamIndex].players.find((candidate) => candidate.id === p.playerId)
        return target ? { ...p, x: target.x, y: target.y } : p
      })
      updateCurrentStep({ players })
    }

    const addStep = () => {
      const newStep: ScenarioStep = {
        ...currentStep,
        id: newId(),
        marks: currentStep.marks.map((m) => ({ ...m, id: newId() })),
        players: currentStep.players.map((p) => ({ ...p })),
        label: `Passo ${active.steps.length + 1}`,
      }
      const nextSteps = [...active.steps.slice(0, active.stepIndex + 1), newStep, ...active.steps.slice(active.stepIndex + 1)]
      setActive({ ...active, steps: nextSteps, stepIndex: active.stepIndex + 1, updatedAt: new Date().toISOString() })
      track('scenario_step_added', { sport: active.sport, stepCount: nextSteps.length })
    }

    const deleteStep = () => {
      if (active.steps.length <= 1) {
        onToast('O cenário precisa ter ao menos 1 passo.')
        return
      }
      const nextSteps = active.steps.filter((_, idx) => idx !== active.stepIndex)
      const nextIndex = Math.max(0, active.stepIndex - 1)
      setActive({ ...active, steps: nextSteps, stepIndex: nextIndex, updatedAt: new Date().toISOString() })
    }

    const goStep = (delta: number) => {
      const nextIndex = Math.max(0, Math.min(active.steps.length - 1, active.stepIndex + delta))
      if (nextIndex === active.stepIndex) return
      setActive({ ...active, stepIndex: nextIndex })
      track('scenario_step_navigated', { stepIndex: nextIndex, stepCount: active.steps.length })
    }

    const openPlayerEdit = (teamIndex: 0 | 1, player: Player) => {
      setEditingPlayer({ teamIndex, player })
      setPlayerNameDraft(player.name)
      setPlayerNumberDraft(String(player.number))
      setPlayerOnFieldDraft(player.starter !== false)
    }

    const savePlayerEdit = () => {
      if (!editingPlayer) return
      const parsedNum = Math.max(0, Math.min(99, Number(playerNumberDraft) || editingPlayer.player.number))
      const teams = active.teams.map((team, idx) => {
        if (idx !== editingPlayer.teamIndex) return team
        return {
          ...team,
          players: team.players.map((p) =>
            p.id === editingPlayer.player.id ? { ...p, name: playerNameDraft.trim() || p.name, number: parsedNum } : p,
          ),
        }
      }) as Scenario['teams']
      const players = currentStep.players.map((p) =>
        p.teamIndex === editingPlayer.teamIndex && p.playerId === editingPlayer.player.id
          ? { ...p, onField: playerOnFieldDraft }
          : p,
      )
      const steps = active.steps.map((s, idx) => (idx === active.stepIndex ? { ...s, players } : s))
      setActive({ ...active, teams, steps, updatedAt: new Date().toISOString() })
      setEditingPlayer(null)
    }

    const handleExportSingle = async () => {
      setExporting(true)
      try {
        await exportScenarioStep(active, active.stepIndex, exportFormat)
        track('scenario_exported', { format: exportFormat, stepCount: 1 })
        onToast('Imagem gerada.')
        setExportOpen(false)
      } catch {
        onToast('Não foi possível exportar a imagem.')
      } finally {
        setExporting(false)
      }
    }

    const handleExportCarousel = async () => {
      setExporting(true)
      try {
        await exportScenarioCarousel(active, exportFormat)
        track('scenario_exported', { format: `carousel_${exportFormat}`, stepCount: active.steps.length })
        onToast(`${active.steps.length} imagens geradas.`)
        setExportOpen(false)
      } catch {
        onToast('Não foi possível exportar o carrossel.')
      } finally {
        setExporting(false)
      }
    }

    if (presenting) {
      return (
        <section className="scenario-presentation" role="dialog" aria-label="Modo apresentação">
          <div className="presentation-top">
            <div>
              <span className="eyebrow">{sportNames[active.sport].toUpperCase()} · PASSO {active.stepIndex + 1}/{active.steps.length}</span>
              <h2>{active.title}</h2>
            </div>
            <button type="button" className="secondary-button" onClick={() => setPresenting(false)}><Minimize2 size={17} /> Sair</button>
          </div>
          <TacticalBoard
            board={board}
            isPro
            readOnly
            showCountBadge
            hideMatchActions
            onPlayerMove={() => undefined}
            onMarksChange={() => undefined}
            onResetPositions={() => undefined}
            onProAction={() => undefined}
          />
          <p className="presentation-label">{currentStep.label || 'Sem legenda'}</p>
          <div className="presentation-controls">
            <button type="button" className="secondary-button" disabled={active.stepIndex === 0} onClick={() => goStep(-1)}><ArrowLeft size={18} /> Anterior</button>
            <button type="button" className="primary-button" disabled={active.stepIndex === active.steps.length - 1} onClick={() => goStep(1)}>Próximo <ArrowRight size={18} /></button>
          </div>
        </section>
      )
    }

    return (
      <section className="scenarios-editor">
        <div className="scenarios-editor-top">
          <button type="button" className="back-button" onClick={() => setActive(null)}><ArrowLeft size={17} />Galeria</button>
          <span className="sport-tag">{sportNames[active.sport]}</span>
          <button type="button" className="secondary-button presentation-trigger" onClick={() => setPresenting(true)}><Maximize2 size={16} /> Apresentar</button>
        </div>

        <input
          className="scenario-title-input"
          value={active.title}
          onChange={(e) => setActive({ ...active, title: e.target.value })}
          maxLength={48}
          aria-label="Título do cenário"
        />

        <TacticalBoard
          board={board}
          isPro={isPro}
          showCountBadge
          hideMatchActions
          onPlayerMove={movePlayer}
          onBallMove={moveBall}
          onPlayerSelect={openPlayerEdit}
          onMarksChange={updateMarks}
          onResetPositions={resetPositions}
          onProAction={onProAction}
        />

        <div className="scenario-step-bar">
          <div className="scenario-step-meta">
            <span>PASSO {active.stepIndex + 1}/{active.steps.length}</span>
            <input
              value={currentStep.label}
              onChange={(e) => updateCurrentStep({ label: e.target.value })}
              placeholder="Legenda do passo (ex.: Passa para o 10)"
              maxLength={80}
              aria-label="Legenda do passo"
            />
          </div>
          <div className="scenario-step-actions">
            <button type="button" className="secondary-button" disabled={active.stepIndex === 0} onClick={() => goStep(-1)}><ArrowLeft size={16} /> Anterior</button>
            <button type="button" className="secondary-button" disabled={active.stepIndex === active.steps.length - 1} onClick={() => goStep(1)}>Próximo <ArrowRight size={16} /></button>
            <button type="button" className="primary-button" onClick={addStep}><Plus size={16} /> Passo</button>
            <button type="button" className="icon-button" aria-label="Apagar passo" title="Apagar passo" onClick={deleteStep}><Trash2 size={17} /></button>
          </div>
        </div>

        <div className="scenario-footer">
          <button type="button" className="secondary-button" onClick={() => void saveAsNew()}><Copy size={16} /> Salvar como novo</button>
          <button type="button" className="primary-button" onClick={() => void saveCurrent()}><Save size={16} /> Salvar</button>
          <button type="button" className="finish-button" onClick={() => setExportOpen(true)}><Download size={16} /> Exportar</button>
        </div>

        {exportOpen && (
          <div className="dialog-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setExportOpen(false) }}>
            <section className="event-dialog" role="dialog" aria-modal="true" aria-labelledby="export-dialog-title">
              <div className="dialog-top">
                <span className="pro-badge"><Sparkles size={13} /> CRIATIVO PRO</span>
                <button type="button" className="icon-button" onClick={() => setExportOpen(false)} aria-label="Fechar"><X size={20} /></button>
              </div>
              <h2 id="export-dialog-title">Exportar cenário</h2>
              <div className="export-formats">
                {(['1:1', '9:16', 'default'] as ExportFormat[]).map((fmt) => (
                  <button
                    type="button"
                    key={fmt}
                    className={`sport-option ${exportFormat === fmt ? 'selected' : ''}`}
                    onClick={() => setExportFormat(fmt)}
                  >
                    <strong>{fmt === '1:1' ? '1:1 Post' : fmt === '9:16' ? '9:16 Story' : 'Padrão'}</strong>
                  </button>
                ))}
              </div>
              <div className="dialog-actions">
                <button type="button" className="secondary-button" disabled={exporting} onClick={() => void handleExportCarousel()}>Carrossel ({active.steps.length})</button>
                <button type="button" className="primary-button" disabled={exporting} onClick={() => void handleExportSingle()}><Download size={16} /> {exporting ? 'Gerando…' : 'Passo atual'}</button>
              </div>
            </section>
          </div>
        )}

        {editingPlayer && (
          <div className="dialog-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setEditingPlayer(null) }}>
            <section className="event-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-player-title">
              <div className="dialog-top">
                <span className="eyebrow">EDITAR PEÇA</span>
                <button type="button" className="icon-button" onClick={() => setEditingPlayer(null)} aria-label="Fechar"><X size={20} /></button>
              </div>
              <h2 id="edit-player-title">{active.teams[editingPlayer.teamIndex].name}</h2>
              <div className="edit-player-fields">
                <label className="field-label">Nome (atualiza todos os passos)<input value={playerNameDraft} onChange={(e) => setPlayerNameDraft(e.target.value)} maxLength={24} /></label>
                <label className="field-label">Número<input type="number" min={0} max={99} value={playerNumberDraft} onChange={(e) => setPlayerNumberDraft(e.target.value)} /></label>
                <label className="roster-starter"><input type="checkbox" checked={playerOnFieldDraft} onChange={(e) => setPlayerOnFieldDraft(e.target.checked)} /> Em campo neste passo</label>
              </div>
              <div className="dialog-actions">
                <button type="button" className="secondary-button" onClick={() => setEditingPlayer(null)}>Cancelar</button>
                <button type="button" className="primary-button" onClick={savePlayerEdit}><Check size={16} /> Salvar</button>
              </div>
            </section>
          </div>
        )}
      </section>
    )
  }

  return (
    <section className="scenarios-view">
      <div className="home-heading">
        <div>
          <p className="eyebrow">PRANCHETAGEM PRO <span>·</span> CENÁRIOS</p>
          <h1>Situações<br /><em>de jogo.</em></h1>
          <p className="home-intro">Edite, avance lance a lance e exporte offline.</p>
        </div>
        <div className="sport-filter-pills" role="group" aria-label="Modalidade">
          {(['football', 'futsal', 'basketball'] as Sport[]).map((s) => (
            <button key={s} type="button" className={`sport-pill ${sportFilter === s ? 'selected' : ''}`} onClick={() => setSportFilter(s)}>
              {sportNames[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="scenarios-section">
        <div className="section-heading"><h2>Presets prontos</h2><span>{filteredPresets.length}</span></div>
        <div className="presets-grid">
          {filteredPresets.map((preset) => (
            <button key={preset.key} type="button" className="preset-card" onClick={() => openPreset(preset)}>
              <span className="preset-sport">{sportNames[preset.sport]}</span>
              <strong>{preset.title}</strong>
              <small>{preset.subtitle}</small>
            </button>
          ))}
        </div>
      </div>

      <div className="scenarios-section">
        <div className="section-heading"><h2>Meus cenários</h2><span>{filteredSaved.length}</span></div>
        {filteredSaved.length === 0 ? (
          <div className="empty-state"><p>Nenhum cenário salvo em {sportNames[sportFilter]}. Escolha um preset acima para começar.</p></div>
        ) : (
          <div className="saved-matches">
            {filteredSaved.map((item) => (
              <div className="saved-scenario-row" key={item.id}>
                <button type="button" className="saved-match" onClick={() => setActive(item)}>
                  <span className="saved-match-info">
                    <strong>{item.title}</strong>
                    <small>{item.steps.length} {item.steps.length === 1 ? 'passo' : 'passos'} · {new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(item.updatedAt))}</small>
                  </span>
                  <ArrowRight size={17} />
                </button>
                <div className="saved-scenario-actions">
                  <button type="button" className="icon-button" aria-label={`Duplicar ${item.title}`} onClick={() => void duplicateSaved(item)}><Copy size={16} /></button>
                  <button type="button" className="icon-button" aria-label={`Excluir ${item.title}`} onClick={() => void deleteScenario(item)}><Trash2 size={16} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  )
}
