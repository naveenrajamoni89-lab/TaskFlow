import { useState } from 'react'
import { ArrowRight, Check, Eye, EyeOff, FolderKanban, Layers3, ListTodo } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { Brand, Notice } from '../components/UI.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { apiUnavailable, errorMessage } from '../services/api.js'
import { register } from '../services/workspace.js'

export default function AuthPage({ registering = false }) {
  const auth = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (auth.user) return <Navigate to="/dashboard" replace />

  async function submit(event) {
    event.preventDefault()
    if (apiUnavailable) return
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    if (registering && !fields.name.trim()) return setError('Enter your name.')
    if (new TextEncoder().encode(fields.password).length > 72) return setError('Password must be at most 72 bytes.')
    setBusy(true)
    setError('')
    try {
      if (registering) {
        await register({ ...fields, name: fields.name.trim() })
        navigate('/login', { replace: true, state: { registered: true, email: fields.email } })
      } else {
        await auth.login(fields)
      }
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }

  return <main className="auth-shell">
    <div className="auth-main">
      <header><Brand /></header>
      <div className="auth-form-wrap">
        <h1>{registering ? 'Create your account' : 'Welcome back'}</h1>
        <p>{registering ? 'Join TaskFlow to see and manage your assigned work.' : 'Sign in to your TaskFlow workspace.'}</p>
        <form className="form-stack" onSubmit={submit}>
          <Notice error={apiUnavailable ? 'Sign-in and registration are unavailable until the hosted API is configured.' : error || (auth.expired && !registering ? 'Your session ended. Sign in again to continue.' : '')}
            success={location.state?.registered ? 'Account created. You can now sign in.' : ''} />
          {registering && <label>Full name<input name="name" autoComplete="name" maxLength={100} required placeholder="Your name" /></label>}
          <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required defaultValue={location.state?.email} placeholder="you@example.com" /></label>
          <label>Password<span className="password-field"><input name="password" type={showPassword ? 'text' : 'password'} minLength={8} required
            autoComplete={registering ? 'new-password' : 'current-password'} placeholder={registering ? 'At least 8 characters' : 'Enter your password'} />
            <button type="button" className="icon-button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></label>
          <button className="button primary auth-submit" disabled={busy || apiUnavailable}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}<ArrowRight size={17} /></button>
        </form>
        <p className="auth-switch">{registering ? 'Already have an account?' : 'New to TaskFlow?'} <Link to={registering ? '/login' : '/register'}>{registering ? 'Sign in' : 'Create an account'}</Link></p>
      </div>
    </div>
    <aside className="auth-feature">
      <div className="auth-copy"><Layers3 size={27} /><h2>Keep projects<br />moving forward.</h2><p>Plan projects, assign work, and track what your team delivers in one workspace.</p></div>
      <div className="auth-art" aria-hidden="true">
        <div className="art-card art-project"><FolderKanban size={28} /><i /><i /></div>
        <div className="art-card art-task"><ListTodo size={26} /><i /><i /></div>
        <div className="art-check"><Check size={30} /></div>
      </div>
    </aside>
  </main>
}
