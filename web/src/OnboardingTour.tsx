import { useCallback, useEffect, useLayoutEffect, useState, type CSSProperties } from 'react'
import { ArrowLeft, ArrowRight, Check, Flag, X } from 'lucide-react'
import { BrandMark } from './BrandMark'

type TourStep = {
  id: string
  selector?: string
  eyebrow: string
  title: string
  body: string
  tip?: string
}

type Rect = {
  top: number
  left: number
  width: number
  height: number
}

const ONBOARDING_STORAGE_PREFIX = 'pranchetagem-onboarding-completed:'

export function getOnboardingStorageKey(userId: string): string {
  return `${ONBOARDING_STORAGE_PREFIX}${userId}`
}

export function hasCompletedOnboarding(userId: string): boolean {
  try {
    return localStorage.getItem(getOnboardingStorageKey(userId)) === 'true'
  } catch {
    return true
  }
}

export function markOnboardingCompleted(userId: string): void {
  try {
    localStorage.setItem(getOnboardingStorageKey(userId), 'true')
  } catch {
    return
  }
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'welcome',
    eyebrow: 'BEM-VINDO AO PRANCHETAGEM',
    title: 'Sua prancheta pronta pro jogo.',
    body: 'Em menos de 30 segundos, vamos mostrar onde ficam os principais recursos para organizar seu time e registrar partidas em campo.',
    tip: 'Você verá este guia apenas neste primeiro acesso.',
  },
  {
    id: 'navigation',
    selector: '[data-onboarding="nav"]',
    eyebrow: 'NAVEGAÇÃO',
    title: 'Tudo em um só lugar.',
    body: 'Alterne rapidamente entre suas Partidas, a Prancheta tática ao vivo, os Cenários (em breve) e o seu Perfil.',
  },
  {
    id: 'connection',
    selector: '[data-onboarding="connection"]',
    eyebrow: 'OFFLINE PRIMEIRO',
    title: 'Funciona mesmo sem sinal.',
    body: 'Aqui você vê o status da conexão. Mesmo offline no vestiário ou na quadra, seus registros e posições ficam salvos neste aparelho.',
  },
  {
    id: 'new-match',
    selector: '[data-onboarding="new-match"]',
    eyebrow: 'COMEÇAR PARTIDA',
    title: 'Crie sua primeira partida.',
    body: 'Toque aqui para escolher a modalidade (futebol, futsal ou basquete), cores, escudo e formação dos times antes do apito inicial.',
  },
  {
    id: 'ready',
    eyebrow: 'TUDO PRONTO',
    title: 'Hora de entrar em campo.',
    body: 'Dentro da partida, arraste os jogadores na prancheta, registre gols, cartões e substituições na hora e gere o resumo final ao encerrar.',
    tip: 'Bom jogo!',
  },
]

const SPOTLIGHT_PADDING = 8

function computeTargetRect(selector?: string): Rect | null {
  if (!selector) return null
  const element = document.querySelector(selector)
  if (!(element instanceof HTMLElement)) return null
  const bounds = element.getBoundingClientRect()
  if (bounds.width === 0 || bounds.height === 0) return null
  return {
    top: bounds.top,
    left: bounds.left,
    width: bounds.width,
    height: bounds.height,
  }
}

