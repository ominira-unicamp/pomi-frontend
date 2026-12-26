import { StrictMode } from 'react'
import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { useAdminAccess } from './AdminAccess'

const state = vi.hoisted(() => ({
  auth: {
    initialized: true,
    isAuthenticated: true,
    sessionSubject: 'admin',
    getAccessToken: vi.fn(),
  },
  identity: { isError: false, data: { roles: ['ADMIN'] } },
}))
vi.mock('@/auth/AuthProvider', () => ({
  useOptionalAuth: () => ({ ...state.auth }),
}))
vi.mock('@/features/identity', () => ({
  useCurrentUser: () => state.identity,
}))

beforeEach(() => {
  state.auth.initialized = true
  state.auth.isAuthenticated = true
  state.auth.sessionSubject = 'admin'
  state.auth.getAccessToken.mockReset().mockResolvedValue('token')
  state.identity = { isError: false, data: { roles: ['ADMIN'] } }
})

it('provides an administrative token in strict mode', async () => {
  const { result } = renderHook(useAdminAccess, { wrapper: StrictMode })
  await expect(result.current.getAdminAccessToken()).resolves.toBe('token')
})

it.each(['ordinary', 'error', 'visitor', 'uninitialized'])(
  'rejects an administrative token for %s',
  async (mode) => {
    if (mode === 'ordinary') state.identity.data.roles = []
    if (mode === 'error') state.identity.isError = true
    if (mode === 'visitor') state.auth.isAuthenticated = false
    if (mode === 'uninitialized') state.auth.initialized = false
    const { result } = renderHook(useAdminAccess)
    await expect(result.current.getAdminAccessToken()).rejects.toThrow(
      'Esta operação é exclusiva para administradores.',
    )
    expect(state.auth.getAccessToken).not.toHaveBeenCalled()
  },
)

it.each(['permission', 'session', 'unmount'])(
  'rejects a token resolved after a change in %s',
  async (change) => {
    let resolveToken!: (token: string) => void
    state.auth.getAccessToken.mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          resolveToken = resolve
        }),
    )
    const view = renderHook(useAdminAccess)
    const request = view.result.current.getAdminAccessToken()
    const rejected = expect(request).rejects.toThrow(
      'Esta operação é exclusiva para administradores.',
    )
    if (change === 'permission') state.identity.data.roles = []
    if (change === 'session') state.auth.sessionSubject = 'another-admin'
    if (change === 'unmount') view.unmount()
    else view.rerender()
    act(() => {
      resolveToken('late-token')
    })
    await rejected
  },
)
