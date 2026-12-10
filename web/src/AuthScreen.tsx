import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { supabase } from './supabase'

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password' | 'update-password'

export function AuthScreen({ recoveryMode, onRecoveryComplete }: {
  recoveryMode: boolean
  onRecoveryComplete: () => void
}) {
  const [mode, setMode] = useState<AuthMode>(recoveryMode ? 'update-password' : 'sign-in')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (recoveryMode) setMode('update-password')
  }, [recoveryMode])

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setMessage('')
    setErrorMessage('')
    setPassword('')
    setConfirmPassword('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage('')
    setErrorMessage('')
    if (!supabase) {
      setErrorMessage('O login ainda não está configurado. Avise a equipe do app.')
      return
    }

    if (mode === 'update-password' && password !== confirmPassword) {
      setErrorMessage('As senhas não conferem.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'sign-in') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else if (mode === 'sign-up') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        })
        if (error) throw error
        if (!data.session) {
          setMessage('Cadastro criado. Confira seu e-mail para confirmar a conta e depois entre.')
        }
      } else if (mode === 'forgot-password') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL('/', location.origin).toString(),
        })
        if (error) throw error
        setMessage('Se esse e-mail estiver cadastrado, enviaremos um link para redefinir a senha.')
      } else {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) throw error
        setMode('sign-in')
        setPassword('')
        setConfirmPassword('')
        setMessage('Senha alterada. Você já pode usar o app.')
        onRecoveryComplete()
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.')
    } finally {
      setSubmitting(false)
    }
  }

  if (!supabase) {
    return <main className="auth-page"><section className="auth-card auth-unconfigured">
      <span className="brand-mark">P.</span><p className="eyebrow">PRANCHETAGEM</p>
      <h1>Login indisponível</h1>
      <p>O serviço de autenticação ainda não foi configurado. Tente novamente mais tarde.</p>
    </section></main>
  }

  const isRecovery = mode === 'update-password'
  const title = mode === 'sign-in' ? 'Entre para continuar'
    : mode === 'sign-up' ? 'Crie sua conta'
      : mode === 'forgot-password' ? 'Recupere sua senha'
        : 'Crie uma nova senha'

  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-brand"><span className="brand-mark">P.</span><span>PRANCHETAGEM</span></div>
      <p className="eyebrow">{isRecovery ? 'RECUPERAÇÃO DE CONTA' : 'SUA PRANCHETA DE CAMPO'}</p>
      <h1 id="auth-title">{title}</h1>
      <p className="auth-intro">{mode === 'sign-in' ? 'Acesse suas partidas e organize seu próximo jogo.'
        : mode === 'sign-up' ? 'Cadastre-se para começar a usar sua prancheta.'
          : mode === 'forgot-password' ? 'Informe seu e-mail e enviaremos instruções para redefinir a senha.'
            : 'Escolha uma senha nova para proteger sua conta.'}</p>

      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {mode === 'sign-up' && <label className="field-label">Nome de exibição<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" maxLength={40} required /></label>}
        {mode !== 'update-password' && <label className="field-label">E-mail<span className="auth-input-wrap"><Mail size={17} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></span></label>}
        {mode !== 'forgot-password' && <label className="field-label">{isRecovery ? 'Nova senha' : 'Senha'}<span className="auth-input-wrap"><KeyRound size={17} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isRecovery ? 'new-password' : mode === 'sign-up' ? 'new-password' : 'current-password'} minLength={8} required /></span>{mode !== 'sign-in' && <small className="auth-hint">Use pelo menos 8 caracteres.</small>}</label>}
        {isRecovery && <label className="field-label">Confirme a nova senha<span className="auth-input-wrap"><KeyRound size={17} /><input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={8} required /></span></label>}
        {message && <p className="auth-message" role="status"><Check size={17} />{message}</p>}
        {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={submitting}>{submitting ? 'Aguarde…' : mode === 'sign-in' ? 'Entrar' : mode === 'sign-up' ? 'Criar conta' : mode === 'forgot-password' ? 'Enviar link de recuperação' : 'Salvar nova senha'}<ArrowRight size={17} /></button>
      </form>

      {mode === 'sign-in' && <div className="auth-links"><button type="button" onClick={() => changeMode('forgot-password')}>Esqueci minha senha</button><span>Não tem conta? <button type="button" onClick={() => changeMode('sign-up')}>Cadastre-se</button></span></div>}
      {mode === 'sign-up' && <p className="auth-switch">Já tem conta? <button type="button" onClick={() => changeMode('sign-in')}>Entrar</button></p>}
      {(mode === 'forgot-password' || isRecovery) && <button className="auth-back" type="button" onClick={() => changeMode('sign-in')}><ArrowLeft size={16} />Voltar para o login</button>}
      <p className="auth-privacy"><ShieldCheck size={15} />Sua conta é protegida pelo Supabase.</p>
    </section>
  </main>
}
