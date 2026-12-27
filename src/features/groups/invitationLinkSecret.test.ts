import { describe, expect, it } from 'vitest'
import {
  captureInvitationSecret,
  invitationLinkUrl,
  isInvitationEntryUrl,
  preserveInvitationForLogin,
} from './invitationLinkSecret'

const token = 'a'.repeat(43)
function browser(hash = '') {
  const storage = new Map<string, string>()
  const history = {
    state: { navigation: true },
    replaceState: (...args: Array<unknown>) => {
      calls.push(args)
    },
  }
  const calls: Array<Array<unknown>> = []
  return {
    location: { hash, pathname: '/convites/grupos', search: '' },
    history,
    calls,
    storage: {
      getItem: (key: string) => storage.get(key) ?? null,
      removeItem: (key: string) => {
        storage.delete(key)
      },
      setItem: (key: string, value: string) => {
        storage.set(key, value)
      },
    },
    stored: storage,
  }
}
describe('invitation link secrets', () => {
  it('uses a fragment and strips it while preserving navigation state', () => {
    const b = browser(`#token=${token}`)
    expect(invitationLinkUrl('https://pomi.example', token)).toBe(
      `https://pomi.example/convites/grupos#token=${token}`,
    )
    expect(captureInvitationSecret(b.location, b.history, b.storage)).toBe(
      token,
    )
    expect(b.calls).toEqual([[b.history.state, '', '/convites/grupos']])
    expect(b.stored.size).toBe(0)
  })
  it('preserves for login for at most thirty minutes and consumes storage once', () => {
    const b = browser()
    preserveInvitationForLogin(b.storage, token, 1000)
    expect(
      captureInvitationSecret(b.location, b.history, b.storage, 2000),
    ).toBe(token)
    expect(
      captureInvitationSecret(b.location, b.history, b.storage, 2000),
    ).toBeNull()
    preserveInvitationForLogin(b.storage, token, 1000)
    expect(
      captureInvitationSecret(b.location, b.history, b.storage, 1801000),
    ).toBeNull()
  })
  it('rejects malformed fragments and corrupted pending storage', () => {
    const b = browser('#token=bad')
    preserveInvitationForLogin(b.storage, token)
    expect(captureInvitationSecret(b.location, b.history, b.storage)).toBeNull()
    expect(b.stored.size).toBe(0)
    b.storage.setItem('pomi.pending-group-invitation', '{')
    expect(
      captureInvitationSecret(
        { ...b.location, hash: '' },
        b.history,
        b.storage,
      ),
    ).toBeNull()
  })
  it('excludes invitation route analytics independently of query or fragment', () => {
    expect(
      isInvitationEntryUrl(
        `https://pomi.example/convites/grupos#token=${token}`,
      ),
    ).toBe(true)
    expect(isInvitationEntryUrl('/convites/grupos/?x=1')).toBe(true)
    expect(isInvitationEntryUrl('/grupos')).toBe(false)
  })
  it('preserves the OAuth callback fragment while consuming the pending invitation', () => {
    const b = browser('#state=oauth-state&code=oauth-code')
    preserveInvitationForLogin(b.storage, token, 1000)
    expect(
      captureInvitationSecret(b.location, b.history, b.storage, 2000),
    ).toBe(token)
    expect(b.calls).toHaveLength(0)
    expect(b.stored.size).toBe(0)
  })
})
