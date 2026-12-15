import { useEffect, useRef, useState } from 'react'
import Clarity from '@microsoft/clarity'
import {
  ArrowDown, ArrowRight, ArrowUpRight, Check, Clock3, Goal, Instagram, ListChecks,
  ShieldCheck, Volleyball, WifiOff,
} from 'lucide-react'
import { BrandMark } from './BrandMark'

type LandingPageProps = {
  onSignIn: () => void
  onSignUp: () => void
}

const problems = [
  {
    title: 'O jogo não espera.',
    description: 'Entre um lance e outro, fica difícil registrar quem fez o quê e em que momento.',
  },
  {
    title: 'A informação se espalha.',
    description: 'Placar de um lado, escalação de outro e anotações que nem sempre chegam ao fim do jogo.',
  },
  {
    title: 'A memória não guarda tudo.',
    description: 'Sem um registro claro, rever decisões e reconhecer padrões fica mais difícil.',
  },
]

const benefits = [
  {
    icon: ListChecks,
    title: 'Registre o que acontece',
    description: 'Placar, gols, cartões, faltas e substituições organizados na linha do tempo.',
  },
  {
    icon: Goal,
    title: 'Leia o jogo na prancheta',
    description: 'Organize as posições e desenhe movimentações direto no campo tático.',
  },
  {
    icon: WifiOff,
    title: 'Continue sem sinal',
    description: 'Os dados da partida ficam salvos no dispositivo para acompanhar o jogo mesmo offline.',
  },
]

const proofPoints = [
  'Futebol, futsal e basquete',
  'Partidas com placar e linha do tempo',
  'Prancheta tática interativa',
  'Aplicativo web instalável no celular',
]

type DrillMode = 'build' | 'press'
type DrillPlayer = { number: number; x: number; y: number }
type DrillStep = {
  label: string
  ball: { x: number; y: number }
  home: DrillPlayer[]
  away: DrillPlayer[]
  pass?: string
}

const drills: Record<DrillMode, DrillStep[]> = {
  build: [
    {
      label: 'Saída de bola',
      ball: { x: 18, y: 70 },
      home: [{ number: 4, x: 18, y: 70 }, { number: 8, x: 36, y: 61 }, { number: 10, x: 47, y: 39 }, { number: 7, x: 65, y: 60 }, { number: 9, x: 81, y: 34 }],
      away: [{ number: 2, x: 34, y: 32 }, { number: 5, x: 57, y: 24 }, { number: 9, x: 75, y: 48 }],
    },
    {
      label: 'Troca de passes',
      ball: { x: 47, y: 39 },
      home: [{ number: 4, x: 20, y: 67 }, { number: 8, x: 33, y: 53 }, { number: 10, x: 47, y: 39 }, { number: 7, x: 68, y: 52 }, { number: 9, x: 80, y: 30 }],
      away: [{ number: 2, x: 38, y: 35 }, { number: 5, x: 56, y: 28 }, { number: 9, x: 72, y: 47 }],
      pass: 'M 18 70 Q 31 51 47 39',
    },
    {
      label: 'Invasão de espaço',
      ball: { x: 78, y: 30 },
      home: [{ number: 4, x: 23, y: 72 }, { number: 8, x: 44, y: 54 }, { number: 10, x: 60, y: 39 }, { number: 7, x: 74, y: 48 }, { number: 9, x: 78, y: 30 }],
      away: [{ number: 2, x: 48, y: 36 }, { number: 5, x: 65, y: 31 }, { number: 9, x: 83, y: 44 }],
      pass: 'M 47 39 C 58 23 68 28 78 30',
    },
  ],
  press: [
    {
      label: 'Pressão alta',
      ball: { x: 82, y: 47 },
      home: [{ number: 4, x: 38, y: 70 }, { number: 8, x: 62, y: 58 }, { number: 10, x: 75, y: 38 }, { number: 7, x: 83, y: 50 }, { number: 9, x: 72, y: 26 }],
      away: [{ number: 2, x: 82, y: 47 }, { number: 5, x: 69, y: 35 }, { number: 9, x: 91, y: 68 }],
    },
    {
      label: 'Fecha a linha',
      ball: { x: 66, y: 54 },
      home: [{ number: 4, x: 36, y: 70 }, { number: 8, x: 55, y: 56 }, { number: 10, x: 67, y: 42 }, { number: 7, x: 72, y: 57 }, { number: 9, x: 77, y: 32 }],
      away: [{ number: 2, x: 66, y: 54 }, { number: 5, x: 74, y: 37 }, { number: 9, x: 90, y: 67 }],
      pass: 'M 82 47 Q 72 43 66 54',
    },
    {
      label: 'Recupera a bola',
      ball: { x: 56, y: 43 },
      home: [{ number: 4, x: 36, y: 70 }, { number: 8, x: 53, y: 48 }, { number: 10, x: 65, y: 39 }, { number: 7, x: 70, y: 55 }, { number: 9, x: 78, y: 31 }],
      away: [{ number: 2, x: 66, y: 54 }, { number: 5, x: 77, y: 37 }, { number: 9, x: 90, y: 67 }],
      pass: 'M 66 54 C 61 47 60 44 56 43',
    },
  ],
}