export function OnboardingTour({
  onComplete,
  onSkip,
  onStartMatch,
}: {
  onComplete: () => void
  onSkip: () => void
  onStartMatch: () => void
}) {
  const [stepIndex, setStepIndex] = useState(0)
  const [targetRect, setTargetRect] = useState<Rect | null>(null)
  const [viewport, setViewport] = useState(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }))

  const step = TOUR_STEPS[stepIndex]
  const isFirst = stepIndex === 0
  const isLast = stepIndex === TOUR_STEPS.length - 1
  const progress = ((stepIndex + 1) / TOUR_STEPS.length) * 100

  const measure = useCallback(() => {
    setViewport({ width: window.innerWidth, height: window.innerHeight })
    setTargetRect(computeTargetRect(step.selector))
  }, [step.selector])

  useLayoutEffect(() => {
    if (!step.selector) {
      setTargetRect(null)
      return
    }
    const element = document.querySelector(step.selector)
    if (element instanceof HTMLElement) {
      const rect = element.getBoundingClientRect()
      const outOfView = rect.top < 0 || rect.bottom > window.innerHeight
      if (outOfView) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
    measure()
    const timer = window.setTimeout(measure, 180)
    return () => window.clearTimeout(timer)
  }, [step.selector, measure])

  useEffect(() => {
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [measure])

  const goNext = useCallback(() => {
    if (isLast) {
      onComplete()
      return
    }
    setStepIndex((current) => Math.min(TOUR_STEPS.length - 1, current + 1))
  }, [isLast, onComplete])

  const goBack = useCallback(() => {
    setStepIndex((current) => Math.max(0, current - 1))
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onSkip()
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        goNext()
      } else if (event.key === 'ArrowLeft' && !isFirst) {
        event.preventDefault()
        goBack()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [goBack, goNext, isFirst, onSkip])

  const isMobile = viewport.width <= 620
  const spotlightStyle: CSSProperties | undefined = targetRect
    ? {
        top: Math.max(4, targetRect.top - SPOTLIGHT_PADDING),
        left: Math.max(4, targetRect.left - SPOTLIGHT_PADDING),
        width: Math.min(viewport.width - 8, targetRect.width + SPOTLIGHT_PADDING * 2),
        height: Math.min(viewport.height - 8, targetRect.height + SPOTLIGHT_PADDING * 2),
      }
    : undefined

  let cardStyle: CSSProperties | undefined
  let placementClass = 'is-centered'
  if (targetRect && !isMobile) {
    const cardWidth = Math.min(390, viewport.width - 32)
    const spaceBelow = viewport.height - (targetRect.top + targetRect.height + SPOTLIGHT_PADDING)
    const spaceAbove = targetRect.top - SPOTLIGHT_PADDING
    const preferredLeft = targetRect.left + targetRect.width / 2 - cardWidth / 2
    const left = Math.max(16, Math.min(viewport.width - cardWidth - 16, preferredLeft))
    if (spaceBelow >= 260 || spaceBelow >= spaceAbove) {
      placementClass = 'is-below'
      cardStyle = {
        width: cardWidth,
        left,
        top: Math.min(viewport.height - 240, targetRect.top + targetRect.height + SPOTLIGHT_PADDING + 14),
      }
    } else {
      placementClass = 'is-above'
      cardStyle = {
        width: cardWidth,
        left,
        bottom: viewport.height - targetRect.top + SPOTLIGHT_PADDING + 14,
      }
    }
  } else if (targetRect && isMobile) {
    placementClass = 'is-bottom-sheet'
  }

  return (
    <div className="onboarding-layer" role="dialog" aria-modal="true" aria-labelledby="onboarding-title" aria-describedby="onboarding-body">
      <div
        className={`onboarding-backdrop ${targetRect ? 'has-spotlight' : ''}`}
        onClick={onSkip}
        aria-hidden="true"
      />
      {targetRect && <div className="onboarding-spotlight" style={spotlightStyle} aria-hidden="true" />}

      <section className={`onboarding-card ${placementClass}`} style={cardStyle}>
        <div className="onboarding-progress" aria-hidden="true">
          <span style={{ width: `${progress}%` }} />
        </div>

        <div className="onboarding-header">
          <span className="onboarding-eyebrow">
            {isFirst && <BrandMark />}
            <span>{step.eyebrow}</span>
          </span>
          <button
            type="button"
            className="onboarding-close"
            onClick={onSkip}
            aria-label="Pular guia"
            title="Pular guia"
          >
            <X size={18} />
          </button>
        </div>

        <h2 id="onboarding-title">{step.title}</h2>
        <p id="onboarding-body" className="onboarding-body">{step.body}</p>
        {step.tip && <p className="onboarding-tip"><Check size={14} />{step.tip}</p>}

        <div className="onboarding-footer">
          <span className="onboarding-counter" aria-live="polite">
            {stepIndex + 1} / {TOUR_STEPS.length}
          </span>

          <div className="onboarding-actions">
            {!isFirst && (
              <button type="button" className="secondary-button onboarding-btn" onClick={goBack}>
                <ArrowLeft size={16} />
                Voltar
              </button>
            )}
            {isFirst && (
              <button type="button" className="onboarding-skip-link" onClick={onSkip}>
                Pular
              </button>
            )}
            {isLast ? (
              <>
                <button type="button" className="secondary-button onboarding-btn" onClick={onComplete}>
                  Ir para partidas
                </button>
                <button type="button" className="primary-button onboarding-btn" onClick={onStartMatch}>
                  <Flag size={16} />
                  Criar partida
                </button>
              </>
            ) : (
              <button type="button" className="primary-button onboarding-btn" onClick={goNext}>
                {isFirst ? 'Começar guia' : 'Próximo'}
                <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  )
}
