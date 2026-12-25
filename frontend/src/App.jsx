import { lazy } from 'react'
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import DashboardLayout from './layouts/DashboardLayout.jsx'
import AuthPage from './pages/AuthPage.jsx'

const Dashboard = lazy(() => import('./pages/Overview.jsx').then(({ Dashboard }) => ({ default: Dashboard })))
const Reports = lazy(() => import('./pages/Overview.jsx').then(({ Reports }) => ({ default: Reports })))
const Projects = lazy(() => import('./pages/Projects.jsx').then(({ Projects }) => ({ default: Projects })))
const ProjectDetails = lazy(() => import('./pages/Projects.jsx').then(({ ProjectDetails }) => ({ default: ProjectDetails })))
const Tasks = lazy(() => import('./pages/Tasks.jsx'))
const Team = lazy(() => import('./pages/People.jsx').then(({ Team }) => ({ default: Team })))
const Profile = lazy(() => import('./pages/People.jsx').then(({ Profile }) => ({ default: Profile })))

export default function App() {
  const Router = import.meta.env.MODE === 'pages' ? HashRouter : BrowserRouter
  return <Router><AuthProvider><Routes>
    <Route path="/login" element={<AuthPage key="login" />} />
    <Route path="/register" element={<AuthPage key="register" registering />} />
    <Route element={<ProtectedRoute />}>
      <Route element={<DashboardLayout />}>
        <Route index element={<Navigate replace to="/dashboard" />} />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetails />} />
        <Route path="/tasks" element={<Tasks key="tasks" />} />
        <Route path="/my-tasks" element={<Tasks key="mine" mine />} />
        <Route path="/reports" element={<Reports />} />
        <Route path="/profile" element={<Profile />} />
        <Route element={<ProtectedRoute roles={['admin', 'manager']} />}>
          <Route path="/team" element={<Team />} />
        </Route>
      </Route>
    </Route>
    <Route path="*" element={<Navigate replace to="/" />} />
  </Routes></AuthProvider></Router>
}