function TacticalPlayDemo() {
  const [mode, setMode] = useState<DrillMode>('build')
  const [step, setStep] = useState(0)
  const sequence = drills[mode]
  const current = sequence[step]
  const nextStep = () => setStep((currentStep) => (currentStep + 1) % sequence.length)

  return (
    <div className="tactical-demo" data-reveal role="group" aria-label="Demonstração interativa de jogadas">
      <div className="tactical-demo-heading" aria-live="polite">
        <div><span>PRANCHETA TÁTICA</span><strong>{current.label}</strong></div>
        <span className="tactical-demo-count">0{step + 1}<i>/</i>0{sequence.length}</span>
      </div>
      <div className="tactical-demo-pitch">
        <div className="tactical-demo-lines"><span /><i /><b /></div>
        <svg className="tactical-demo-route" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {current.pass && <path key={`${mode}-${step}`} d={current.pass} />}
        </svg>
        {current.away.map((player) => <span className="tactical-demo-player away" key={`away-${player.number}`} style={{ left: `${player.x}%`, top: `${player.y}%` }}>{player.number}</span>)}
        {current.home.map((player) => <span className="tactical-demo-player home" key={`home-${player.number}`} style={{ left: `${player.x}%`, top: `${player.y}%` }}>{player.number}</span>)}
        <span className="tactical-demo-ball" style={{ left: `${current.ball.x}%`, top: `${current.ball.y}%` }} aria-label="Bola" />
      </div>
      <div className="tactical-demo-controls">
        <div className="tactical-demo-modes" role="group" aria-label="Escolha uma jogada">
          <button type="button" aria-pressed={mode === 'build'} onClick={() => { setMode('build'); setStep(0) }}>Construção</button>
          <button type="button" aria-pressed={mode === 'press'} onClick={() => { setMode('press'); setStep(0) }}>Pressão</button>
        </div>
        <button className="tactical-demo-next" type="button" onClick={nextStep}>
          {step === sequence.length - 1 ? 'Recomeçar jogada' : 'Avançar lance'}
          <ArrowRight size={16} />
        </button>
      </div>
      <p className="tactical-demo-hint">Escolha um cenário e avance para ver a movimentação.</p>
    </div>
  )
}

function MatchMomentsDemo() {
  const [organized, setOrganized] = useState(false)
  const moments = [
    { minute: "12'", label: 'FALTA', detail: 'Lado esquerdo', symbol: '!' },
    { minute: "34'", label: 'CARTÃO', detail: 'Disputa no meio', symbol: '▰' },
    { minute: "52'", label: 'GOL', detail: 'Contra-ataque', symbol: '●' },
  ]

  return (
    <div className={`moments-demo ${organized ? 'is-organized' : ''}`} data-reveal>
      <div className="moments-demo-heading">
        <div><span>JOGO EM ANDAMENTO</span><strong>Os detalhes passam rápido.</strong></div>
        <span className="moments-demo-clock"><Clock3 size={15} />52:18</span>
      </div>
      <div className="moments-demo-board" aria-label="Anotações ilustrativas de uma partida">
        <span className="moments-demo-rail" aria-hidden="true"><i /><i /><i /></span>
        {moments.map((moment, index) => <article className={`moment-note moment-note-${index + 1}`} key={moment.label}>
          <span className="moment-note-symbol">{moment.symbol}</span>
          <span className="moment-note-copy"><strong>{moment.label}</strong><small>{moment.detail}</small></span>
          <span className="moment-note-minute">{moment.minute}</span>
        </article>)}
      </div>
      <div className="moments-demo-footer">
        <p aria-live="polite">{organized ? 'Cada lance no seu momento.' : 'Consegue recuperar todos esses lances?'}</p>
        <button type="button" aria-pressed={organized} onClick={() => setOrganized((value) => !value)}>
          {organized ? 'Espalhar anotações' : 'Organizar os lances'} <ArrowRight size={15} />
        </button>
      </div>
    </div>
  )
}

