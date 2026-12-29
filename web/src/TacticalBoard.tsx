import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import {
  ArrowUpRight, Eraser, FileUp, LockKeyhole, Minus, Pencil, Redo2, Replace,
  RotateCcw, Trash2, Undo2,
} from 'lucide-react'
import { newId, type BoardBall, type BoardMark, type BoardState, type Player } from './model'

type Tool = 'move' | 'freehand' | 'line' | 'arrow' | 'eraser'
type Point = { x: number; y: number }
type DraftMark = Omit<BoardMark, 'id'>
type Drag = { kind: 'player'; teamId: string; playerId: string; pointerId: number } | { kind: 'ball'; pointerId: number }
type MarkHistory = { past: BoardMark[][]; future: BoardMark[][] }

const colors = ['#ffffff', '#f07850', '#ffe05c', '#9ce7bd', '#8cc8ff']

function pathFor(points: Point[]): string {
  return points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
}

export function TacticalBoard({
  board,
  isPro = false,
  onPlayerMove,
  onBallMove,
  onPlayerSelect,
  onMarksChange,
  onImportRoster,
  onSubstitute,
  onResetPositions,
  onProAction,
  readOnly = false,
  showCountBadge = false,
  hideMatchActions = false,
}: {
  board: BoardState
  isPro?: boolean
  onPlayerMove: (teamId: string, playerId: string, x: number, y: number) => void
  onBallMove?: (ball: BoardBall) => void
  onPlayerSelect?: (teamIndex: 0 | 1, player: Player) => void
  onMarksChange: (marks: BoardMark[]) => void
  onImportRoster?: () => void
  onSubstitute?: () => void
  onResetPositions: () => void
  onProAction: (feature: string) => void
  readOnly?: boolean
  showCountBadge?: boolean
  hideMatchActions?: boolean
}) {
  const [tool, setTool] = useState<Tool>('move')
  const [color, setColor] = useState(colors[0])
  const [marks, setMarks] = useState<BoardMark[]>(board.marks)
  const [history, setHistory] = useState<MarkHistory>({ past: [], future: [] })
  const [draftMark, setDraftMark] = useState<DraftMark | null>(null)
  const [dragged, setDragged] = useState<{ key: string; x: number; y: number } | null>(null)
  const drawing = useRef<{ kind: DraftMark['kind']; start: Point; points: Point[] } | null>(null)
  const drag = useRef<Drag | null>(null)
  const dragMoved = useRef(false)
  const pitchRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setMarks(board.marks)
  }, [board.id, board.marks])

  useEffect(() => {
    setHistory({ past: [], future: [] })
  }, [board.id])

  const pointFromEvent = (event: PointerEvent): Point => {
    const bounds = pitchRef.current?.getBoundingClientRect()
    if (!bounds) return { x: 50, y: 50 }
    return {
      x: Math.max(0, Math.min(100, ((event.clientX - bounds.left) / bounds.width) * 100)),
      y: Math.max(0, Math.min(100, ((event.clientY - bounds.top) / bounds.height) * 100)),
    }
  }

  const commitMarks = (next: BoardMark[], recordHistory = true) => {
    if (recordHistory) {
      setHistory((prev) => ({ past: [...prev.past.slice(-29), marks], future: [] }))
    }
    setMarks(next)
    onMarksChange(next)
  }

  const handleUndo = () => {
    if (!isPro) {
      onProAction('Desfazer e refazer')
      return
    }
    if (!history.past.length) return
    const previous = history.past[history.past.length - 1]
    setHistory({
      past: history.past.slice(0, -1),
      future: [marks, ...history.future.slice(0, 29)],
    })
    setMarks(previous)
    onMarksChange(previous)
  }

  const handleRedo = () => {
    if (!isPro) {
      onProAction('Desfazer e refazer')
      return
    }
    if (!history.future.length) return
    const next = history.future[0]
    setHistory({
      past: [...history.past.slice(-29), marks],
      future: history.future.slice(1),
    })
    setMarks(next)
    onMarksChange(next)
  }

  const startPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (readOnly || tool === 'move' || tool === 'eraser') return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = pointFromEvent(event)
    drawing.current = { kind: tool, start: point, points: [point] }
    setDraftMark({ kind: tool, color, points: [point] })
  }

  const movePointer = (event: PointerEvent<HTMLDivElement>) => {
    const activeDrag = drag.current
    if (activeDrag?.pointerId === event.pointerId) {
      event.preventDefault()
      dragMoved.current = true
      const point = pointFromEvent(event)
      const key = activeDrag.kind === 'ball' ? 'ball' : `${activeDrag.teamId}:${activeDrag.playerId}`
      setDragged({ key, x: point.x, y: point.y })
      return
    }
    const activeDrawing = drawing.current
    if (!activeDrawing) return
    event.preventDefault()
    const point = pointFromEvent(event)
    const points = activeDrawing.kind === 'freehand' ? [...activeDrawing.points, point] : [activeDrawing.start, point]
    activeDrawing.points = points
    setDraftMark({ kind: activeDrawing.kind, color, points })
  }

  const endPointer = (event: PointerEvent<HTMLDivElement>) => {
    const activeDrag = drag.current
    if (activeDrag?.pointerId === event.pointerId) {
      if (activeDrag.kind === 'ball') {
        const point = dragged?.key === 'ball' ? { x: dragged.x, y: dragged.y } : pointFromEvent(event)
        onBallMove?.(point)
      } else {
        const key = `${activeDrag.teamId}:${activeDrag.playerId}`
        if (dragMoved.current) {
          const point = dragged?.key === key ? { x: dragged.x, y: dragged.y } : pointFromEvent(event)
          onPlayerMove(activeDrag.teamId, activeDrag.playerId, point.x, point.y)
        } else if (onPlayerSelect) {
          const teamIndex = board.teams[0].id === activeDrag.teamId ? 0 : 1
          const player = board.teams[teamIndex].players.find((p) => p.id === activeDrag.playerId)
          if (player) onPlayerSelect(teamIndex, player)
        }
      }
      drag.current = null
      dragMoved.current = false
      setDragged(null)
    }
    const activeDrawing = drawing.current
    if (activeDrawing) {
      const point = pointFromEvent(event)
      const points = activeDrawing.kind === 'freehand' ? activeDrawing.points : [activeDrawing.start, point]
      if (points.length > 1) commitMarks([...marks, { id: newId(), kind: activeDrawing.kind, color, points }])
      drawing.current = null
      setDraftMark(null)
    }
  }

  const removeMark = (event: PointerEvent<SVGPathElement>, id: string) => {
    if (tool !== 'eraser') return
    event.stopPropagation()
    commitMarks(marks.filter((mark) => mark.id !== id))
  }

  const tools: Array<{ id: Tool; label: string; icon: typeof Pencil; pro?: boolean }> = [
    { id: 'move', label: 'Mover peças', icon: Replace },
    { id: 'freehand', label: 'Lápis', icon: Pencil, pro: true },
    { id: 'line', label: 'Linha', icon: Minus, pro: true },
    { id: 'arrow', label: 'Seta', icon: ArrowUpRight, pro: true },
    { id: 'eraser', label: 'Apagar traço', icon: Eraser, pro: true },
  ]

  const homeCount = board.teams[0].players.filter((p) => p.starter !== false).length
  const awayCount = board.teams[1].players.filter((p) => p.starter !== false).length
  const unequal = homeCount !== awayCount

  const ballPos = dragged?.key === 'ball' ? dragged : board.ball

  return <div className="tactical-board">
    {!readOnly && <div className="board-toolbar" aria-label="Ferramentas da prancheta">
      <div className="board-tool-group">{tools.map(({ id, label, icon: Icon, pro }) => <button type="button" className={`board-tool ${tool === id ? 'selected' : ''} ${pro && !isPro ? 'board-pro-action' : ''}`} key={id} aria-label={pro && !isPro ? `${label} (Pro)` : label} aria-pressed={tool === id} title={pro && !isPro ? `${label} · Pro` : label} onClick={() => pro && !isPro ? onProAction(label) : setTool(id)}><Icon size={18} />{pro && !isPro && <LockKeyhole className="board-lock" size={11} />}</button>)}</div>
      <span className="board-toolbar-divider" />
      <button type="button" className={`board-tool ${isPro ? '' : 'board-pro-action'}`} disabled={isPro && history.past.length === 0} aria-label={isPro ? 'Desfazer' : 'Desfazer (Pro)'} title={isPro ? 'Desfazer' : 'Desfazer · Pro'} onClick={handleUndo}><Undo2 size={18} />{!isPro && <LockKeyhole className="board-lock" size={11} />}</button>
      <button type="button" className={`board-tool ${isPro ? '' : 'board-pro-action'}`} disabled={isPro && history.future.length === 0} aria-label={isPro ? 'Refazer' : 'Refazer (Pro)'} title={isPro ? 'Refazer' : 'Refazer · Pro'} onClick={handleRedo}><Redo2 size={18} />{!isPro && <LockKeyhole className="board-lock" size={11} />}</button>
      <div className="board-colors" aria-label="Cor do desenho">{colors.map((item) => <button type="button" key={item} className={`board-color ${color === item ? 'selected' : ''}`} aria-label={`Usar cor ${item}`} aria-pressed={color === item} style={{ backgroundColor: item }} onClick={() => setColor(item)} />)}</div>
      <button type="button" className={`board-tool board-destructive ${isPro ? '' : 'board-pro-action'}`} aria-label={isPro ? 'Limpar desenhos' : 'Limpar desenhos (Pro)'} title={isPro ? 'Limpar desenhos' : 'Limpar desenhos · Pro'} onClick={() => isPro ? commitMarks([]) : onProAction('Limpar desenhos')}><Trash2 size={18} />{!isPro && <LockKeyhole className="board-lock" size={11} />}</button>
      <button type="button" className="board-tool" aria-label="Resetar posições" title="Resetar posições" onClick={onResetPositions}><RotateCcw size={18} /></button>
      {!hideMatchActions && onSubstitute && onImportRoster && <>
        <span className="board-toolbar-divider" />
        <button type="button" className={`board-action ${isPro ? '' : 'premium-board-action'}`} onClick={onSubstitute}><Replace size={17} /><span>Substituir</span>{!isPro && <LockKeyhole size={12} />}</button>
        <button type="button" className={`board-action ${isPro ? '' : 'premium-board-action'}`} onClick={onImportRoster}><FileUp size={17} /><span>Escalação</span>{!isPro && <LockKeyhole size={12} />}</button>
      </>}
    </div>}

    {showCountBadge && (
      <div className={`board-count-badge ${unequal ? 'is-unequal' : ''}`}>
        <span>{board.teams[0].name}: <strong>{homeCount}</strong></span>
        <span className="board-count-sep">×</span>
        <span>{board.teams[1].name}: <strong>{awayCount}</strong></span>
        {unequal && <span className="board-count-alert">{homeCount > awayCount ? 'Superioridade numérica' : 'Inferioridade numérica'}</span>}
      </div>
    )}

    <div ref={pitchRef} className={`pitch ${board.sport} board-tool-${tool}`} onPointerDown={startPointer} onPointerMove={movePointer} onPointerUp={endPointer} onPointerCancel={endPointer}>
      <div className="pitch-lines"><span className="pitch-midline" /><span className="pitch-circle" /><span className="pitch-box top" /><span className="pitch-box bottom" /><span className="pitch-goal top" /><span className="pitch-goal bottom" /></div>
      <svg className="board-drawings" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>{marks.filter((mark) => mark.kind === 'arrow').map((mark) => <marker key={mark.id} id={`board-arrow-${mark.id}`} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0,0 L5,2.5 L0,5 z" fill={mark.color} /></marker>)}</defs>
        {[...marks.map((mark) => ({ ...mark, draft: false })), ...(draftMark ? [{ ...draftMark, id: 'preview', draft: true }] : [])].map((mark) => <path key={mark.id} d={pathFor(mark.points)} fill="none" stroke={mark.color} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray={mark.draft ? '2 1.5' : undefined} markerEnd={mark.kind === 'arrow' && !mark.draft ? `url(#board-arrow-${mark.id})` : undefined} pointerEvents="stroke" onPointerDown={(event) => mark.draft ? undefined : removeMark(event, mark.id)} />)}
      </svg>
      {board.teams.flatMap((team, teamIndex) => team.players.filter((player) => player.starter !== false).map((player) => {
        const key = `${team.id}:${player.id}`
        const position = dragged?.key === key ? dragged : player
        return <button type="button" className={`pitch-player team-${teamIndex}`} key={player.id} disabled={readOnly} style={{ left: `${position.x}%`, top: `${position.y}%`, '--player-color': team.color } as CSSProperties} aria-label={`${player.number}. ${player.name}, ${team.name}. Arrastar para mover`} title={`${team.name} · ${player.name}`} onPointerDown={(event) => {
          if (readOnly || tool !== 'move') return
          event.preventDefault()
          event.stopPropagation()
          event.currentTarget.setPointerCapture(event.pointerId)
          dragMoved.current = false
          drag.current = { kind: 'player', teamId: team.id, playerId: player.id, pointerId: event.pointerId }
          setDragged({ key, x: player.x, y: player.y })
        }}><b>{player.number}</b><small>{player.name.replace('Jogador ', 'J')}</small></button>
      }))}
      {ballPos && (
        <button
          type="button"
          className="pitch-ball"
          disabled={readOnly || !onBallMove}
          style={{ left: `${ballPos.x}%`, top: `${ballPos.y}%` }}
          aria-label="Bola. Arrastar para mover"
          onPointerDown={(event) => {
            if (readOnly || tool !== 'move' || !onBallMove) return
            event.preventDefault()
            event.stopPropagation()
            event.currentTarget.setPointerCapture(event.pointerId)
            dragMoved.current = false
            drag.current = { kind: 'ball', pointerId: event.pointerId }
            setDragged({ key: 'ball', x: ballPos.x, y: ballPos.y })
          }}
        />
      )}
      <span className="pitch-sport-mark">{board.sport === 'basketball' ? 'CENTRO' : 'MEIO-CAMPO'}</span>
    </div>
  </div>
}
