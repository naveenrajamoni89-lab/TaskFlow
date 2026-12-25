import { createContext, useContext, useEffect, useState } from 'react'
import { errorMessage, sessionKey } from '../services/api.js'
import { currentUser, signIn } from '../services/workspace.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(sessionKey))
  const [session, setSession] = useState(null)
  const [failure, setFailure] = useState(null)
  const [expired, setExpired] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    function sync(event) {
      if (event.type === 'storage' && event.key !== null && event.key !== sessionKey) return
      setToken(localStorage.getItem(sessionKey))
      setSession(null)
      setFailure(null)
      setExpired(event.type === 'taskflow:expired')
    }
    addEventListener('storage', sync)
    addEventListener('taskflow:expired', sync)
    return () => {
      removeEventListener('storage', sync)
      removeEventListener('taskflow:expired', sync)
    }
  }, [])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    const isCurrent = () => !controller.signal.aborted && localStorage.getItem(sessionKey) === token
    currentUser(controller.signal).then(
      (user) => { if (isCurrent()) { setSession({ token, user }); setFailure(null) } },
      (error) => { if (isCurrent()) setFailure({ token, message: errorMessage(error) }) },
    )
    return () => controller.abort()
  }, [token, attempt])

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    let pending = false
    function refresh() {
      if (pending || localStorage.getItem(sessionKey) !== token) return
      pending = true
      currentUser(controller.signal)
        .then((user) => {
          if (!controller.signal.aborted && localStorage.getItem(sessionKey) === token) setSession({ token, user })
        })
        .catch(() => { /* The Axios interceptor clears an invalid session. */ })
        .finally(() => { pending = false })
    }
    window.addEventListener('focus', refresh)
    window.addEventListener('taskflow:refresh-account', refresh)
    return () => {
      controller.abort()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('taskflow:refresh-account', refresh)
    }
  }, [token])

  const user = token && session?.token === token ? session.user : null
  const error = token && failure?.token === token ? failure.message : null

  async function login(fields) {
    const next = await signIn(fields)
    localStorage.setItem(sessionKey, next.token)
    setSession(next)
    setFailure(null)
    setExpired(false)
    setToken(next.token)
  }

  function logout() {
    localStorage.removeItem(sessionKey)
    setSession(null)
    setFailure(null)
    setExpired(false)
    setToken(null)
  }

  function updateUser(user) {
    setSession({ token, user })
  }

  return <AuthContext.Provider value={{
    user, error, expired, loading: Boolean(token && !user && !error), login, logout, updateUser,
    retry: () => { setFailure(null); setAttempt((value) => value + 1) },
  }}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}
