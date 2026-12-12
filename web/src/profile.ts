import { requireAuthenticatedUser, supabase } from './supabase'

export type UserProfile = {
  id: string
  display_name: string
  username: string | null
  is_pro: boolean
}

export async function loadCurrentProfile(): Promise<UserProfile> {
  const user = await requireAuthenticatedUser()
  if (!supabase) throw new Error('O serviço de perfil não está configurado.')

  const { data, error } = await supabase
    .from('profiles')
    .select('id, display_name, username, is_pro')
    .eq('id', user.id)
    .maybeSingle()

  if (error) throw new Error(`Não foi possível carregar o perfil: ${error.message}`)
  if (data) return data

  const displayName = typeof user.user_metadata.display_name === 'string'
    ? user.user_metadata.display_name.slice(0, 40)
    : ''
  return saveCurrentProfile(displayName)
}

export async function saveCurrentProfile(displayName: string): Promise<UserProfile> {
  const user = await requireAuthenticatedUser()
  if (!supabase) throw new Error('O serviço de perfil não está configurado.')

  const normalizedName = displayName.trim().slice(0, 40)
  const { data, error } = await supabase
    .from('profiles')
    .upsert({ id: user.id, display_name: normalizedName }, { onConflict: 'id' })
    .select('id, display_name, username, is_pro')
    .single()

  if (error) throw new Error(`Não foi possível salvar o perfil: ${error.message}`)
  return data
}
