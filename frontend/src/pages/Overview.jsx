import { Activity, ArrowRight, CalendarDays, ChartNoAxesColumn, CircleCheck, Clock3, FolderKanban, Gauge, ListTodo, Plus, Timer } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useAuth } from '../context/AuthContext.jsx'
import { useResource } from '../hooks/useResource.js'
import { getOverview } from '../services/workspace.js'
import { canManage, Feedback, formatDate, isOverdue, label, PageHeading, Panel, priorities, projectStatuses, StatusBadge, taskStatuses } from '../components/UI.jsx'

const colors = ['#a9bff7', '#3569ed', '#24a77a', '#e19c47']
const chartData = (counts, values) => values.map((value, index) => ({
  name: label(value), count: counts[value] ?? 0, fill: colors[index],
}))

function Metrics({ metrics }) {
  const cards = [
    ['Total projects', metrics.totalProjects, FolderKanban, 'blue'],
    ['Active projects', metrics.activeProjects, Activity, 'indigo'],
    ['Total tasks', metrics.totalTasks, ListTodo, 'blue'],
    ['Pending tasks', metrics.pendingTasks, Timer, 'amber'],
    ['Completed tasks', metrics.completedTasks, CircleCheck, 'green'],
    ['Overdue tasks', metrics.overdueTasks, Clock3, 'red'],
  ]
  return <div className="metrics">{cards.map(([name, number, Icon, tone]) => <div className="metric" key={name}>
    <span className={'metric-icon ' + tone}><Icon size={19} /></span><span>{name}</span><strong>{number}</strong>
  </div>)}</div>
}

function StatusChart({ total, counts }) {
  const data = chartData(counts, taskStatuses)
  return <Panel title="Task status" subtitle="Current breakdown" className="chart-panel">
    <div className="donut">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart><Pie data={total ? data : [{ name: 'No tasks', count: 1, fill: '#edf1f7' }]} dataKey="count"
          nameKey="name" innerRadius={58} outerRadius={77} paddingAngle={total ? 3 : 0} stroke="none" isAnimationActive={false}>
          {(total ? data : [{ fill: '#edf1f7' }]).map(({ fill }, index) => <Cell key={index} fill={fill} />)}
        </Pie>{total > 0 && <Tooltip />}</PieChart>
      </ResponsiveContainer>
      <div className="donut-label"><strong>{total}</strong><span>Total tasks</span></div>
    </div>
    <div className="chart-legend">{data.map(({ name, count, fill }) => <div key={name}><i style={{ background: fill }} /><span>{name}</span><strong>{count}</strong></div>)}</div>
  </Panel>
}

function ActivityChart({ activity }) {
  const data = activity.map(({ month, tasks, projects }) => ({
    month: new Date(month + '-01T00:00:00Z').toLocaleDateString(undefined, { month: 'short', timeZone: 'UTC' }),
    Tasks: tasks, Projects: projects,
  }))
  return <Panel title="Workspace activity" subtitle="Projects and tasks created in the past six months"
    className="chart-panel" actions={<div className="chart-key"><span><i />Tasks</span><span><i />Projects</span></div>}>
    <div className="chart-frame">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e9edf4" strokeDasharray="4 4" />
          <XAxis dataKey="month" axisLine={false} tickLine={false} tickMargin={10} tick={{ fill: '#637087', fontSize: 12 }} />
          <YAxis width={32} allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#637087', fontSize: 12 }} domain={[0, (max) => Math.max(4, max)]} />
          <Tooltip />
          <Area dataKey="Tasks" type="monotone" stroke="#3569ed" fill="#3569ed" fillOpacity={0.12} strokeWidth={2.5} isAnimationActive={false} />
          <Area dataKey="Projects" type="monotone" stroke="#7295f7" fill="#7295f7" fillOpacity={0.08} strokeWidth={2} strokeDasharray="5 3" isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  </Panel>
}

function RecentTasks({ tasks, overdue = false }) {
  return <Panel title={overdue ? 'Overdue tasks' : 'Recent tasks'} subtitle={overdue ? 'Unfinished work past its deadline' : 'Latest tasks across your workspace'}
    actions={<Link className="text-link" to="/tasks">View tasks <ArrowRight size={15} /></Link>}>
    <Feedback empty={!tasks.length && (overdue ? 'No overdue tasks.' : 'No tasks yet.')}>
      <div className="table-scroll"><table><thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Deadline</th></tr></thead>
        <tbody>{tasks.slice(0, 5).map((task) => <tr key={task._id}>
          <td><Link className="table-title" to={'/tasks?task=' + task._id}>{task.title}</Link><small>{task.projectName ?? 'Project'}</small></td>
          <td><StatusBadge value={task.status} /></td><td><StatusBadge value={task.priority} /></td>
          <td className={isOverdue(task) ? 'overdue' : ''}>{formatDate(task.deadline)}</td>
        </tr>)}</tbody>
      </table></div>
    </Feedback>
  </Panel>
}

