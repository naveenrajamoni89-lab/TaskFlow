import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { Feedback } from './UI.jsx'

export default function ProtectedRoute({ roles }) {
  const auth = useAuth()
  if (auth.loading || auth.error) return <div className="session-state">
    <Feedback loading={auth.loading} error={auth.error} retry={auth.retry} />
    {auth.error && <button className="button" onClick={auth.logout}>Back to sign in</button>}
  </div>
  if (!auth.user) return <Navigate replace to="/login" />
  if (roles && !roles.includes(auth.user.role)) return <Navigate replace to="/dashboard" />
  return <Outlet />
}
