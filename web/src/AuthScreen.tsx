import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, KeyRound, Mail, ShieldCheck } from 'lucide-react'
import { supabase } from './supabase'
import { BrandMark } from './BrandMark'

type AuthMode = 'sign-in' | 'sign-up' | 'forgot-password' | 'update-password' | 'first-login-password'

export function AuthScreen({
  recoveryMode,
  forcePasswordChange = false,
  initialMode = 'sign-in',
  onRecoveryComplete,
  onPasswordChangeComplete,
}: {
  recoveryMode: boolean
  forcePasswordChange?: boolean
  initialMode?: 'sign-in' | 'sign-up'
  onRecoveryComplete: () => void
  onPasswordChangeComplete?: () => void
}) {
  const [mode, setMode] = useState<AuthMode>(
    recoveryMode ? 'update-password' : forcePasswordChange ? 'first-login-password' : initialMode,
  )
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (recoveryMode) setMode('update-password')
    else if (forcePasswordChange) setMode('first-login-password')
  }, [recoveryMode, forcePasswordChange])

  const changeMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setMessage('')
    setErrorMessage('')
    setPassword('')
    setConfirmPassword('')
  }

  const functionErrorMessage = async (error: unknown) => {
    if (error instanceof Error && 'context' in error && error.context instanceof Response) {
      const payload: unknown = await error.context.clone().json().catch(() => null)
      if (payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string') {
        const messages: Record<string, string> = {
          account_created_signin_failed: 'A conta foi criada, mas não foi possível entrar. Tente fazer login.',
          account_creation_failed: 'Não foi possível criar a conta. Verifique os dados e tente novamente.',
          invalid_credentials: 'Nome/e-mail ou senha incorretos.',
          invalid_display_name: 'Informe um nome de exibição válido.',
          invalid_username: 'Use um nome com pelo menos 3 caracteres: letras, números, ponto, hífen ou sublinhado.',
          password_too_short: 'Use uma senha com pelo menos 12 caracteres.',
          rate_limited: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
          server_configuration: 'A autenticação ainda não foi configurada no servidor.',
          username_unavailable: 'Esse nome de usuário já está em uso. Escolha outro.',
        }
        return messages[payload.error] ?? 'Não foi possível concluir. Tente novamente.'
      }
    }
    return error instanceof Error ? error.message : 'Não foi possível concluir. Tente novamente.'
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setMessage('')
    setErrorMessage('')
    if (!supabase) {
      setErrorMessage('O login ainda não está configurado. Avise a equipe do app.')
      return
    }

    const isUpdatingPassword = mode === 'update-password' || mode === 'first-login-password'
    if (isUpdatingPassword && password !== confirmPassword) {
      setErrorMessage('As senhas não conferem.')
      return
    }
    if ((mode === 'sign-up' || isUpdatingPassword) && password.length < 12) {
      setErrorMessage('Use uma senha com pelo menos 12 caracteres.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'sign-in') {
        if (identifier.trim().includes('@')) {
          const { error } = await supabase.auth.signInWithPassword({ email: identifier.trim(), password })
          if (error) throw error
        } else {
          const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>('username-auth', {
            body: { action: 'sign-in', username: identifier.trim(), password },
          })
          if (error) throw new Error(await functionErrorMessage(error))
          if (!data?.access_token || !data.refresh_token) throw new Error('O servidor não retornou uma sessão válida.')
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: data.access_token,
            refresh_token: data.refresh_token,
          })
          if (sessionError) throw sessionError
        }
      } else if (mode === 'sign-up') {
        const { data, error } = await supabase.functions.invoke<{ access_token: string; refresh_token: string }>('username-auth', {
          body: {
            action: 'sign-up',
            displayName: displayName.trim(),
            username,
            password,
          },
        })
        if (error) throw new Error(await functionErrorMessage(error))
        if (!data?.access_token || !data.refresh_token) throw new Error('O servidor não retornou uma sessão válida.')
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: data.access_token,
          refresh_token: data.refresh_token,
        })
        if (sessionError) throw sessionError
      } else if (mode === 'forgot-password') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: new URL('/app', location.origin).toString(),
        })
        if (error) throw error
        setMessage('Se esse e-mail estiver cadastrado, enviaremos um link para redefinir a senha.')
      } else if (mode === 'first-login-password') {
        const { error } = await supabase.auth.updateUser({
          password,
          data: {
            must_change_password: false,
            password_changed_at: new Date().toISOString(),
          },
        })
        if (error) throw error
        setPassword('')
        setConfirmPassword('')
        setMessage('Senha definida com sucesso. Entrando no aplicativo…')
        onPasswordChangeComplete?.()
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
      setErrorMessage(await functionErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  if (!supabase) {
    return <main className="auth-page"><section className="auth-card auth-unconfigured">
      <BrandMark /><p className="eyebrow">PRANCHETAGEM</p>
      <h1>Login indisponível</h1>
      <p>O serviço de autenticação ainda não foi configurado. Tente novamente mais tarde.</p>
    </section></main>
  }

  const isFirstLoginPassword = mode === 'first-login-password'
  const isRecovery = mode === 'update-password'
  const isNewPasswordMode = isRecovery || isFirstLoginPassword
  const title = mode === 'sign-in' ? 'Entre para continuar'
    : mode === 'sign-up' ? 'Crie sua conta'
      : mode === 'forgot-password' ? 'Recupere sua senha'
        : isFirstLoginPassword ? 'Crie sua senha definitiva'
          : 'Crie uma nova senha'
  const signOutFromFirstLogin = async () => {
    if (!supabase) return
    await supabase.auth.signOut()
    changeMode('sign-in')
  }
  return <main className="auth-page">
    <section className="auth-card" aria-labelledby="auth-title">
      <div className="auth-brand"><BrandMark /><span>PRANCHETAGEM</span></div>
      <p className="eyebrow">{isFirstLoginPassword ? 'PRIMEIRO ACESSO · SEGURANÇA' : isRecovery ? 'RECUPERAÇÃO DE CONTA' : 'SUA PRANCHETA DE CAMPO'}</p>
      <h1 id="auth-title">{title}</h1>
      <p className="auth-intro">{mode === 'sign-in' ? 'Entre com seu nome de usuário ou e-mail.'
        : mode === 'sign-up' ? 'Crie um acesso por nome e senha. Você pode associar um e-mail depois.'
          : mode === 'forgot-password' ? 'Informe seu e-mail e enviaremos instruções para redefinir a senha.'
            : isFirstLoginPassword ? 'Você entrou com a senha temporária criada pelo app. Defina uma nova senha antes de começar.'
              : 'Escolha uma senha nova para proteger sua conta.'}</p>

      <form className="auth-form" onSubmit={(event) => void submit(event)}>
            {mode === 'sign-up' && <>
              <label className="field-label">Nome de exibição<input value={displayName} onChange={(event) => setDisplayName(event.target.value)} autoComplete="name" maxLength={40} required /></label>
              <label className="field-label">Nome de usuário<input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" maxLength={40} required /><small className="auth-hint">Pode usar seu nome; espaços viram pontos. Escolha um identificador único.</small></label>
            </>}
            {mode === 'sign-in' && <label className="field-label">Nome de usuário ou e-mail<span className="auth-input-wrap"><Mail size={17} /><input type="text" value={identifier} onChange={(event) => setIdentifier(event.target.value)} autoComplete="username" required /></span></label>}
            {mode === 'forgot-password' && <label className="field-label">E-mail associado à conta<span className="auth-input-wrap"><Mail size={17} /><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" required /></span><small className="auth-hint">Contas sem e-mail associado não podem recuperar a senha.</small></label>}
            {mode !== 'forgot-password' && <label className="field-label">{isNewPasswordMode ? 'Nova senha' : 'Senha'}<span className="auth-input-wrap"><KeyRound size={17} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={isNewPasswordMode ? 'new-password' : mode === 'sign-up' ? 'new-password' : 'current-password'} minLength={mode === 'sign-in' ? 1 : 12} required /></span>{mode !== 'sign-in' && <small className="auth-hint">Use pelo menos 12 caracteres.</small>}</label>}
            {mode === 'sign-up' && <p className="auth-hint">Você poderá associar um e-mail depois. Sem e-mail, não há recuperação de senha.</p>}
            {isNewPasswordMode && <label className="field-label">Confirme a nova senha<span className="auth-input-wrap"><KeyRound size={17} /><input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" minLength={12} required /></span></label>}
        {message && <p className="auth-message" role="status"><Check size={17} />{message}</p>}
        {errorMessage && <p className="auth-error" role="alert">{errorMessage}</p>}
        <button className="primary-button auth-submit" type="submit" disabled={submitting}>{submitting ? 'Aguarde…' : mode === 'sign-in' ? 'Entrar' : mode === 'sign-up' ? 'Criar conta' : mode === 'forgot-password' ? 'Enviar link de recuperação' : isFirstLoginPassword ? 'Salvar senha e continuar' : 'Salvar nova senha'}<ArrowRight size={17} /></button>
      </form>

      {mode === 'sign-in' && <div className="auth-links"><button type="button" onClick={() => changeMode('forgot-password')}>Esqueci minha senha</button><span>Não tem conta? <button type="button" onClick={() => changeMode('sign-up')}>Cadastre-se</button></span></div>}
      {mode === 'sign-up' && <p className="auth-switch">Já tem conta? <button type="button" onClick={() => changeMode('sign-in')}>Entrar</button></p>}
      {isFirstLoginPassword && <button className="auth-back" type="button" onClick={() => void signOutFromFirstLogin()}><ArrowLeft size={16} />Sair desta conta</button>}
      {(mode === 'forgot-password' || isRecovery) && <button className="auth-back" type="button" onClick={() => changeMode('sign-in')}><ArrowLeft size={16} />Voltar para o login</button>}
      <p className="auth-privacy"><ShieldCheck size={15} />Sua conta é protegida pelo Supabase.</p>
    </section>
  </main>
}
