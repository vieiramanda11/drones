// Wrapper fino da API no padrão da casa: apiFetch injeta o Bearer e redireciona
// para /login em 401; publicFetch atende as rotas públicas (/api/public/*).
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:8080'

const TOKEN_KEY = 'token'
const USER_KEY = 'user'

export class ApiError extends Error {
  statusCode: number
  error: string

  constructor(statusCode: number, message: string, error: string) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.error = error
  }
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null
  return window.localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  window.localStorage.setItem(TOKEN_KEY, token)
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY)
  window.localStorage.removeItem(USER_KEY)
}

async function request<T>(
  path: string,
  options: RequestInit,
  token?: string,
): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })

  if (!res.ok) {
    const text = await res.text()
    try {
      const body = JSON.parse(text)
      throw new ApiError(
        body.statusCode ?? res.status,
        body.error ?? body.message ?? `Request failed: ${res.status}`,
        body.error ?? res.statusText,
      )
    } catch (e) {
      if (e instanceof ApiError) throw e
      throw new ApiError(
        res.status,
        text || `Request failed: ${res.status}`,
        res.statusText,
      )
    }
  }

  return res.json() as Promise<T>
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getToken()
  try {
    return await request<T>(path, options, token ?? undefined)
  } catch (e) {
    if (e instanceof ApiError && e.statusCode === 401) {
      clearSession()
      if (typeof window !== 'undefined') window.location.href = '/login'
      throw new ApiError(401, 'sessão expirada', 'Unauthorized')
    }
    throw e
  }
}

export async function publicFetch<T = unknown>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  return request<T>(path, options)
}

// Download autenticado (ex.: PDF do laudo) — devolve o Blob para salvar.
export async function apiDownload(path: string): Promise<Blob> {
  const token = getToken()
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  })
  if (!res.ok) {
    throw new ApiError(res.status, `Request failed: ${res.status}`, res.statusText)
  }
  return res.blob()
}
