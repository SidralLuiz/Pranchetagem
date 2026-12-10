import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = url && key
  ? createClient(url, key, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  })
  : null

export async function requireAuthenticatedUser() {
  if (!supabase) {
    throw new Error('A autenticação ainda não foi configurada. Tente novamente mais tarde.')
  }

  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) {
    throw new Error('Sua sessão expirou. Entre novamente para continuar.')
  }

  return data.user
}