export function LandingPage({ onSignIn, onSignUp }: LandingPageProps) {
  const pageRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const projectId = import.meta.env.VITE_CLARITY_PROJECT_ID?.trim()
    if (projectId) Clarity.init(projectId)
  }, [])

  useEffect(() => {
    const page = pageRef.current
    if (!page || window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return

    const revealItems = page.querySelectorAll<HTMLElement>('[data-reveal]')
    if (!revealItems.length) return

    page.classList.add('has-reveal-motion')
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.remove('will-reveal')
        entry.target.classList.add('is-visible')
        currentObserver.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -48px 0px', threshold: 0.12 })

    revealItems.forEach((item) => {
      const bounds = item.getBoundingClientRect()
      if (bounds.top < window.innerHeight && bounds.bottom > 0) {
        item.classList.add('is-visible')
        return
      }
      item.classList.add('will-reveal')
      observer.observe(item)
    })
    return () => observer.disconnect()
  }, [])

  return (
    <main className="landing-page" ref={pageRef}>
      <header className="landing-header">
        <a className="landing-brand" href="#inicio" aria-label="Pranchetagem, início">
          <BrandMark />
          <span className="landing-brand-copy"><strong>PRANCHETAGEM</strong><small>CAMPO · QUADRA · TÁTICA</small></span>
        </a>
        <nav className="landing-nav" aria-label="Navegação da apresentação">
          <a href="#desafio">Na rotina do jogo</a>
          <a href="#solucao">A prancheta</a>
          <a href="#por-que">Recursos</a>
        </nav>
        <div className="landing-header-actions">
          <button className="landing-login" onClick={onSignIn}>Entrar</button>
          <button className="landing-header-cta" onClick={onSignUp}>Criar conta <ArrowUpRight size={15} /></button>
        </div>
      </header>

      <section className="landing-hero" id="inicio">
        <div className="landing-hero-copy">
          <p className="landing-kicker"><span /> FERRAMENTA DE JOGO PARA QUEM ESTÁ NO CAMPO</p>
          <h1>Mais jogo.<br /><em>Menos improviso.</em></h1>
          <p className="landing-hero-intro">Registre o que acontece, organize sua equipe e pense o próximo lance — tudo na mesma prancheta.</p>
          <div className="landing-hero-actions">
            <button className="landing-primary" onClick={onSignUp}>Começar minha primeira partida <ArrowRight size={18} /></button>
            <a className="landing-text-link" href="#solucao">Conhecer a prancheta <ArrowDown size={15} /></a>
          </div>
          <div className="landing-hero-note"><ShieldCheck size={16} /> Feita para o ritmo do jogo, no celular ou no computador.</div>
        </div>

        <div className="landing-preview" aria-label="Prévia ilustrativa da prancheta durante uma partida">
          <div className="preview-topline">
            <span className="preview-live"><i /> AO VIVO</span>
            <span>FUTEBOL <span className="preview-divider">/</span> 2º TEMPO</span>
            <span className="preview-clock"><Clock3 size={13} /> 52:18</span>
          </div>
          <div className="preview-score">
            <div className="preview-team"><span className="preview-crest crest-home">A</span><strong>Atlético</strong></div>
            <div className="preview-score-value"><strong>2</strong><i>:</i><strong>1</strong></div>
            <div className="preview-team preview-away"><span className="preview-crest crest-away">V</span><strong>Visitante</strong></div>
          </div>
          <div className="preview-pitch">
            <div className="preview-pitch-lines"><span /><i /><b /></div>
            <span className="preview-player player-one">8</span>
            <span className="preview-player player-two">10</span>
            <span className="preview-player player-three">7</span>
            <span className="preview-player player-four">5</span>
            <span className="preview-player player-five">9</span>
            <svg className="preview-run" viewBox="0 0 360 180" aria-hidden="true">
              <path d="M92 112 C145 118 155 62 230 68" />
              <path d="m222 60 10 8-11 5" />
            </svg>
          </div>
          <div className="preview-event">
            <span className="preview-event-icon"><Goal size={15} /></span>
            <span><strong>Gol · Atlético</strong><small>Jogador 10 · 52'</small></span>
            <Check size={16} />
          </div>
          <span className="preview-caption">PRÉVIA ILUSTRATIVA DA PRANCHETA</span>
        </div>
        <a className="landing-scroll-cue" href="#desafio" aria-label="Ir para o desafio"><ArrowDown size={17} /></a>
      </section>

      <section className="landing-challenge landing-section" id="desafio">
        <div className="landing-challenge-intro">
          <div className="landing-section-heading">
            <p className="landing-kicker" data-reveal>NA ROTINA DO JOGO</p>
            <h2 data-reveal>O jogo acontece rápido.<br /><em>A leitura não pode se perder.</em></h2>
            <p data-reveal>Na beira do campo, prestar atenção em tudo já é um trabalho por si só. E quando o registro fica para depois, alguns detalhes escapam.</p>
          </div>
          <MatchMomentsDemo />
        </div>
        <div className="landing-problem-grid">
          {problems.map((problem) => <article className="landing-problem" data-reveal key={problem.title}>
            <h3>{problem.title}</h3>
            <p>{problem.description}</p>
          </article>)}
        </div>
      </section>

      <section className="landing-cost">
        <div className="landing-cost-mark"><Volleyball size={26} /></div>
        <div>
          <h2 data-reveal>Sem registro, cada conversa<br />começa do zero.</h2>
        </div>
        <p data-reveal>Fica mais difícil lembrar como o placar mudou, recuperar os momentos decisivos e transformar o que aconteceu em um próximo treino mais consciente.</p>
      </section>

      <section className="landing-solution landing-section" id="solucao">
        <div className="landing-solution-intro">
          <div className="landing-section-heading">
            <p className="landing-kicker" data-reveal>TUDO NO SEU LUGAR</p>
            <h2 data-reveal>Uma prancheta.<br /><em>O jogo inteiro em perspectiva.</em></h2>
            <p data-reveal>Do primeiro registro à leitura tática, as ferramentas essenciais para acompanhar a partida ficam juntas e ao alcance da mão.</p>
          </div>
          <TacticalPlayDemo />
        </div>
        <div className="landing-benefit-grid">
          {benefits.map(({ icon: Icon, title, description }) => <article className="landing-benefit" data-reveal key={title}>
            <div className="landing-benefit-icon"><Icon size={20} /></div>
            <h3>{title}</h3>
            <p>{description}</p>
          </article>)}
        </div>
      </section>

      <section className="landing-proof landing-section" id="por-que">
        <div className="landing-proof-copy">
          <p className="landing-kicker" data-reveal>FEITO PARA O DIA DE JOGO</p>
          <h2 data-reveal>Da quadra à prancheta.<br /><em>Tudo no seu ritmo.</em></h2>
          <p data-reveal>Acompanhe o que acontece em campo, organize os lances e consulte o registro da partida mesmo quando a conexão falhar.</p>
          <a className="landing-text-link" data-reveal href="#solucao">Conheça as ferramentas <ArrowRight size={16} /></a>
        </div>
        <div className="landing-proof-card" data-reveal>
          <div className="landing-proof-card-top"><ShieldCheck size={19} /><span>RECURSOS PARA A PARTIDA</span></div>
          {proofPoints.map((point) => <div className="landing-proof-point" key={point}><Check size={16} /><span>{point}</span></div>)}
          <div className="landing-proof-sports"><span>FUTEBOL</span><span>FUTSAL</span><span>BASQUETE</span></div>
        </div>
      </section>

      <section className="landing-next-step" id="proximo-passo">
        <p className="landing-kicker" data-reveal>PRONTO PARA A PRÓXIMA PARTIDA?</p>
        <h2 data-reveal>A próxima partida<br /><em>já é um bom começo.</em></h2>
        <p data-reveal>Crie sua conta e leve a prancheta para o seu próximo jogo.</p>
        <button className="landing-primary landing-primary-light" data-reveal onClick={onSignUp}>Começar agora <ArrowRight size={18} /></button>
        <span className="landing-next-login" data-reveal>Já tem uma conta? <button onClick={onSignIn}>Entrar</button></span>
      </section>

      <footer className="landing-footer">
        <a className="landing-brand" href="#inicio"><BrandMark /><span className="landing-brand-copy"><strong>PRANCHETAGEM</strong><small>CAMPO · QUADRA · TÁTICA</small></span></a>
        <span>Feito para acompanhar o jogo, lance a lance.</span>
        <a className="landing-instagram" href="https://www.instagram.com/pranchetagem.app/" target="_blank" rel="noreferrer" aria-label="Instagram da Pranchetagem"><Instagram size={16} /><span>Instagram</span></a>
        <a href="#inicio">Voltar ao topo <ArrowUpRight size={14} /></a>
      </footer>
    </main>
  )
}
