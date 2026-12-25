import { Suspense, useState } from 'react'
import { ArrowRight, Bell, ChartNoAxesColumn, ChevronDown, ChevronRight, ClipboardCheck, FolderKanban, LayoutDashboard, ListTodo, LogOut, Menu, Search, UserRound, UsersRound, X } from 'lucide-react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useResource } from '../hooks/useResource.js'
import { getAllTasks } from '../services/workspace.js'
import { Avatar, Brand, Feedback, formatDate, isOverdue } from '../components/UI.jsx'

const navigation = [
  ['Dashboard', '/dashboard', LayoutDashboard],
  ['Projects', '/projects', FolderKanban],
  ['Tasks', '/tasks', ListTodo],
  ['My Tasks', '/my-tasks', ClipboardCheck],
  ['Team', '/team', UsersRound],
  ['Reports', '/reports', ChartNoAxesColumn],
]

function loadNotifications(signal) {
  return getAllTasks({}, { mine: true, signal })
}

function Notifications({ close }) {
  const resource = useResource(loadNotifications)
  const overdue = resource.data?.filter(isOverdue) ?? []
  return <div className="popover notifications">
    <div className="popover-title">Notifications <button className="icon-button" aria-label="Close notifications" onClick={close}><X size={16} /></button></div>
    <Feedback {...resource} retry={resource.reload} empty={!overdue.length && 'No overdue assignments.'}>
      {overdue.slice(0, 5).map((task) => <Link key={task._id} onClick={close} to={'/my-tasks?task=' + task._id}>
        <span><strong>{task.title}</strong><small>Overdue · {formatDate(task.deadline)}</small></span><ArrowRight size={15} />
      </Link>)}
      {overdue.length > 5 && <Link to="/my-tasks" onClick={close}>View all assignments <ArrowRight size={15} /></Link>}
    </Feedback>
  </div>
}

export default function DashboardLayout() {
  const { user, logout } = useAuth()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const [popover, setPopover] = useState('')
  const [search, setSearch] = useState('')
  const current = navigation.find(([, path]) => pathname.startsWith(path))?.[0] ?? 'Profile'
  const items = navigation.filter(([name]) => name !== 'Team' || user.role !== 'employee')

  function searchTasks(event) {
    event.preventDefault()
    const query = search.trim()
    navigate(query ? '/tasks?' + new URLSearchParams({ search: query }) : '/tasks')
    setPopover('')
  }

  function signOut() {
    logout()
    navigate('/login', { replace: true })
  }

  return <div className="workspace" onKeyDown={(event) => { if (event.key === 'Escape') { setPopover(''); setMenu(false) } }}>
    {menu && <button className="sidebar-overlay" onClick={() => setMenu(false)} aria-label="Close navigation" />}
    <aside className={'sidebar' + (menu ? ' sidebar-open' : '')}>
      <Link className="brand-link" to="/dashboard" onClick={() => setMenu(false)}><Brand /></Link>
      <nav aria-label="Main navigation" className="sidebar-nav">
        <div className="nav-label">WORKSPACE</div>
        {items.map(([name, path, Icon]) => <NavLink key={path} to={path} onClick={() => { setMenu(false); setPopover('') }}><Icon size={18} />{name}</NavLink>)}
        <div className="nav-label account-label">ACCOUNT</div>
        <NavLink to="/profile" onClick={() => setMenu(false)}><UserRound size={18} />Profile</NavLink>
        <button onClick={signOut}><LogOut size={18} />Logout</button>
      </nav>
      <Link className="sidebar-user" to="/profile" onClick={() => setMenu(false)}><Avatar name={user.name} /><span><strong>{user.name}</strong><small>{user.role}</small></span><ChevronRight size={16} /></Link>
    </aside>
    <div className="workspace-body">
      <header className="topbar">
        <div className="breadcrumb"><button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={21} /></button><span className="breadcrumb-root">Workspace</span><ChevronRight size={14} className="breadcrumb-root" /><strong>{current}</strong></div>
        <div className="top-actions">
          <form className="top-search" onSubmit={searchTasks}><Search size={16} /><input type="search" aria-label="Search all tasks" placeholder="Search tasks…" maxLength={120} value={search} onChange={(event) => setSearch(event.target.value)} /><button aria-label="Submit task search" type="submit"><ArrowRight size={15} /></button></form>
          <div className="popover-anchor"><button className="icon-button top-icon" aria-label="Notifications" aria-expanded={popover === 'notifications'} onClick={() => setPopover(popover === 'notifications' ? '' : 'notifications')}><Bell size={19} /></button>
            {popover === 'notifications' && <Notifications close={() => setPopover('')} />}</div>
          <div className="popover-anchor"><button className="profile-trigger" aria-label="Profile menu" aria-expanded={popover === 'profile'} onClick={() => setPopover(popover === 'profile' ? '' : 'profile')}><Avatar name={user.name} /><ChevronDown size={15} /></button>
            {popover === 'profile' && <div className="popover"><div className="popover-title">{user.name}</div><Link to="/profile" onClick={() => setPopover('')}><UserRound size={16} /> View profile</Link><button onClick={signOut}><LogOut size={16} /> Sign out</button></div>}</div>
        </div>
      </header>
      <main className="workspace-main" id="main-content"><Suspense fallback={<Feedback loading />}><Outlet /></Suspense></main>
    </div>
  </div>
}
