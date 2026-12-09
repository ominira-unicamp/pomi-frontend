import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import Keycloak from 'keycloak-js'
import type { KeycloakTokenParsed } from 'keycloak-js'
import type { ReactNode } from 'react'

const configuredKeycloakUrl = import.meta.env.VITE_KEYCLOAK_URL?.trim()
const configuredRealm = import.meta.env.VITE_KEYCLOAK_REALM?.trim()
const configuredClientId = import.meta.env.VITE_KEYCLOAK_CLIENT_ID?.trim()

if (
  import.meta.env.PROD &&
  (!configuredKeycloakUrl || !configuredRealm || !configuredClientId)
) {
  throw new Error(
    'VITE_KEYCLOAK_URL, VITE_KEYCLOAK_REALM e VITE_KEYCLOAK_CLIENT_ID são obrigatórias em produção.',
  )
}

let keycloak: Keycloak | undefined
let initialization: Promise<boolean> | undefined
const initializationTimeoutMs = 5_000

function getKeycloak() {
  if (typeof window === 'undefined')
    throw new Error('A autenticação exige um navegador.')
  keycloak ??= new Keycloak({
    url: configuredKeycloakUrl || 'http://localhost:8080',
    realm: configuredRealm || 'pomi',
    clientId: configuredClientId || 'pomi-frontend',
  })
  return keycloak
}

function initializeKeycloak() {
  initialization ??= getKeycloak().init({
    onLoad: 'check-sso',
    pkceMethod: 'S256',
    checkLoginIframe: false,
    silentCheckSsoRedirectUri: new URL(
      `${import.meta.env.BASE_URL}silent-check-sso.html`,
      window.location.origin,
    ).href,
    silentCheckSsoFallback: false,
  })
  return initialization
}

interface AuthContextValue {
  initialized: boolean
  isAuthenticated: boolean
  profile?: KeycloakTokenParsed
  sessionSubject?: string
  login: (redirectUri?: string) => Promise<void>
  register: (redirectUri?: string) => Promise<void>
  logout: () => Promise<void>
  getAccessToken: () => Promise<string>
  emailVerificationRequired: boolean
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initialized, setInitialized] = useState(false)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [profile, setProfile] = useState<KeycloakTokenParsed>()
  const [emailVerificationRequired, setEmailVerificationRequired] =
    useState(false)

  const synchronizeSession = useCallback(() => {
    const client = getKeycloak()
    setIsAuthenticated(Boolean(client.authenticated))
    setProfile(client.tokenParsed)
    setEmailVerificationRequired(
      Boolean(
        client.authenticated &&
        client.tokenParsed &&
        client.tokenParsed.email_verified !== true &&
        false, // desativado verificacao de email temporariamente
      ),
    )
  }, [])

  useEffect(() => {
    let active = true
    const timeout = window.setTimeout(() => {
      if (active) setInitialized(true)
    }, initializationTimeoutMs)

    getKeycloak().onAuthSuccess = synchronizeSession
    getKeycloak().onAuthRefreshSuccess = synchronizeSession
    getKeycloak().onAuthLogout = synchronizeSession
    getKeycloak().onAuthRefreshError = () => {
      getKeycloak().clearToken()
    }
    getKeycloak().onTokenExpired = () => {
      void getKeycloak()
        .updateToken(30)
        .catch(() => getKeycloak().clearToken())
    }

    void initializeKeycloak()
      .then(() => {
        if (!active) return
        window.clearTimeout(timeout)

        synchronizeSession()
        setInitialized(true)
      })
      .catch(() => {
        if (!active) return
        window.clearTimeout(timeout)
        setInitialized(true)
        setIsAuthenticated(false)
        setProfile(undefined)
        setEmailVerificationRequired(false)
      })

    return () => {
      active = false
      window.clearTimeout(timeout)
    }
  }, [synchronizeSession])

  const login = useCallback(async (redirectUri?: string) => {
    const target = redirectUri
      ? new URL(redirectUri, window.location.origin)
      : new URL(window.location.origin)
    if (target.origin !== window.location.origin) {
      throw new Error('A URL de retorno do login não é permitida.')
    }
    await getKeycloak().login({ redirectUri: target.href })
  }, [])

  const register = useCallback(async (redirectUri?: string) => {
    const target = new URL(
      redirectUri ?? window.location.href,
      window.location.origin,
    )
    if (target.origin !== window.location.origin)
      throw new Error('A URL de retorno do cadastro não é permitida.')
    await getKeycloak().register({ redirectUri: target.href })
  }, [])

  const logout = useCallback(async () => {
    await getKeycloak().logout({ redirectUri: window.location.origin })
  }, [])

  const getAccessToken = useCallback(async () => {
    const client = getKeycloak()
    if (!client.authenticated) {
      throw new Error('Authentication is required.')
    }

    await client.updateToken(30)
    if (!client.token) {
      throw new Error('Keycloak did not provide an access token.')
    }

    return client.token
  }, [])

  const value = useMemo(
    () => ({
      initialized,
      isAuthenticated,
      profile,
      sessionSubject:
        isAuthenticated && typeof profile?.sub === 'string'
          ? profile.sub
          : undefined,
      login,
      register,
      logout,
      getAccessToken,
      emailVerificationRequired,
    }),
    [
      emailVerificationRequired,
      getAccessToken,
      initialized,
      isAuthenticated,
      login,
      register,
      logout,
      profile,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider.')
  }
  return context
}

export function useOptionalAuth(): AuthContextValue {
  const context = useContext(AuthContext)
  return (
    context ?? {
      initialized: true,
      isAuthenticated: false,
      sessionSubject: undefined,
      login: () => Promise.resolve(),
      register: () => Promise.resolve(),
      logout: () => Promise.resolve(),
      getAccessToken: () =>
        Promise.reject(new Error('Authentication is required.')),
      emailVerificationRequired: false,
    }
  )
}
