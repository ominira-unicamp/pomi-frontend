const storageKey = 'pomi.pending-group-invitation'
const duration = 30 * 60 * 1000
const validToken = /^[A-Za-z0-9_-]{43}$/
export const invitationEntryPath = '/convites/grupos'

export function invitationLinkUrl(origin: string, token: string) {
  if (!validToken.test(token)) throw new Error('Convite inválido.')
  const url = new URL(invitationEntryPath, origin)
  url.hash = `token=${token}`
  return url.href
}

export function captureInvitationSecret(
  location: Pick<Location, 'hash' | 'pathname' | 'search'>,
  history: Pick<History, 'replaceState' | 'state'>,
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  now = Date.now(),
) {
  const fragment = new URLSearchParams(location.hash.slice(1))
  const supplied = fragment.get('token')
  if (supplied !== null) {
    fragment.delete('token')
    const remaining = fragment.toString()
    history.replaceState(
      history.state,
      '',
      location.pathname + location.search + (remaining ? `#${remaining}` : ''),
    )
  }
  let pending: string | null = null
  try {
    pending = storage.getItem(storageKey)
    storage.removeItem(storageKey)
  } catch {
    pending = null
  }
  if (supplied !== null) return validToken.test(supplied) ? supplied : null
  if (!pending) return null
  try {
    const value: unknown = JSON.parse(pending)
    if (
      typeof value !== 'object' ||
      value === null ||
      !('token' in value) ||
      !('expiresAt' in value)
    )
      return null
    return typeof value.token === 'string' &&
      validToken.test(value.token) &&
      typeof value.expiresAt === 'number' &&
      value.expiresAt > now &&
      value.expiresAt <= now + duration
      ? value.token
      : null
  } catch {
    return null
  }
}

export function preserveInvitationForLogin(
  storage: Pick<Storage, 'setItem'>,
  token: string,
  now = Date.now(),
) {
  if (!validToken.test(token)) throw new Error('Convite inválido.')
  storage.setItem(
    storageKey,
    JSON.stringify({ token, expiresAt: now + duration }),
  )
}

export function isInvitationEntryUrl(url: string) {
  try {
    return (
      new URL(url, 'https://pomi.invalid').pathname.replace(/\/$/, '') ===
      invitationEntryPath
    )
  } catch {
    return false
  }
}
