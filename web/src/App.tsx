import { useEffect, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import {
  ArrowLeft, ArrowRight, BarChart3, Check, ChevronDown, CircleHelp, Clock3,
  Copy, Download, Flag, Goal, Home as HomeIcon, LockKeyhole, Pause, Pencil,
  Play, Plus, RotateCcw, Share2, Shield, Sparkles, Sun, Undo2, UserRound,
  Wifi, WifiOff, X,
} from 'lucide-react'
import { database, loadMatchesForUser, pendingEventKey, recoverInterruptedEvent } from './db'
import {
  clockElapsedMs, createTeam, eventLabels, eventSymbols, formatClock,
  formationOptions, newId, periodLabel, periodsForSport, scoreFor, sportNames,
  type BoardMark, type BoardState, type EventKind, type Match, type MatchEvent,
  type Sport,
} from './model'
import { sessionDurationMs, track, trackInstallAccepted } from './telemetry'
import { TacticalBoard } from './TacticalBoard'
import { ScenariosView } from './ScenariosView'
import { exportMatchSummaryImage } from './exportCanvas'
import { RosterImportDialog } from './RosterImportDialog'
import { AuthScreen } from './AuthScreen'
import type { ImportedPlayer } from './rosterImport'
import { loadCurrentProfile, saveCurrentProfile } from './profile'
import { joinMatchShare, type ShareStatus } from './sharing'
import { supabase } from './supabase'
import { LandingPage } from './LandingPage'
import { BrandMark } from './BrandMark'
import { OnboardingTour, hasCompletedOnboarding, markOnboardingCompleted } from './OnboardingTour'

type View = 'home' | 'create' | 'match' | 'summary' | 'watch' | 'profile' | 'scenarios'
type NavigationSection = 'matches' | 'board' | 'scenarios' | 'profile'
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
type Draft = { name: string; color: string; formation: string; logo: string }
type DraftSide = 'home' | 'away'

const eventKinds: EventKind[] = ['goal', 'yellow', 'red', 'foul', 'penalty', 'substitution', 'note']
const teamColors = ['#d94735', '#246b54', '#2259a6', '#e3b333', '#793d91', '#111c2c']
const sunModeKey = 'pranchetagem-sun-mode'

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

function sportIcon(sport: Sport): string {
  return sport === 'basketball' ? '◉' : '⚽'
}

function App() {
  const isAppRoute = location.pathname.replace(/\/+$/, '') === '/app'
  const authInitialMode = new URLSearchParams(location.search).get('auth') === 'signup' ? 'sign-up' : 'sign-in'
  const [matches, setMatches] = useState<Match[]>([])
  const [match, setMatch] = useState<Match | null>(null)
  const [view, setView] = useState<View>('home')
  const [loading, setLoading] = useState(true)
  const [authReady, setAuthReady] = useState(false)
  const [session, setSession] = useState<Session | null>(null)
  const [passwordRecovery, setPasswordRecovery] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [installPrompt, setInstallPrompt] = useState<InstallPrompt | null>(null)
  const [eventKind, setEventKind] = useState<EventKind | null>(null)
  const [toast, setToast] = useState('')
  const [sport, setSport] = useState<Sport>('football')
  const [homeDraft, setHomeDraft] = useState<Draft>({ name: 'Meu time', color: teamColors[0], formation: '4-3-3', logo: '' })
  const [awayDraft, setAwayDraft] = useState<Draft>({ name: 'Adversário', color: teamColors[2], formation: '4-3-3', logo: '' })
  const [eventTeamId, setEventTeamId] = useState('')
  const [eventPlayerId, setEventPlayerId] = useState('')
  const [eventNoteText, setEventNoteText] = useState('')
  const [editingEventId, setEditingEventId] = useState<string | null>(null)
  const [outgoingPlayerId, setOutgoingPlayerId] = useState('')
  const [incomingPlayerId, setIncomingPlayerId] = useState('')
  const [sunMode, setSunMode] = useState(() => localStorage.getItem(sunModeKey) === 'true')
  const [rosterImportOpen, setRosterImportOpen] = useState(false)
  const [shareDialogOpen, setShareDialogOpen] = useState(false)
  const [watchId, setWatchId] = useState(() => new URLSearchParams(location.hash.slice(1)).get('watch'))
  const [watchMatch, setWatchMatch] = useState<Match | null>(null)
  const [watchStatus, setWatchStatus] = useState<ShareStatus | 'idle'>('idle')
  const [profileName, setProfileName] = useState('')
  const [profileNameDraft, setProfileNameDraft] = useState(profileName)
  const [profileUsername, setProfileUsername] = useState('')
  const [isPro, setIsPro] = useState(false)
  const [proStatusUserId, setProStatusUserId] = useState<string | null>(null)
  const [proDialogFeature, setProDialogFeature] = useState<string | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [passwordChangeClearedFor, setPasswordChangeClearedFor] = useState<string | null>(null)
  const mustChangePassword = Boolean(
    session?.user.user_metadata?.must_change_password === true &&
    passwordChangeClearedFor !== session.user.id,
  )
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true)
      return
    }
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession)
      setAuthReady(true)
      if (event === 'PASSWORD_RECOVERY') setPasswordRecovery(true)
    })
    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    const updateConnection = () => setOnline(navigator.onLine)
    const captureInstallPrompt = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as InstallPrompt)
    }
    window.addEventListener('online', updateConnection)
    window.addEventListener('offline', updateConnection)
    window.addEventListener('beforeinstallprompt', captureInstallPrompt)
    window.addEventListener('appinstalled', trackInstallAccepted)
    return () => {
      window.removeEventListener('online', updateConnection)
      window.removeEventListener('offline', updateConnection)
      window.removeEventListener('beforeinstallprompt', captureInstallPrompt)
    }
  }, [])

  useEffect(() => {
    if (!authReady) return
    if (!session || watchId || mustChangePassword) {
      setLoading(false)
      return
    }

    let active = true
    setLoading(true)
    void (async () => {
      await loadMatchesForUser(session.user.id)
      await recoverInterruptedEvent(session.user.id)
      const stored = await loadMatchesForUser(session.user.id)
      if (!active) return
      setMatches(stored)
      if (stored.length) {
        markOnboardingCompleted(session.user.id)
        setShowOnboarding(false)
        const latest = stored[0]
        setMatch(latest)
        setView(latest.status === 'finished' ? 'summary' : 'match')
      } else {
        setView('home')
        if (!hasCompletedOnboarding(session.user.id)) {
          setShowOnboarding(true)
          track('onboarding_started')
        } else {
          setShowOnboarding(false)
        }
      }
      setLoading(false)
    })().catch((error: unknown) => {
      if (!active) return
      setToast(error instanceof Error ? error.message : 'Não foi possível carregar suas partidas.')
      setLoading(false)
    })
    return () => { active = false }
  }, [authReady, session?.user.id, watchId, mustChangePassword])

  useEffect(() => {
    if (!session) {
      setIsPro(false)
      setProStatusUserId(null)
      return
    }

    let active = true
    setProStatusUserId(null)
    const userId = session.user.id
    void loadCurrentProfile().then((profile) => {
      if (!active) return
      setIsPro(profile.is_pro)
      setProStatusUserId(userId)
    }).catch((error: unknown) => {
      if (!active) return
      setIsPro(false)
      setProStatusUserId(userId)
      setToast(error instanceof Error ? error.message : 'Não foi possível verificar seu plano.')
    })
    return () => { active = false }
  }, [session?.user.id])

  useEffect(() => {
    if (view !== 'profile' || !session) return
    let active = true
    void loadCurrentProfile().then((profile) => {
      if (!active) return
      setProfileName(profile.display_name)
      setProfileNameDraft(profile.display_name)
      setProfileUsername(profile.username ?? '')
    }).catch((error: unknown) => {
      if (active) setToast(error instanceof Error ? error.message : 'Não foi possível carregar o perfil.')
    })
    return () => { active = false }
  }, [view, session?.user.id])

  useEffect(() => {
    if (!watchId) return
    let active = true
    let disconnect: (() => Promise<void>) | undefined
    setView('watch')
    setWatchStatus('connecting')
    void joinMatchShare(watchId, setWatchMatch, setWatchStatus).then((close) => {
      if (active) disconnect = close
      else void close()
    }).catch(() => setWatchStatus('error'))
    return () => {
      active = false
      void disconnect?.()
    }
  }, [watchId])

  useEffect(() => {
    if (!isAppRoute && watchId) {
      location.replace(`/app${location.search}${location.hash}`)
    }
  }, [isAppRoute, watchId])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    localStorage.setItem(sunModeKey, String(sunMode))
  }, [sunMode])

  useEffect(() => {
    if (view !== 'match' || !('wakeLock' in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = async () => {
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockSentinel> } }
        if (!nav.wakeLock || cancelled) return
        sentinel = await nav.wakeLock.request('screen')
      } catch {
        // Wake lock optional when denied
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
  }, [view])

  const refreshMatches = async () => {
    if (!session) {
      setMatches([])
      return
    }
    setMatches(await loadMatchesForUser(session.user.id))
  }

  const openShareDialog = () => {
    setShareDialogOpen(true)
  }

  const persistMatch = async (updated: Match) => {
    if (!session || updated.ownerId !== session.user.id) {
      throw new Error('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
    }
    await database.matches.put(updated)
    setMatch(updated)
    await refreshMatches()
  }

  const updateDraft = (side: DraftSide, field: keyof Draft, value: string) => {
    const setDraft = side === 'home' ? setHomeDraft : setAwayDraft
    const draft = side === 'home' ? homeDraft : awayDraft
    setDraft({ ...draft, [field]: value })
  }

  const selectLogo = (side: DraftSide, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 1_500_000) {
      setToast('Escolha uma imagem menor que 1,5 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => updateDraft(side, 'logo', String(reader.result))
    reader.readAsDataURL(file)
  }

  const resetDrafts = (nextSport: Sport) => {
    setSport(nextSport)
    const formation = formationOptions[nextSport][0]
    setHomeDraft({ ...homeDraft, formation })
    setAwayDraft({ ...awayDraft, formation })
  }

  const createMatch = async (event: FormEvent) => {
    event.preventDefault()
    if (!session) {
      setToast('Entre novamente para criar uma partida.')
      return
    }
    const now = new Date().toISOString()
    const created: Match = {
      id: newId(),
      clientId: newId(),
      ownerId: session.user.id,
      sport,
      teams: [
        createTeam(homeDraft.name.trim() || 'Meu time', homeDraft.color, homeDraft.formation, sport, homeDraft.logo || undefined),
        createTeam(awayDraft.name.trim() || 'Adversário', awayDraft.color, awayDraft.formation, sport, awayDraft.logo || undefined, true),
      ],
      events: [],
      status: 'live',
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    }
    await database.matches.put(created)
    markOnboardingCompleted(session.user.id)
    setShowOnboarding(false)
    const count = Number(localStorage.getItem('pranchetagem-match-count') ?? '0') + 1
    localStorage.setItem('pranchetagem-match-count', String(count))
    track('match_created', { matchId: created.clientId, sport })
    if (count === 2) track('match_second_created', { matchId: created.clientId, sport })
    setMatch(created)
    setView('match')
    await refreshMatches()
  }

  const openMatch = (selected: Match) => {
    setMatch(selected)
    setView(selected.status === 'finished' ? 'summary' : 'match')
  }

  const beginEvent = (kind: EventKind) => {
    if (!match) return
    setEditingEventId(null)
    setEventKind(kind)
    setEventTeamId(match.teams[0].id)
    setEventPlayerId('')
    setEventNoteText('')
    setOutgoingPlayerId(match.teams[0].players.find((player) => player.starter !== false)?.id ?? '')
    setIncomingPlayerId(match.teams[0].players.find((player) => player.starter === false)?.id ?? '')
  }

  const beginEditEvent = (existing: MatchEvent) => {
    if (!match) return
    setEditingEventId(existing.id)
    setEventKind(existing.kind)
    setEventTeamId(existing.teamId)
    const team = match.teams.find((item) => item.id === existing.teamId)
    const matchedPlayer = team?.players.find((p) => p.name === existing.playerName)
    setEventPlayerId(matchedPlayer?.id ?? '')
    setEventNoteText(existing.kind === 'note' ? existing.playerName : existing.detail ?? '')
    setOutgoingPlayerId(team?.players.find((p) => p.starter !== false)?.id ?? '')
    setIncomingPlayerId(team?.players.find((p) => p.starter === false)?.id ?? '')
  }

  const undoLastEvent = async () => {
    if (!match || !match.events.length) return
    if (!session || match.ownerId !== session.user.id) {
      setToast('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
      return
    }
    const removed = match.events[match.events.length - 1]
    const updated: Match = {
      ...match,
      events: match.events.slice(0, -1),
      updatedAt: new Date().toISOString(),
    }
    await persistMatch(updated)
    track('event_undone', { kind: removed.kind, matchId: match.clientId })
    setToast(`Desfeito: ${eventLabels[removed.kind]}`)
  }

  const toggleClock = () => {
    if (!match) return
    const now = Date.now()
    const currentClock = match.clock ?? { elapsedMs: 0, period: 1 }
    const nextClock = currentClock.runningSince
      ? { ...currentClock, elapsedMs: clockElapsedMs(match, now), runningSince: undefined }
      : { ...currentClock, runningSince: new Date(now).toISOString() }
    void persistMatch({ ...match, clock: nextClock, updatedAt: new Date(now).toISOString() })
  }

  const changePeriod = (period: number) => {
    if (!match) return
    const now = Date.now()
    const currentClock = match.clock ?? { elapsedMs: 0, period: 1 }
    const elapsedMs = currentClock.runningSince ? clockElapsedMs(match, now) : currentClock.elapsedMs
    void persistMatch({
      ...match,
      clock: { ...currentClock, elapsedMs, runningSince: undefined, period },
      updatedAt: new Date(now).toISOString(),
    })
  }

  const saveEvent = async (event: FormEvent) => {
    event.preventDefault()
    if (!match || !eventKind) return
    if (!session || match.ownerId !== session.user.id) {
      setToast('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
      return
    }
    const team = match.teams.find((item) => item.id === eventTeamId)
    if (!team) return
    const player = team.players.find((item) => item.id === eventPlayerId)
    const outgoing = team.players.find((item) => item.id === outgoingPlayerId)
    const incoming = team.players.find((item) => item.id === incomingPlayerId)
    if (eventKind === 'substitution' && !editingEventId && (!outgoing || !incoming || outgoing.id === incoming.id)) {
      setToast('Importe uma escalação com reservas para registrar a substituição.')
      return
    }
    const now = new Date().toISOString()
    if (editingEventId) {
      const updatedEvents = match.events.map((item) => {
        if (item.id !== editingEventId) return item
        return {
          ...item,
          kind: eventKind,
          teamId: team.id,
          teamName: team.name,
          playerName: eventKind === 'note' ? (eventNoteText.trim() || 'Nota') : eventKind === 'substitution' ? item.playerName : (player?.name ?? ''),
          detail: eventKind === 'note' ? undefined : eventKind === 'substitution' ? item.detail : (player ? `#${player.number}` : undefined),
        }
      })
      await persistMatch({ ...match, events: updatedEvents, updatedAt: now })
      track('event_edited', { kind: eventKind, matchId: match.clientId })
      setEditingEventId(null)
      setEventKind(null)
      setEventNoteText('')
      setToast(`${eventLabels[eventKind]} atualizado.`)
      return
    }
    const elapsedMinute = Math.max(1, Math.floor(clockElapsedMs(match) / 60_000) + 1)
    const newEvent: MatchEvent = {
      id: newId(),
      clientId: newId(),
      kind: eventKind,
      teamId: team.id,
      teamName: team.name,
      playerName: eventKind === 'note'
        ? (eventNoteText.trim() || 'Nota tática')
        : eventKind === 'substitution'
          ? `${outgoing?.name ?? 'Sai'} → ${incoming?.name ?? 'Entra'}`
          : player?.name ?? '',
      detail: eventKind === 'note' || eventKind === 'substitution' ? undefined : player ? `#${player.number}` : undefined,
      createdAt: now,
      minute: elapsedMinute,
      period: match.clock?.period ?? 1,
    }
    localStorage.setItem(pendingEventKey, JSON.stringify({ matchId: match.id, ownerId: session.user.id, event: newEvent }))
    try {
      const teams = eventKind === 'substitution' ? match.teams.map((item) => item.id !== team.id ? item : {
        ...item,
        players: item.players.map((candidate) => candidate.id === outgoing?.id
          ? { ...candidate, starter: false }
          : candidate.id === incoming?.id
            ? { ...candidate, starter: true, x: outgoing?.x ?? candidate.x, y: outgoing?.y ?? candidate.y }
            : candidate),
      }) as Match['teams'] : match.teams
      const updated: Match = { ...match, teams, events: [...match.events, newEvent], updatedAt: now }
      await database.transaction('rw', database.matches, async () => database.matches.put(updated))
      localStorage.removeItem(pendingEventKey)
      setMatch(updated)
      setEventKind(null)
      setEventNoteText('')
      await refreshMatches()
      setToast(`${eventLabels[eventKind]} registrado · ${team.name}`)
    } catch {
      setToast('Não foi possível salvar. O registro segue na fila local.')
    }
  }

  const finishMatch = async () => {
    if (!match) return
    if (!session || match.ownerId !== session.user.id) {
      setToast('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
      return
    }
    const now = new Date().toISOString()
    const finished = { ...match, status: 'finished' as const, finishedAt: now, updatedAt: now }
    await database.matches.put(finished)
    setMatch(finished)
    setView('summary')
    track('match_finished', { matchId: finished.clientId, eventCount: finished.events.length })
    if (finished.events.length >= 3) {
      track('value_moment_reached', {
        matchId: finished.clientId,
        events: finished.events.length,
        ms_desde_abertura_sessao: sessionDurationMs(),
        sem_conta: true,
      })
      track('install_prompt_shown', { matchId: finished.clientId })
    }
    await refreshMatches()
  }

  const acceptInstall = async () => {
    if (!installPrompt) return
    await installPrompt.prompt()
    const choice = await installPrompt.userChoice
    if (choice.outcome === 'accepted') trackInstallAccepted()
    setInstallPrompt(null)
  }

  const newMatch = () => {
    setMatch(null)
    setSport('football')
    setHomeDraft({ name: 'Meu time', color: teamColors[0], formation: '4-3-3', logo: '' })
    setAwayDraft({ name: 'Adversário', color: teamColors[2], formation: '4-3-3', logo: '' })
    setView('create')
  }

  const copyLastLineup = () => {
    const previous = matches[0]
    if (!previous) return
    setSport(previous.sport)
    setHomeDraft({
      name: previous.teams[0].name,
      color: previous.teams[0].color,
      formation: previous.teams[0].formation,
      logo: previous.teams[0].logo ?? '',
    })
    setAwayDraft({
      name: previous.teams[1].name,
      color: previous.teams[1].color,
      formation: previous.teams[1].formation,
      logo: previous.teams[1].logo ?? '',
    })
    setToast('Escalação da última partida copiada.')
  }

  const createNextMatchFrom = async (source: Match) => {
    if (!session) {
      setToast('Entre novamente para criar uma partida.')
      return
    }
    const now = new Date().toISOString()
    const clonedTeams = source.teams.map((team) => ({
      ...team,
      id: newId(),
      players: team.players.map((player) => ({ ...player, id: newId() })),
    })) as Match['teams']
    const next: Match = {
      id: newId(),
      clientId: newId(),
      ownerId: session.user.id,
      sport: source.sport,
      teams: clonedTeams,
      events: [],
      clock: { elapsedMs: 0, period: 1 },
      status: 'live',
      startedAt: now,
      createdAt: now,
      updatedAt: now,
    }
    await database.matches.put(next)
    const count = Number(localStorage.getItem('pranchetagem-match-count') ?? '0') + 1
    localStorage.setItem('pranchetagem-match-count', String(count))
    track('match_created', { matchId: next.clientId, sport: next.sport, clonedFrom: source.clientId })
    if (count === 2) track('match_second_created', { matchId: next.clientId, sport: next.sport })
    setMatch(next)
    setView('match')
    await refreshMatches()
    setToast('Nova partida criada a partir desta.')
  }

  const savePostMatchNote = async (target: Match, note: string) => {
    await persistMatch({ ...target, postMatchNote: note, updatedAt: new Date().toISOString() })
  }

  const navigate = (section: NavigationSection) => {
    if (section === 'matches') {
      setView('home')
      return
    }
    if (section === 'board') {
      const activeMatch = match?.status === 'live' ? match : matches.find((item) => item.status === 'live')
      if (activeMatch) {
        setMatch(activeMatch)
        setView('match')
      } else {
        newMatch()
      }
      return
    }
    if (section === 'scenarios') {
      setView('scenarios')
      return
    }
    setProfileNameDraft(profileName)
    setView('profile')
  }

  const requestProAction = (feature: string) => {
    if (isPro) {
      setToast(`${feature} ainda não está disponível.`)
      return
    }
    setProDialogFeature(feature)
  }

  const openRosterImport = () => {
    if (isPro) setRosterImportOpen(true)
    else requestProAction('Importar escalações')
  }

  const openSubstitution = () => {
    if (isPro) beginEvent('substitution')
    else requestProAction('Substituir peças na prancheta')
  }

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault()
    try {
      const profile = await saveCurrentProfile(profileNameDraft)
      setProfileName(profile.display_name)
      setProfileNameDraft(profile.display_name)
      setProfileUsername(profile.username ?? '')
      setIsPro(profile.is_pro)
      setToast('Perfil atualizado.')
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Não foi possível salvar o perfil.')
    }
  }

  const signOut = async () => {
    if (!supabase) return
    const { error } = await supabase.auth.signOut()
    if (error) {
      setToast(`Não foi possível sair: ${error.message}`)
      return
    }
    setPasswordRecovery(false)
    setProfileName('')
    setProfileUsername('')
    setIsPro(false)
    setProStatusUserId(null)
    setPasswordChangeClearedFor(null)
    setShowOnboarding(false)
    setMatches([])
    setMatch(null)
    setView('home')
  }

  const completeOnboarding = () => {
    if (session) markOnboardingCompleted(session.user.id)
    setShowOnboarding(false)
    track('onboarding_completed')
  }

  const skipOnboarding = () => {
    if (session) markOnboardingCompleted(session.user.id)
    setShowOnboarding(false)
    track('onboarding_skipped')
  }

  const startMatchFromOnboarding = () => {
    if (session) markOnboardingCompleted(session.user.id)
    setShowOnboarding(false)
    track('onboarding_completed', { action: 'create_match' })
    newMatch()
  }

  const updatePlayerPosition = (teamId: string, playerId: string, x: number, y: number) => {
    if (!match) return
    if (!session || match.ownerId !== session.user.id) {
      setToast('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
      return
    }
    const updated: Match = {
      ...match,
      teams: match.teams.map((team) => team.id !== teamId ? team : {
        ...team,
        players: team.players.map((player) => player.id === playerId ? { ...player, x, y } : player),
      }) as Match['teams'],
      updatedAt: new Date().toISOString(),
    }
    setMatch(updated)
    void database.matches.put(updated).then(refreshMatches)
  }

  const updateBoardMarks = (boardMarks: BoardMark[]) => {
    if (!match) return
    if (!session || match.ownerId !== session.user.id) {
      setToast('Sua sessão não corresponde a esta partida. Entre novamente para continuar.')
      return
    }
    const updated = { ...match, boardMarks, updatedAt: new Date().toISOString() }
    setMatch(updated)
    void database.matches.put(updated).then(refreshMatches)
  }

  const resetPlayerPositions = () => {
    if (!match) return
    const teams = match.teams.map((team, teamIndex) => {
      const positions = createTeam(team.name, team.color, team.formation, match.sport, team.logo, teamIndex === 1).players
      let index = 0
      return {
        ...team,
        players: team.players.map((player) => {
          if (player.starter === false) return player
          const position = positions[index++]
          return position ? { ...player, x: position.x, y: position.y } : player
        }),
      }
    }) as Match['teams']
    void persistMatch({ ...match, teams, updatedAt: new Date().toISOString() })
  }

  const applyRoster = (teamId: string, imported: ImportedPlayer[]) => {
    if (!match) return
    const teams = match.teams.map((team, teamIndex) => {
      if (team.id !== teamId) return team
      const existing = team.players.filter((player) => player.starter !== false)
      const defaults = createTeam(team.name, team.color, team.formation, match.sport, team.logo, teamIndex === 1).players
      let starterIndex = 0
      return {
        ...team,
        players: imported.map((player) => {
          const positionIndex = starterIndex
          if (player.starter) starterIndex += 1
          const position = player.starter ? (existing[positionIndex] ?? defaults[positionIndex]) : undefined
          return {
            id: newId(),
            name: player.name.trim(),
            number: player.number,
            x: position?.x ?? 50,
            y: position?.y ?? 50,
            starter: player.starter,
          }
        }),
      }
    }) as Match['teams']
    setRosterImportOpen(false)
    void persistMatch({ ...match, teams, updatedAt: new Date().toISOString() })
    setToast('Elenco atualizado.')
  }

  const leaveWatch = () => {
    history.replaceState(null, '', location.pathname)
    setWatchId(null)
    setWatchMatch(null)
    setWatchStatus('idle')
    setView('home')
  }

  if (!isAppRoute && watchId) return <div className="boot-screen"><span className="boot-mark">P.</span><span>Abrindo a partida compartilhada</span></div>
  if (!isAppRoute) {
    return <LandingPage
      onSignIn={() => window.location.assign('/app?auth=login')}
      onSignUp={() => window.location.assign('/app?auth=signup')}
    />
  }
  if (!watchId && !authReady) return <div className="boot-screen"><span className="boot-mark">P.</span><span>Verificando sua sessão</span></div>
  if (!watchId && (!session || passwordRecovery || mustChangePassword)) {
    return <AuthScreen
      recoveryMode={passwordRecovery}
      forcePasswordChange={Boolean(session && !passwordRecovery && mustChangePassword)}
      initialMode={authInitialMode}
      onRecoveryComplete={() => setPasswordRecovery(false)}
      onPasswordChangeComplete={() => {
        if (session) setPasswordChangeClearedFor(session.user.id)
        track('first_login_password_changed')
        setToast('Senha definitiva salva.')
      }}
    />
  }
  if (loading || (!watchId && session && proStatusUserId !== session.user.id)) {
    return <div className="boot-screen"><span className="boot-mark">P.</span><span>Preparando a prancheta</span></div>
  }

  const activeSection: NavigationSection = view === 'profile' ? 'profile' : view === 'scenarios' ? 'scenarios' : view === 'match' ? 'board' : 'matches'

  return (
    <div className={`app-shell ${sunMode ? 'sun-mode' : ''}`}>
      <header className="topbar">
        <button className="brand" onClick={() => setView('home')} aria-label="Início"><BrandMark /><span>PRANCHETAGEM</span></button>
        <AppNavigation mode="desktop" current={activeSection} onNavigate={navigate} isPro={isPro} />
        <div className="topbar-right">
          <button type="button" className={`sun-toggle ${sunMode ? 'active' : ''}`} onClick={() => setSunMode((value) => !value)} aria-pressed={sunMode} aria-label="Alternar modo sol de alto contraste" title="Modo sol / alto contraste"><Sun size={15} /><span>Sol</span></button>
          <div data-onboarding="connection" className={`connection ${online ? 'is-online' : 'is-offline'}`} aria-live="polite" aria-label={online ? 'Conectado' : 'Sem conexão'} title={online ? 'Conectado' : 'Sem conexão'}>{online ? <Wifi size={15} /> : <WifiOff size={15} />}<span>{online ? 'Online' : 'Offline'}</span></div>
        </div>
      </header>

      <main className="page-content">
        {view === 'home' && <Home matches={matches} onNew={newMatch} onOpen={openMatch} />}
        {view === 'create' && <CreateMatch sport={sport} home={homeDraft} away={awayDraft} hasPrevious={matches.length > 0} onCopyLast={copyLastLineup} onSport={resetDrafts} onChange={updateDraft} onLogo={selectLogo} onSubmit={createMatch} onCancel={() => setView('home')} />}
        {view === 'match' && match && <LiveMatch match={match} isPro={isPro} onEvent={beginEvent} onEditEvent={beginEditEvent} onUndoEvent={() => void undoLastEvent()} onToggleClock={toggleClock} onChangePeriod={changePeriod} onFinish={() => void finishMatch()} onHome={() => setView('home')} onShare={openShareDialog} shareStatus="idle" onImportRoster={openRosterImport} onSubstitute={openSubstitution} onProAction={requestProAction} onResetPositions={resetPlayerPositions} onPlayerMove={updatePlayerPosition} onMarksChange={updateBoardMarks} />}
        {view === 'scenarios' && session && <ScenariosView ownerId={session.user.id} isPro={isPro} onToast={setToast} onProAction={requestProAction} />}
        {view === 'watch' && (watchMatch
          ? <LiveMatch match={watchMatch} readOnly onEvent={() => undefined} onEditEvent={() => undefined} onUndoEvent={() => undefined} onToggleClock={() => undefined} onChangePeriod={() => undefined} onFinish={() => undefined} onHome={leaveWatch} shareStatus={watchStatus} onShare={() => undefined} onImportRoster={() => undefined} onSubstitute={() => undefined} onProAction={() => undefined} onResetPositions={() => undefined} onPlayerMove={() => undefined} onMarksChange={() => undefined} />
          : <ShareWaiting status={watchStatus} onLeave={leaveWatch} />)}
        {view === 'summary' && match && <Summary match={match} installPrompt={installPrompt} onInstall={() => void acceptInstall()} onInstallAccepted={trackInstallAccepted} onNew={newMatch} onNextFromMatch={(target) => void createNextMatchFrom(target)} onSaveNote={(target, note) => void savePostMatchNote(target, note)} onToast={setToast} onHome={() => setView('home')} onOpen={openMatch} matches={matches} />}
        {view === 'profile' && session && <ProfilePage name={profileNameDraft} username={profileUsername} email={session.user.email ?? ''} isPro={isPro} onNameChange={setProfileNameDraft} onSave={(event) => void saveProfile(event)} onSignOut={() => void signOut()} onUpgrade={() => requestProAction('Pranchetagem Pro')} />}
      </main>

      <AppNavigation mode="floating" current={activeSection} onNavigate={navigate} isPro={isPro} />
      {eventKind && match && <EventDialog kind={eventKind} isEditing={Boolean(editingEventId)} match={match} teamId={eventTeamId} playerId={eventPlayerId} noteText={eventNoteText} outgoingId={outgoingPlayerId} incomingId={incomingPlayerId} onTeam={(id) => {
        const selected = match.teams.find((team) => team.id === id)
        setEventTeamId(id)
        setOutgoingPlayerId(selected?.players.find((player) => player.starter !== false)?.id ?? '')
        setIncomingPlayerId(selected?.players.find((player) => player.starter === false)?.id ?? '')
      }} onPlayer={setEventPlayerId} onNoteChange={setEventNoteText} onOutgoing={setOutgoingPlayerId} onIncoming={setIncomingPlayerId} onSubmit={saveEvent} onClose={() => { setEventKind(null); setEditingEventId(null); setEventNoteText('') }} />}
      {rosterImportOpen && match && <RosterImportDialog teams={match.teams} onClose={() => setRosterImportOpen(false)} onApply={applyRoster} />}
      {shareDialogOpen && <ShareDialog onClose={() => setShareDialogOpen(false)} />}
      {proDialogFeature && <UpgradeDialog feature={proDialogFeature} onClose={() => setProDialogFeature(null)} />}
      {showOnboarding && view === 'home' && <OnboardingTour onComplete={completeOnboarding} onSkip={skipOnboarding} onStartMatch={startMatchFromOnboarding} />}
      {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
    </div>
  )
}

function AppNavigation({ mode, current, onNavigate, isPro }: {
  mode: 'desktop' | 'floating'
  current: NavigationSection
  onNavigate: (section: NavigationSection) => void
  isPro: boolean
}) {
  const sections: Array<{ id: NavigationSection; label: string; icon: typeof HomeIcon; locked?: boolean }> = [
    { id: 'matches', label: 'Partidas', icon: HomeIcon },
    { id: 'board', label: 'Prancheta', icon: BarChart3 },
    { id: 'scenarios', label: 'Cenários', icon: Sparkles, locked: !isPro },
    { id: 'profile', label: 'Perfil', icon: UserRound },
  ]

  return <nav className={`app-navigation ${mode}`} data-onboarding={mode === 'desktop' ? 'nav' : undefined} aria-label="Navegação principal">
    {sections.map(({ id, label, icon: Icon, locked }) => <button
      type="button"
      key={id}
      className={`navigation-item ${current === id ? 'active' : ''} ${locked ? 'premium-item' : ''}`}
      aria-current={current === id ? 'page' : undefined}
      aria-label={locked ? `${label}, exclusivo do plano Pro` : label}
      onClick={() => onNavigate(id)}
    >
      <span className="navigation-icon"><Icon size={18} />{locked && <LockKeyhole className="navigation-lock" size={11} />}</span>
      <span className="navigation-label">{label}</span>
    </button>)}
  </nav>
}

function ProfilePage({ name, username, email, isPro, onNameChange, onSave, onSignOut, onUpgrade }: {
  name: string
  username: string
  email: string
  isPro: boolean
  onNameChange: (name: string) => void
  onSave: (event: FormEvent) => void
  onSignOut: () => void
  onUpgrade: () => void
}) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || 'P'
  const [emailToLink, setEmailToLink] = useState('')
  const [emailMessage, setEmailMessage] = useState('')
  const [emailError, setEmailError] = useState('')
  const [linkingEmail, setLinkingEmail] = useState(false)
  const normalizedEmail = email.toLowerCase()
  const hasLinkedEmail = Boolean(
    email &&
    !normalizedEmail.endsWith('@accounts.pranchetagem.invalid') &&
    !normalizedEmail.endsWith('@bootstrap.pranchetagem.invalid')
  )

  const linkEmail = async (event: FormEvent) => {
    event.preventDefault()
    setEmailMessage('')
    setEmailError('')
    if (!supabase) {
      setEmailError('O serviço de autenticação não está configurado.')
      return
    }

    setLinkingEmail(true)
    try {
      const { error } = await supabase.auth.updateUser({ email: emailToLink.trim() })
      if (error) throw error
      setEmailMessage('Enviamos um link de confirmação. Seu e-mail será associado depois que você confirmar.')
      setEmailToLink('')
    } catch (error) {
      setEmailError(error instanceof Error ? error.message : 'Não foi possível associar o e-mail. Tente novamente.')
    } finally {
      setLinkingEmail(false)
    }
  }

  return <section className="profile-view">
    <div className="profile-heading"><div><p className="eyebrow">CONTA E PREFERÊNCIAS</p><h1>Meu perfil</h1></div><span className="profile-tier"><span />{isPro ? 'Plano Pro ativo' : 'Plano gratuito'}</span></div>
    <form className="profile-card" onSubmit={onSave}>
      <div className="profile-avatar" aria-hidden="true">{initials}</div>
      <div className="profile-name-fields">
        <label className="field-label" htmlFor="profile-display-name">Nome de exibição</label>
        <input id="profile-display-name" value={name} onChange={(event) => onNameChange(event.target.value)} placeholder="Como podemos chamar você?" maxLength={40} required />
      </div>
      <button className="primary-button profile-save" type="submit">Salvar perfil</button>
    </form>
    <section className="profile-options">
      <div className="section-heading"><h2>Seu plano</h2><span>RECURSOS</span></div>
      <div className="profile-plan-card">
        <div className="plan-icon"><Sparkles size={20} /></div>
        <div><strong>{isPro ? 'Pranchetagem Pro ativo' : 'Pranchetagem Pro'}</strong><p>{isPro ? 'Seu acesso Pro está ativado.' : 'Ferramentas avançadas, importação de escalações e cenários táticos.'}</p></div>
        {!isPro && <button type="button" className="secondary-button" onClick={onUpgrade}>Ver planos</button>}
      </div>
      <div className="profile-account-card">
        <div><strong>Nome de usuário</strong><p>{username ? `@${username}` : 'Não definido'}</p></div>
        <div><strong>{hasLinkedEmail ? 'E-mail associado' : 'Sem e-mail associado'}</strong><p>{hasLinkedEmail ? email : 'Associe um e-mail para recuperar sua senha.'}</p></div>
        <button type="button" className="secondary-button" onClick={onSignOut}>Sair</button>
      </div>
      {!hasLinkedEmail && <form className="profile-email-link" onSubmit={(event) => void linkEmail(event)}>
        <label className="field-label">Associar e-mail<input type="email" value={emailToLink} onChange={(event) => setEmailToLink(event.target.value)} autoComplete="email" required /></label>
        {emailMessage && <p className="auth-message" role="status">{emailMessage}</p>}
        {emailError && <p className="auth-error" role="alert">{emailError}</p>}
        <button type="submit" className="secondary-button" disabled={linkingEmail}>{linkingEmail ? 'Enviando…' : 'Enviar confirmação'}</button>
      </form>}
    </section>
  </section>
}

function UpgradeDialog({ feature, onClose }: { feature: string; onClose: () => void }) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="upgrade-dialog" role="dialog" aria-modal="true" aria-labelledby="upgrade-dialog-title">
      <div className="upgrade-dialog-top"><span className="pro-badge"><LockKeyhole size={13} /> PRANCHETAGEM PRO</span><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={20} /></button></div>
      <p className="eyebrow">{feature.toUpperCase()} · RECURSO PRO</p>
      <h2 id="upgrade-dialog-title">Leve sua prancheta mais longe.</h2>
      <ul className="pro-benefits">
        <li><Check size={17} /><span><strong>Lousa tática avançada</strong><small>Desenhe jogadas, desfaça e refaça movimentos.</small></span></li>
        <li><Check size={17} /><span><strong>Importação de escalações</strong><small>Use texto, fotos e planilhas para montar seu elenco.</small></span></li>
        <li><Check size={17} /><span><strong>Aba Cenários (exclusiva Pro)</strong><small>Presets por modalidade, passos manuais, export PNG/carrossel e modo apresentação offline.</small></span></li>
      </ul>
      <div className="upgrade-coming-soon"><strong>Pagamento seguro pelo Asaas</strong><span>Após o pagamento, a ativação do Pro ainda precisa ser confirmada manualmente. A integração automática será configurada depois.</span></div>
      <a className="primary-button upgrade-close" href="https://www.asaas.com/000/c/u7crfwhi6worv0fy" target="_blank" rel="noopener noreferrer">Assinar plano Pro</a>
      <button type="button" className="upgrade-free-action" onClick={onClose}>Continuar no plano gratuito</button>
    </section>
  </div>
}

function Home({ matches, onNew, onOpen }: { matches: Match[]; onNew: () => void; onOpen: (match: Match) => void }) {
  return <section className="home-view">
    <div className="home-heading"><div><p className="eyebrow">PRANCHETA DE CAMPO <span>·</span> PARTIDAS</p><h1>O jogo começa<br /><em>aqui.</em></h1><p className="home-intro">Placar e eventos, mesmo sem conexão.</p></div><button className="primary-button new-match-button" data-onboarding="new-match" onClick={onNew}><Plus size={19} />Nova partida</button></div>
    <div className="home-stats"><div><span className="stat-number">{matches.length.toString().padStart(2, '0')}</span><span>partidas registradas</span></div><span className="home-rule" /><div><span className="stat-caption"><Shield size={16} /> Offline primeiro</span><span>Futebol · futsal · basquete</span></div></div>
    <section className="match-list-section"><div className="section-heading"><h2>Últimas partidas</h2><span>{matches.length}</span></div>
      {matches.length === 0 ? <div className="empty-state"><div className="empty-pitch"><span>+</span></div><p>Nenhuma partida registrada.</p><button className="text-button" onClick={onNew}>Começar uma partida <ArrowRight size={16} /></button></div> : <div className="saved-matches">{matches.slice(0, 8).map((item) => <button className="saved-match" key={item.id} onClick={() => onOpen(item)}><span className={`status-dot ${item.status}`} /><span className="saved-match-info"><strong>{item.teams[0].name} <span>×</span> {item.teams[1].name}</strong><small>{sportNames[item.sport]} · {new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(new Date(item.createdAt))}</small></span><span className="saved-score">{scoreFor(item, item.teams[0].id)}–{scoreFor(item, item.teams[1].id)}</span><span className="saved-status">{item.status === 'live' ? 'Ao vivo' : 'Encerrada'}</span><ArrowRight size={17} /></button>)}</div>}
    </section><footer className="page-footer"><span>PRANCHETAGEM</span><span>REGISTRO DE JOGO · OFFLINE PRIMEIRO</span></footer>
  </section>
}

function CreateMatch({ sport, home, away, hasPrevious, onCopyLast, onSport, onChange, onLogo, onSubmit, onCancel }: {
  sport: Sport; home: Draft; away: Draft; hasPrevious: boolean; onCopyLast: () => void; onSport: (sport: Sport) => void
  onChange: (side: DraftSide, field: keyof Draft, value: string) => void
  onLogo: (side: DraftSide, event: ChangeEvent<HTMLInputElement>) => void
  onSubmit: (event: FormEvent) => void; onCancel: () => void
}) {
  return <section className="create-view"><button className="back-button" onClick={onCancel}><ArrowLeft size={17} />Partidas</button><div className="create-title"><p className="eyebrow">CONFIGURAÇÃO RÁPIDA</p><h1>Nova partida</h1>{hasPrevious && <button type="button" className="secondary-button copy-last-button" onClick={onCopyLast}><Copy size={15} /> Copiar escalação da última partida</button>}</div>
    <form onSubmit={onSubmit}><fieldset className="sport-picker"><legend>Modalidade</legend><div className="sport-options">{(['football', 'futsal', 'basketball'] as Sport[]).map((item) => <button type="button" className={`sport-option ${sport === item ? 'selected' : ''}`} key={item} onClick={() => onSport(item)}><span className="sport-symbol">{sportIcon(item)}</span><span>{sportNames[item]}</span>{sport === item && <Check size={15} />}</button>)}</div></fieldset>
      <div className="team-setup-grid"><TeamFields side="home" label="Time da casa" draft={home} sport={sport} onChange={onChange} onLogo={onLogo} /><div className="versus-mark">VS</div><TeamFields side="away" label="Time visitante" draft={away} sport={sport} onChange={onChange} onLogo={onLogo} /></div>
      <div className="create-note"><Shield size={17} /><span>Você pode começar sem criar uma conta.</span></div><div className="create-actions"><button className="primary-button" type="submit"><Flag size={17} />Começar partida</button></div>
    </form>
  </section>
}

function TeamFields({ side, label, draft, sport, onChange, onLogo }: {
  side: DraftSide; label: string; draft: Draft; sport: Sport
  onChange: (side: DraftSide, field: keyof Draft, value: string) => void
  onLogo: (side: DraftSide, event: ChangeEvent<HTMLInputElement>) => void
}) {
  return <fieldset className="team-fields" style={{ '--team-color': draft.color } as CSSProperties}><legend>{label}</legend>
    <label className="field-label">Nome do time<input value={draft.name} onChange={(event) => onChange(side, 'name', event.target.value)} maxLength={28} required /></label>
    <div className="team-field-row"><div className="crest-upload"><input type="file" accept="image/*" aria-label={`Escolher escudo para ${label}`} onChange={(event) => onLogo(side, event)} />{draft.logo ? <img src={draft.logo} alt="Escudo selecionado" /> : <span className="crest-placeholder">+</span>}<small>Escudo</small></div><div className="color-field"><span className="field-label">Cor</span><div className="color-swatches">{teamColors.map((color) => <button type="button" key={color} aria-label={`Cor ${color}`} aria-pressed={draft.color === color} className={`color-swatch ${draft.color === color ? 'chosen' : ''}`} style={{ backgroundColor: color }} onClick={() => onChange(side, 'color', color)} />)}</div></div></div>
    <label className="field-label formation-label">Formação<select value={draft.formation} onChange={(event) => onChange(side, 'formation', event.target.value)}>{formationOptions[sport].map((formation) => <option key={formation}>{formation}</option>)}</select><ChevronDown className="select-chevron" size={15} /></label>
  </fieldset>
}

function LiveMatch({ match, isPro = false, onEvent, onEditEvent, onUndoEvent, onToggleClock, onChangePeriod, onFinish, onHome, readOnly = false, onShare, shareStatus, onImportRoster, onSubstitute, onProAction, onResetPositions, onPlayerMove, onMarksChange }: {
  match: Match
  isPro?: boolean
  onEvent: (kind: EventKind) => void
  onEditEvent: (event: MatchEvent) => void
  onUndoEvent: () => void
  onToggleClock: () => void
  onChangePeriod: (period: number) => void
  onFinish: () => void
  onHome: () => void
  readOnly?: boolean
  onShare: () => void
  shareStatus: ShareStatus | 'idle'
  onImportRoster: () => void
  onSubstitute: () => void
  onProAction: (feature: string) => void
  onResetPositions: () => void
  onPlayerMove: (teamId: string, playerId: string, x: number, y: number) => void
  onMarksChange: (marks: BoardMark[]) => void
}) {
  const [nowTick, setNowTick] = useState(Date.now())
  const isRunning = Boolean(match.clock?.runningSince)
  useEffect(() => {
    if (!isRunning) return
    const timer = window.setInterval(() => setNowTick(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [isRunning])

  const [homeTeam, awayTeam] = match.teams
  const actions: Record<EventKind, typeof Goal> = { goal: Goal, yellow: Shield, red: Shield, foul: CircleHelp, penalty: Goal, substitution: RotateCcw, note: Pencil }
  const currentPeriod = match.clock?.period ?? 1
  const totalPeriods = periodsForSport(match.sport)
  const board: BoardState = { id: match.id, sport: match.sport, teams: match.teams, marks: match.boardMarks ?? [] }

  return <section className="live-view"><div className="live-topline"><button className="back-button" onClick={onHome}><ArrowLeft size={17} />Partidas</button><span className="live-pill"><span />{readOnly ? 'ACOMPANHANDO AO VIVO' : 'PARTIDA AO VIVO'}</span><span className="sport-tag">{sportNames[match.sport]}</span>{!readOnly && <button className="share-button" onClick={onShare}><Share2 size={17} /><span>{shareStatus === 'connected' ? 'Link ativo' : 'Compartilhar'}</span></button>}</div>
    <div className="scoreboard"><TeamScore team={homeTeam} score={scoreFor(match, homeTeam.id)} /><div className="score-center"><span className="score-value">{scoreFor(match, homeTeam.id)}<i>:</i>{scoreFor(match, awayTeam.id)}</span><span className="score-clock"><Clock3 size={14} />{formatClock(clockElapsedMs(match, nowTick))} · {periodLabel(match.sport, currentPeriod)}</span></div><TeamScore team={awayTeam} score={scoreFor(match, awayTeam.id)} away /></div>
    {!readOnly && (
      <div className="clock-controls">
        <button type="button" className="secondary-button" onClick={onToggleClock}>{isRunning ? <><Pause size={15} /> Pausar</> : <><Play size={15} /> Iniciar</>}</button>
        <div className="period-pills" role="group" aria-label="Período">{Array.from({ length: totalPeriods }, (_, idx) => idx + 1).map((period) => (
          <button type="button" key={period} className={`period-pill ${currentPeriod === period ? 'active' : ''}`} onClick={() => onChangePeriod(period)}>{periodLabel(match.sport, period)}</button>
        ))}</div>
      </div>
    )}
    <div className="pitch-heading"><h2>Campo tático</h2><span>{readOnly ? 'VISUALIZAÇÃO AO VIVO' : 'ARRASTE PEÇAS · DESENHE JOGADAS'}</span></div><TacticalBoard board={board} isPro={isPro} readOnly={readOnly} onPlayerMove={onPlayerMove} onMarksChange={onMarksChange} onImportRoster={onImportRoster} onSubstitute={onSubstitute} onResetPositions={onResetPositions} onProAction={onProAction} />
    {!readOnly && <section className="event-controls"><div className="section-heading"><h2>Registrar evento</h2><span>{match.events.length} registrados</span>{match.events.length > 0 && <button type="button" className="undo-event-button" onClick={onUndoEvent}><Undo2 size={14} /> Desfazer último</button>}</div><div className="event-buttons">{eventKinds.map((kind) => { const Icon = actions[kind]; return <button className={`event-action ${kind}`} onClick={() => onEvent(kind)} key={kind}><span className="event-icon"><Icon size={18} /></span><span>{eventLabels[kind]}</span></button> })}</div></section>}
    <Timeline events={match.events} compact onEdit={readOnly ? undefined : onEditEvent} />{!readOnly && <div className="finish-bar"><span>{match.events.length < 3 ? `${3 - match.events.length} eventos até o resumo` : 'Seu resumo está pronto'}</span><button className="finish-button" onClick={onFinish}><Flag size={16} />Encerrar jogo</button></div>}
  </section>
}

function TeamScore({ team, score, away = false }: { team: Match['teams'][number]; score: number; away?: boolean }) {
  return <div className={`score-team ${away ? 'away-team' : ''}`}><span className="team-emblem" style={{ backgroundColor: team.color }}>{team.logo ? <img src={team.logo} alt="" /> : team.name.slice(0, 1).toUpperCase()}</span><strong>{team.name}</strong><small>{team.formation}</small><span className="sr-only">Placar {score}</span></div>
}

function Timeline({ events, compact = false, onEdit }: { events: MatchEvent[]; compact?: boolean; onEdit?: (event: MatchEvent) => void }) {
  const ordered = [...events].reverse()
  return <section className={`timeline ${compact ? 'compact' : ''}`}><div className="section-heading"><h2>Linha do tempo</h2><span>{events.length} eventos</span></div>{ordered.length === 0 ? <p className="timeline-empty">Os eventos da partida aparecem aqui, em ordem.</p> : <ol>{ordered.map((item) => <li key={item.id} className={`timeline-event ${item.kind}`}><span className="timeline-symbol">{eventSymbols[item.kind]}</span><div className="timeline-description"><strong>{eventLabels[item.kind]} <i>·</i> {item.teamName}</strong><small>{item.playerName || 'Jogador não informado'}{item.detail ? ` ${item.detail}` : ''}</small></div><div className="timeline-time"><strong>{item.minute}'</strong><small>{formatTime(item.createdAt)}</small></div>{onEdit && <button type="button" className="icon-button" aria-label={`Editar ${eventLabels[item.kind]}`} title="Editar evento" onClick={() => onEdit(item)}><Pencil size={15} /></button>}</li>)}</ol>}</section>
}

function EventDialog({ kind, isEditing = false, match, teamId, playerId, noteText, outgoingId, incomingId, onTeam, onPlayer, onNoteChange, onOutgoing, onIncoming, onSubmit, onClose }: {
  kind: EventKind; isEditing?: boolean; match: Match; teamId: string; playerId: string; noteText: string; outgoingId: string; incomingId: string
  onTeam: (id: string) => void; onPlayer: (id: string) => void; onNoteChange: (text: string) => void; onOutgoing: (id: string) => void; onIncoming: (id: string) => void
  onSubmit: (event: FormEvent) => void; onClose: () => void
}) {
  const selectedTeam = match.teams.find((team) => team.id === teamId) ?? match.teams[0]
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="event-dialog" role="dialog" aria-modal="true" aria-labelledby="event-dialog-title"><div className="dialog-top"><span className={`dialog-symbol ${kind}`}>{eventSymbols[kind]}</span><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={20} /></button></div>
    <p className="eyebrow">{isEditing ? 'EDITAR REGISTRO' : 'NOVO REGISTRO'}</p><h2 id="event-dialog-title">{eventLabels[kind]}</h2><form onSubmit={onSubmit}><label className="field-label">Time<select value={teamId} onChange={(event) => { onTeam(event.target.value); onPlayer('') }}>{match.teams.map((team) => <option value={team.id} key={team.id}>{team.name}</option>)}</select></label>
      {kind === 'note' ? <label className="field-label">Nota tática<input value={noteText} onChange={(event) => onNoteChange(event.target.value)} placeholder="Ex.: Pressão alta, erro na saída..." maxLength={80} required /></label> : kind === 'substitution' && !isEditing ? <div className="substitution-fields"><label className="field-label">Sai<select value={outgoingId} onChange={(event) => onOutgoing(event.target.value)}>{selectedTeam.players.filter((player) => player.starter !== false).map((player) => <option value={player.id} key={player.id}>{player.number} · {player.name}</option>)}</select></label><label className="field-label">Entra<select value={incomingId} onChange={(event) => onIncoming(event.target.value)}><option value="">{selectedTeam.players.some((player) => player.starter === false) ? 'Selecione' : 'Importe reservas primeiro'}</option>{selectedTeam.players.filter((player) => player.starter === false).map((player) => <option value={player.id} key={player.id}>{player.number} · {player.name}</option>)}</select></label></div> : <label className="field-label">Jogador <span className="optional-label">opcional</span><select value={playerId} onChange={(event) => onPlayer(event.target.value)}><option value="">Sem jogador</option>{selectedTeam.players.map((player) => <option value={player.id} key={player.id}>{player.number} · {player.name}</option>)}</select></label>}
      <div className="dialog-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" className="primary-button" disabled={!isEditing && kind === 'substitution' && (!outgoingId || !incomingId || outgoingId === incomingId)}><Check size={17} />{isEditing ? 'Salvar alteração' : 'Salvar evento'}</button></div></form>
  </section></div>
}

function ShareWaiting({ status, onLeave }: { status: ShareStatus | 'idle'; onLeave: () => void }) {
  const failed = status === 'error'
  return <section className="share-waiting"><span className="share-waiting-icon"><Share2 size={21} /></span><p className="eyebrow">PRANCHETAGEM · ACOMPANHAMENTO</p><h1>{failed ? 'Sessão indisponível.' : 'Conectando à partida.'}</h1><p>{failed ? 'Confira o link e a conexão. O organizador precisa manter a partida aberta.' : 'Aguardando o organizador compartilhar o estado atual.'}</p><button className="secondary-button" onClick={onLeave}><ArrowLeft size={17} />Voltar</button></section>
}

function ShareDialog({ onClose }: { onClose: () => void }) {
  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="share-dialog" role="dialog" aria-modal="true" aria-labelledby="share-dialog-title"><div className="dialog-top"><span className="dialog-symbol"><Share2 size={20} /></span><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={20} /></button></div><p className="eyebrow">RECURSO EM DESENVOLVIMENTO</p><h2 id="share-dialog-title">Compartilhamento em breve.</h2><p className="share-explanation">Estamos preparando o link para acompanhar a partida ao vivo.</p><div className="dialog-actions"><button className="secondary-button" onClick={onClose}>Fechar</button></div></section></div>
}

function Summary({ match, installPrompt, onInstall, onInstallAccepted, onNew, onNextFromMatch, onSaveNote, onToast, onHome, onOpen, matches }: {
  match: Match; installPrompt: InstallPrompt | null; onInstall: () => void; onInstallAccepted: () => void; onNew: () => void; onNextFromMatch: (match: Match) => void; onSaveNote: (match: Match, note: string) => void; onToast: (msg: string) => void; onHome: () => void; onOpen: (match: Match) => void; matches: Match[]
}) {
  const reachedValue = match.events.length >= 3
  const [showIosHelp, setShowIosHelp] = useState(false)
  const [noteDraft, setNoteDraft] = useState(match.postMatchNote ?? '')
  const [exporting, setExporting] = useState(false)
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent)

  useEffect(() => {
    setNoteDraft(match.postMatchNote ?? '')
  }, [match.id, match.postMatchNote])

  const goals = match.events.filter((e) => e.kind === 'goal').length
  const cards = match.events.filter((e) => e.kind === 'yellow' || e.kind === 'red').length
  const subs = match.events.filter((e) => e.kind === 'substitution').length
  const notes = match.events.filter((e) => e.kind === 'note').length

  const handleExportSummary = async () => {
    setExporting(true)
    try {
      await exportMatchSummaryImage(match)
      track('match_summary_exported', { matchId: match.clientId })
      onToast('Resumo pronto para compartilhar.')
    } catch {
      onToast('Não foi possível gerar a imagem do resumo.')
    } finally {
      setExporting(false)
    }
  }

  return <section className="summary-view"><div className="summary-header"><button className="back-button" onClick={onHome}><ArrowLeft size={17} />Partidas</button><span className="finished-label"><Check size={15} />ENCERRADA · {formatTime(match.finishedAt ?? match.updatedAt)}</span></div>
    <p className="eyebrow">APITO FINAL <span>·</span> {sportNames[match.sport].toUpperCase()}</p><h1>Resumo<br /><em>da partida.</em></h1>
    <div className="final-score"><div><span className="summary-emblem" style={{ backgroundColor: match.teams[0].color }}>{match.teams[0].logo ? <img src={match.teams[0].logo} alt="" /> : match.teams[0].name.slice(0, 1)}</span><strong>{match.teams[0].name}</strong></div><b>{scoreFor(match, match.teams[0].id)}<i>–</i>{scoreFor(match, match.teams[1].id)}</b><div><span className="summary-emblem" style={{ backgroundColor: match.teams[1].color }}>{match.teams[1].logo ? <img src={match.teams[1].logo} alt="" /> : match.teams[1].name.slice(0, 1)}</span><strong>{match.teams[1].name}</strong></div></div>
    <div className="summary-stats-grid">
      <div><strong>{goals}</strong><span>Gols</span></div>
      <div><strong>{cards}</strong><span>Cartões</span></div>
      <div><strong>{subs}</strong><span>Subs</span></div>
      <div><strong>{notes}</strong><span>Notas</span></div>
    </div>
    <div className="summary-post-note">
      <label className="field-label">Nota pós-jogo (ajustar no próximo)<textarea value={noteDraft} onChange={(e) => setNoteDraft(e.target.value)} placeholder="O que ajustar para a próxima partida?" rows={2} maxLength={240} /></label>
      <button type="button" className="secondary-button" onClick={() => { onSaveNote(match, noteDraft); onToast('Nota salva.') }}>Salvar nota</button>
    </div>
    <div className="summary-count"><span>{match.events.length.toString().padStart(2, '0')}</span><span>eventos registrados</span><span className="summary-date">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium' }).format(new Date(match.startedAt))}</span></div><Timeline events={match.events} />
    {reachedValue && <section className="install-invite"><div className="install-badge"><Plus size={20} /></div><div><strong>Leve a prancheta com você.</strong><p>Pronto. Salve o Pranchetagem na tela inicial e abra em 1 toque no próximo jogo.</p>{ios && <button className="ios-help-button" onClick={() => setShowIosHelp(!showIosHelp)}>{showIosHelp ? 'Ocultar instrução' : 'Como adicionar no iPhone'} <ChevronDown size={14} /></button>}{showIosHelp && <><p className="ios-instructions">No Safari, toque em Compartilhar e escolha Adicionar à Tela de Início.</p><button className="ios-help-button" onClick={onInstallAccepted}>Já adicionei</button></>}</div>{installPrompt && <button className="install-action" onClick={onInstall} aria-label="Instalar Pranchetagem"><ArrowRight size={19} /></button>}</section>}
    <div className="summary-actions">
      <button className="primary-button" disabled={exporting} onClick={() => void handleExportSummary()}><Download size={17} />{exporting ? 'Gerando…' : 'Compartilhar resumo'}</button>
      <button className="secondary-button" onClick={() => onNextFromMatch(match)}><Copy size={16} />Próxima partida desta</button>
      <button className="secondary-button" onClick={onNew}><Plus size={17} />Nova partida</button>
    </div>
    {matches.length > 1 && <div className="summary-other-matches"><span>OUTRAS PARTIDAS</span>{matches.filter((item) => item.id !== match.id).slice(0, 3).map((item) => <button key={item.id} onClick={() => onOpen(item)}>{item.teams[0].name} × {item.teams[1].name}<ArrowRight size={15} /></button>)}</div>}
  </section>
}

export default App