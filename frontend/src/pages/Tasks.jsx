import { useCallback, useEffect, useRef, useState } from 'react'
import { CalendarDays, Columns3, Download, List, Plus, Trash2 } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useAction } from '../hooks/useAction.js'
import { useResource } from '../hooks/useResource.js'
import { deleteTask, exportTasks, getProjects, getTask, getTasks, getUsers, saveTask } from '../services/workspace.js'
import { canManage, ConfirmDialog, dateValue, Feedback, FilterSelect, formatDate, isOverdue, label, Modal, Notice, PageHeading, Pagination, priorities, SearchField, StatusBadge, taskStatuses } from '../components/UI.jsx'
import TaskAttachment from '../components/TaskAttachment.jsx'

async function getTaskOptions(signal) {
  const [projects, users] = await Promise.all([getProjects(signal), getUsers(signal)])
  return { projects, users }
}

function TaskForm({ task, initialProject, close, action, saved, requestDelete }) {
  const directory = useResource(getTaskOptions)
  const [projectId, setProjectId] = useState(task?.project ?? initialProject ?? '')
  const { projects, users } = directory.data ?? { projects: [], users: [] }
  const project = projects.find((item) => item._id === projectId)
  const assignees = users.filter((person) => person.isActive &&
    (project?.members.includes(person._id) || project?.manager === person._id))
  const { user } = useAuth()
  if (project?.manager === user._id && !assignees.some((person) => person._id === user._id)) assignees.push(user)

  function submit(event) {
    event.preventDefault()
    const input = Object.fromEntries(new FormData(event.currentTarget))
    const fields = { title: input.title.trim(), description: input.description.trim(), priority: input.priority, status: input.status }
    if (!fields.title) return action.setError('Enter a task title.')
    if (!task) fields.project = projectId
    if (input.assignedTo !== task?.assignedTo) fields.assignedTo = input.assignedTo
    if (input.deadline && input.deadline !== dateValue(task?.deadline)) fields.deadline = input.deadline
    action.run(() => saveTask(task?._id, fields), task ? 'Task updated.' : 'Task created.', saved)
  }

  return <Modal title={task ? 'Edit task' : 'New task'} close={close}>
    <Feedback {...directory} retry={directory.reload}>
      {directory.data && <form className="form-stack" onSubmit={submit}>
        <Notice error={action.error} />
        <label>Task title<input name="title" required maxLength={180} defaultValue={task?.title} /></label>
        <label>Description<textarea name="description" maxLength={5000} rows={3} defaultValue={task?.description} /></label>
        <div className="form-grid">
          <label>Project<select name="project" required disabled={Boolean(task)} value={project ? projectId : ''} onChange={(event) => setProjectId(event.target.value)}>
            <option value="">Select a project</option>{projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
          </select>{!projects.length && <small>Create a project before adding tasks.</small>}</label>
          <label>Assignee<select key={projectId} name="assignedTo" required disabled={!project} defaultValue={task?.assignedTo ?? ''}>
            <option value="">Select an assignee</option>
            {task && !assignees.some((person) => person._id === task.assignedTo) && <option value={task.assignedTo}>Current assignee</option>}
            {assignees.map((person) => <option key={person._id} value={person._id}>{person.name}</option>)}
          </select></label>
          <label>Priority<select name="priority" defaultValue={task?.priority ?? 'medium'}>{priorities.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
          <label>Status<select name="status" defaultValue={task?.status ?? 'pending'}>{taskStatuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
          <label>Deadline<input name="deadline" type="date" defaultValue={dateValue(task?.deadline)} required={Boolean(task?.deadline)} /></label>
        </div>
        <div className="form-actions">{requestDelete && <button type="button" className="button delete-link" onClick={requestDelete} disabled={action.busy}><Trash2 size={16} />Delete task</button>}<button type="button" className="button" onClick={close} disabled={action.busy}>Cancel</button>
          <button className="button primary" disabled={action.busy || !project}>{action.busy ? 'Saving…' : task ? 'Save changes' : 'Create task'}</button></div>
      </form>}
    </Feedback>
    {task && <TaskAttachment taskId={task._id} />}
  </Modal>
}

function TaskDetails({ id, close, canEdit, action, saved }) {
  const [confirm, setConfirm] = useState(false)
  const load = useCallback((signal) => getTask(id, signal), [id])
  const resource = useResource(load)
  const task = resource.data
  if (confirm && task) return <ConfirmDialog title="Delete task?" description={'Delete “' + task.title + '” permanently?'}
    close={() => { if (!action.busy) { action.reset(); setConfirm(false) } }} {...action}
    onConfirm={() => action.run(() => deleteTask(id), (result) => ['Task deleted.', result?.warning].filter(Boolean).join(' '), () => saved(true))} />
  if (task && canEdit) return <TaskForm task={task} close={close} action={action} saved={() => saved(false)}
    requestDelete={() => { action.reset(); setConfirm(true) }} />
  return <Modal title={task?.title ?? 'Task details'} close={close}>
    <Feedback {...resource} retry={resource.reload}>
      {task && <form className="form-stack" onSubmit={(event) => {
        event.preventDefault()
        const status = new FormData(event.currentTarget).get('status')
        action.run(() => saveTask(id, { status }), 'Task status updated.', () => saved(false))
      }}>
        <Notice error={action.error} />
        <p>{task.description || 'No description.'}</p>
        <div className="task-meta"><StatusBadge value={task.priority} /><span><CalendarDays size={16} />{formatDate(task.deadline)}</span></div>
        <label>Status<select name="status" defaultValue={task.status}>{taskStatuses.map((value) => <option key={value} value={value}>{label(value)}</option>)}</select></label>
        <div className="form-actions"><button className="button primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save status'}</button></div>
      </form>}
    </Feedback>
    {task && <TaskAttachment taskId={task._id} />}
  </Modal>
}

function TaskCard({ task, project, open }) {
  return <button className="task-card" onClick={() => open(task._id)}>
    <strong>{task.title}</strong><span>{project?.name || 'Project'}</span>
    <div><StatusBadge value={task.priority} /><span className={isOverdue(task) ? 'overdue' : ''}>{formatDate(task.deadline)}</span></div>
  </button>
}

export default function Tasks({ mine = false }) {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [view, setView] = useState('table')
  const projectResource = useResource(getProjects)
  const action = useAction()
  const exportAction = useAction()
  const exportRequest = useRef(null)
  useEffect(() => () => exportRequest.current?.abort(), [])
  const status = params.get('status') ?? ''
  const priority = params.get('priority') ?? ''
  const search = params.get('search') ?? ''
  const project = params.get('project') ?? ''
  const page = Math.max(Number(params.get('page')) || 1, 1)
  const [query, setQuery] = useState(search)
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search), 280)
    return () => clearTimeout(timer)
  }, [search])
  const load = useCallback((signal) => getTasks({ search: query.trim(), status, priority, project, page, limit: 12 }, { mine, signal }),
    [query, status, priority, project, page, mine])
  const resource = useResource(load)
  const projects = projectResource.data ?? []
  const tasks = resource.data?.tasks ?? []
  const canEdit = canManage(user)
  const taskId = params.get('task')

  function change(values, replace = false) {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      for (const [key, value] of Object.entries(values)) {
        if (value) next.set(key, value)
        else next.delete(key)
      }
      return next
    }, { replace })
  }

  function open(id) {
    action.reset()
    change({ task: id, new: '' }, true)
  }

  function close() {
    if (action.busy) return
    action.reset()
    change({ task: '', new: '' }, true)
  }

  function saved(deleted) {
    change({ task: '', new: '', page: deleted && tasks.length === 1 && page > 1 ? page - 1 : page }, true)
    resource.reload()
  }

  async function downloadCsv() {
    if (exportRequest.current) return
    const controller = new AbortController()
    exportRequest.current = controller
    const filters = { project, status, priority, search: search.trim(), assignedTo: mine ? user._id : '' }
    try {
      await exportAction.run(() => exportTasks(filters, controller.signal), 'CSV download started.')
    } finally {
      exportRequest.current = null
    }
  }

  return <>
    <PageHeading title={mine ? 'My Tasks' : 'Tasks'} subtitle={mine ? 'Manage your assignments and upcoming deadlines.' : 'Track, assign, and update work across your projects.'}>
      <button className="button" disabled={exportAction.busy} aria-busy={exportAction.busy} onClick={downloadCsv}>
        <Download size={17} /> {exportAction.busy ? 'Exporting…' : 'Export CSV'}
      </button>
      {canEdit && !mine && <button className="button primary" onClick={() => { action.reset(); change({ new: '1', task: '' }) }}><Plus size={17} /> New task</button>}
    </PageHeading>
    <Notice success={action.success} />
    <Notice error={exportAction.error} success={exportAction.success} />
    <div className="toolbar">
      <SearchField name="Search tasks" placeholder="Search tasks…" value={search} onChange={(value) => change({ search: value.slice(0, 120), page: '' }, true)} />
      <FilterSelect title="All statuses" value={status} options={taskStatuses} onChange={(value) => change({ status: value, page: '' })} />
      <FilterSelect title="All priorities" value={priority} options={priorities} onChange={(value) => change({ priority: value, page: '' })} />
      <select aria-label="Project filter" value={project} onChange={(event) => change({ project: event.target.value, page: '' })}>
        <option value="">All projects</option>{projects.map((item) => <option key={item._id} value={item._id}>{item.name}</option>)}
      </select>
      <div className="segmented" aria-label="Task layout">
        <button aria-pressed={view === 'table'} onClick={() => setView('table')}><List size={16} /> List</button>
        <button aria-pressed={view === 'board'} onClick={() => setView('board')}><Columns3 size={16} /> Board</button>
      </div>
    </div>
    <section className={view === 'table' ? 'panel' : ''} aria-label="Task results">
      <Feedback {...resource} retry={resource.reload} empty={!tasks.length && 'No tasks match this view.'}>
        {view === 'table' ? <div className="table-scroll"><table><thead><tr><th>Task</th><th>Project</th><th>Status</th><th>Priority</th><th>Deadline</th></tr></thead><tbody>
          {tasks.map((task) => <tr key={task._id}><td><button className="table-title" onClick={() => open(task._id)}>{task.title}</button></td>
            <td>{projects.find((item) => item._id === task.project)?.name ?? 'Project'}</td><td><StatusBadge value={task.status} /></td>
            <td><StatusBadge value={task.priority} /></td><td className={isOverdue(task) ? 'overdue' : ''}>{formatDate(task.deadline)}</td></tr>)}
        </tbody></table></div> : <div className="board">
          {taskStatuses.filter((stage) => !status || status === stage).map((stage) => {
            const group = tasks.filter((task) => task.status === stage)
            return <section className={'board-column board-' + stage} key={stage}>
              <h2>{label(stage)} <span>{group.length}</span></h2>
              {group.map((task) => <TaskCard key={task._id} task={task} project={projects.find((item) => item._id === task.project)} open={open} />)}
              {!group.length && <p>No tasks on this page.</p>}
            </section>
          })}
        </div>}
      </Feedback>
      {resource.data && <Pagination {...resource.data.pagination} onChange={(next) => change({ page: next })} />}
    </section>
    {canEdit && !mine && params.has('new') && !taskId && <TaskForm initialProject={project} close={close} action={action} saved={() => saved(false)} />}
    {taskId && <TaskDetails key={taskId} id={taskId} close={close} action={action} canEdit={canEdit} saved={saved} />}
  </>
}