function RecentProjects({ projects }) {
  return <Panel title="Recent projects" subtitle="Latest projects in your workspace"
    actions={<Link className="text-link" to="/projects">View projects <ArrowRight size={15} /></Link>}>
    <Feedback empty={!projects.length && 'No projects yet.'}>
      <div className="recent-projects">{projects.slice(0, 4).map((project) => <Link key={project._id} to={'/projects/' + project._id}>
        <span className="metric-icon blue"><FolderKanban size={18} /></span><span><strong>{project.name}</strong><small>Due {formatDate(project.deadline)}</small></span><StatusBadge value={project.status} />
      </Link>)}</div>
    </Feedback>
  </Panel>
}

export function Dashboard() {
  const { user } = useAuth()
  const resource = useResource(getOverview)
  return <>
    <PageHeading title="Dashboard" subtitle={'Welcome back, ' + user.name.split(/\s+/)[0] + '.'}>
      <span className="date-chip"><CalendarDays size={16} />{formatDate(new Date())}</span>
      {canManage(user) && <Link className="button primary" to="/projects?new=1"><Plus size={17} /> New project</Link>}
    </PageHeading>
    <Feedback {...resource} retry={resource.reload}>
      {resource.data && <>
        <Metrics metrics={resource.data.metrics} />
        <div className="dashboard-grid"><ActivityChart activity={resource.data.activity} /><StatusChart total={resource.data.metrics.totalTasks} counts={resource.data.taskStatuses} /></div>
        <div className="dashboard-grid"><RecentTasks tasks={resource.data.recentTasks} /><RecentProjects projects={resource.data.projectProgress} /></div>
      </>}
    </Feedback>
  </>
}

function Distribution({ title, subtitle, data, color }) {
  return <Panel title={title} subtitle={subtitle}>
    <div className="chart-frame">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e9edf4" strokeDasharray="4 4" /><XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#637087' }} />
          <YAxis width={32} allowDecimals={false} axisLine={false} tickLine={false} domain={[0, (max) => Math.max(4, max)]} />
          <Tooltip /><Bar dataKey="count" name="Total" fill={color} radius={[5, 5, 0, 0]} maxBarSize={44} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  </Panel>
}

function ProjectProgress({ projects }) {
  const { user } = useAuth()
  return <Panel title="Project progress" subtitle={user.role === 'employee' ? 'Your task completion across up to 12 recent projects' : 'Tasks and completion across up to 12 recent projects'}>
    <Feedback empty={!projects.length && 'No projects yet.'}>
      <div className="table-scroll"><table>
        <thead><tr><th>Project</th><th>Tasks</th><th>Completed</th><th>Progress</th></tr></thead>
        <tbody>{projects.map((project) => <tr key={project._id}>
          <td><Link className="table-title" to={'/projects/' + project._id}>{project.name}</Link></td>
          <td>{project.total}</td><td>{project.completed}</td>
          <td><progress className="mr-2 w-16 align-middle accent-blue-600" aria-label={project.name + ' completion'} value={project.percent} max={100} />{project.percent}%</td>
        </tr>)}</tbody>
      </table></div>
    </Feedback>
  </Panel>
}

function EmployeeWorkload({ workload }) {
  const { user } = useAuth()
  return <Panel title={user.role === 'employee' ? 'My workload' : 'Employee workload'}
    subtitle={user.role === 'employee' ? 'Tasks assigned to you' : 'Up to 20 employees ranked by assigned tasks'}>
    <Feedback empty={!workload.length && 'No assigned tasks to show.'}>
      <div className="table-scroll"><table>
        <thead><tr><th>Employee</th><th>Assigned</th><th>Completed</th><th>Open</th></tr></thead>
        <tbody>{workload.map((employee) => <tr key={employee._id}>
          <td className="table-title">{employee.name}</td><td>{employee.total}</td>
          <td>{employee.completed}</td><td>{employee.total - employee.completed}</td>
        </tr>)}</tbody>
      </table></div>
    </Feedback>
  </Panel>
}

export function Reports() {
  const resource = useResource(getOverview)
  const report = resource.data
  return <>
    <PageHeading title="Reports" subtitle="Track project health, task completion, and approaching risks." />
    <Feedback {...resource} retry={resource.reload}>
      {report && <>
        <Metrics metrics={report.metrics} />
        <div className="report-rate"><span className="metric-icon blue"><Gauge size={20} /></span><span><strong>{report.metrics.completionPercent}% completion rate</strong><small>{report.metrics.completedTasks} of {report.metrics.totalTasks} tasks completed</small></span><ChartNoAxesColumn size={19} /></div>
        <div className="report-grid">
          <Distribution title="Projects by status" subtitle="Current project portfolio" data={chartData(report.projectStatuses, projectStatuses)} color="#3569ed" />
          <Distribution title="Tasks by priority" subtitle="Priority distribution across all visible tasks" data={chartData(report.priorities, priorities)} color="#547aee" />
        </div>
        <div className="report-grid">
          <ProjectProgress projects={report.projectProgress} />
          <EmployeeWorkload workload={report.workload} />
        </div>
        <div className="dashboard-grid"><RecentTasks tasks={report.overdueTasks} overdue /><StatusChart total={report.metrics.totalTasks} counts={report.taskStatuses} /></div>
      </>}
    </Feedback>
  </>
}
