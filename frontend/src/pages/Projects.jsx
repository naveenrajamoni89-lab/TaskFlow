import { useCallback, useState } from 'react'
import { ArrowLeft, ArrowUpRight, CalendarDays, FolderKanban, Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { useAction } from '../hooks/useAction.js'
import { useResource } from '../hooks/useResource.js'
import { deleteProject, getAllTasks, getProject, getProjects, getUsers, saveProject } from '../services/workspace.js'
import { Avatar, canManage, ConfirmDialog, dateValue, Feedback, FilterSelect, formatDate, label, Modal, Notice, PageHeading, Panel, projectStatuses, SearchField, StatusBadge } from '../components/UI.jsx'

function ProjectForm({ project, close, saved, action }) {
  const { user } = useAuth()
  const directory = useResource(getUsers)
  const members = directory.data?.filter((person) => person.role === 'employee' && (person.isActive || project?.members.includes(person._id))) ?? []
  const otherMembers = project?.memberProfiles?.filter((person) => !members.some((member) => member._id === person._id)) ?? []
  const managers = directory.data?.filter((person) => person.role === 'manager' && person.isActive) ?? []

  function submit(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const fields = { name: form.get('name').trim(), description: form.get('description').trim(), status: form.get('status') }
    if (!fields.name) return action.setError('Enter a project name.')
    const chosen = form.getAll('members')
    if (!project || chosen.length !== project.members.length || chosen.some((member) => !project.members.includes(member))) fields.members = chosen
    const manager = form.get('manager')
    if (manager && manager !== project?.manager) fields.manager = manager
    for (const key of ['startDate', 'deadline']) {
      const date = form.get(key)
      if (date && date !== dateValue(project?.[key])) fields[key] = date
    }
    if (form.get('startDate') && form.get('deadline') && form.get('deadline') < form.get('startDate')) return action.setError('Deadline must be on or after the start date.')
    action.run(() => saveProject(project?._id, fields), project ? 'Project updated.' : 'Project created.', saved)
  }

  return <Modal title={project ? 'Edit project' : 'New project'} close={close}>
    <Feedback {...directory} retry={directory.reload}>
      {directory.data && <form className="form-stack" onSubmit={submit}>
        <Notice error={action.error} />
        <label>Project name<input name="name" required maxLength={150} defaultValue={project?.name} /></label>
        <label>Description<textarea name="description" rows={3} maxLength={5000} defaultValue={project?.description} /></label>
        <div className="form-grid">
          <label>Status<select name="status" defaultValue={project?.status ?? 'planning'}>{projectStatuses.map((status) => <option key={status} value={status}>{label(status)}</option>)}</select></label>
          {user.role === 'admin' && <label>Manager<select name="manager" required defaultValue={project?.manager ?? ''}>
            <option value="">Select a manager</option>{managers.map((manager) => <option key={manager._id} value={manager._id}>{manager.name}</option>)}
          </select>{!managers.length && <small>Assign the manager role to an active user on the Team page first.</small>}</label>}
          <label>Start date<input name="startDate" type="date" defaultValue={dateValue(project?.startDate)} required={Boolean(project?.startDate)} /></label>
          <label>Deadline<input name="deadline" type="date" defaultValue={dateValue(project?.deadline)} required={Boolean(project?.deadline)} /></label>
        </div>
        <fieldset><legend>Project members</legend>
          <div className="member-options">{[...members, ...otherMembers].map((person) => <label key={person._id}><input type="checkbox" name="members" value={person._id} defaultChecked={project?.members.includes(person._id)} />{person.name}{!person.isActive && ' (inactive)'}</label>)}
            {!members.length && !otherMembers.length && <small>No employees are available to assign.</small>}</div>
        </fieldset>
        <div className="form-actions"><button type="button" className="button" disabled={action.busy} onClick={close}>Cancel</button><button className="button primary" disabled={action.busy}>{action.busy ? 'Saving…' : project ? 'Save changes' : 'Create project'}</button></div>
      </form>}
    </Feedback>
  </Modal>
}

function ProjectCard({ project }) {
  return <Link className="project-card panel" to={'/projects/' + project._id}>
    <div className="project-card-top"><span className="metric-icon blue"><FolderKanban size={21} /></span><StatusBadge value={project.status} /></div>
    <h2>{project.name}</h2><p>{project.description || 'No description'}</p>
    <div className="project-card-foot"><span><UsersRound size={16} />{project.members.length} {project.members.length === 1 ? 'member' : 'members'}</span><span><CalendarDays size={16} />{formatDate(project.deadline)}</span><ArrowUpRight size={16} /></div>
  </Link>
}

export function Projects() {
  const { user } = useAuth()
  const location = useLocation()
  const resource = useResource(getProjects)
  const action = useAction()
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const canEdit = canManage(user)
  const filtered = resource.data?.filter((project) =>
    (!status || project.status === status) &&
    [project.name, project.description].some((value) => value?.toLowerCase().includes(search.trim().toLowerCase()))) ?? []

  function close() {
    if (action.busy) return
    setParams({}, { replace: true })
    action.reset()
  }

  return <>
    <PageHeading title="Projects" subtitle="Plan work, set deadlines, and manage project teams.">
      {canEdit && <button className="button primary" onClick={() => { action.reset(); setParams({ new: '1' }) }}><Plus size={17} /> New project</button>}
    </PageHeading>
    <Notice success={action.success || location.state?.success} />
    <div className="toolbar"><SearchField value={search} onChange={setSearch} name="Search projects" placeholder="Search projects…" />
      <FilterSelect title="All statuses" value={status} onChange={setStatus} options={projectStatuses} /></div>
    <Feedback {...resource} retry={resource.reload} empty={!filtered.length && (search || status ? 'No projects match these filters.' : 'No projects yet.')}>
      <div className="project-grid">{filtered.map((project) => <ProjectCard key={project._id} project={project} />)}</div>
    </Feedback>
    {canEdit && params.has('new') && <ProjectForm close={close} action={action} saved={() => { setParams({}, { replace: true }); resource.reload() }} />}
  </>
}

export function ProjectDetails() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [dialog, setDialog] = useState('')
  const action = useAction()
  const load = useCallback(async (signal) => {
    const [project, tasks] = await Promise.all([getProject(id, signal), getAllTasks({ project: id }, { signal })])
    return { project, tasks }
  }, [id])
  const resource = useResource(load)
  const { project, tasks } = resource.data ?? {}
  const completed = tasks?.filter((task) => task.status === 'completed').length ?? 0
  const percent = tasks?.length ? Math.round(completed / tasks.length * 100) : 0
  const canEdit = canManage(user)

  function close() {
    if (action.busy) return
    setDialog('')
    action.reset()
  }

  return <>
    <Link to="/projects" className="text-link back-link"><ArrowLeft size={16} /> Projects</Link>
    <Feedback {...resource} retry={resource.reload}>
      {project && <>
        <PageHeading title={project.name} subtitle={project.description || 'Project details'}>
          <StatusBadge value={project.status} />
          {canEdit && <><button className="button" onClick={() => { action.reset(); setDialog('edit') }}><Pencil size={16} /> Edit project</button>
            <button className="icon-button" aria-label="Delete project" onClick={() => { action.reset(); setDialog('delete') }}><Trash2 size={17} /></button></>}
        </PageHeading>
        <Notice success={action.success} />
        <div className="dashboard-grid detail-grid">
          <Panel title="Project progress" subtitle={user.role === 'employee' ? 'Based on tasks assigned to you' : 'Completion across project tasks'}>
            <div className="project-progress"><strong>{percent}%</strong><progress value={percent} max="100" aria-label="Project completion" /><span>{completed} of {tasks.length} tasks completed</span></div>
            <dl className="details-list"><div><dt>Start date</dt><dd>{formatDate(project.startDate)}</dd></div><div><dt>Deadline</dt><dd>{formatDate(project.deadline)}</dd></div></dl>
          </Panel>
          <Panel title="Project team" subtitle={project.members.length + ' assigned members'}>
            <div className="team-list">
              {project.managerProfile && <div><Avatar name={project.managerProfile.name} /><span><strong>{project.managerProfile.name}</strong><small>Project manager</small></span></div>}
              {project.memberProfiles?.map((person) => <div key={person._id}><Avatar name={person.name} /><span><strong>{person.name}</strong><small>Project member</small></span></div>)}
              {!project.managerProfile && !project.memberProfiles?.length && <p>Team details unavailable.</p>}
            </div>
          </Panel>
        </div>
        <Panel title="Associated tasks" subtitle={tasks.length + ' visible tasks'} actions={canEdit &&
          <Link className="button primary" to={'/tasks?new=1&project=' + id}><Plus size={16} /> New task</Link>}>
          <Feedback empty={!tasks.length && 'No associated tasks are visible yet.'}>
            <div className="table-scroll"><table><thead><tr><th>Task</th><th>Status</th><th>Priority</th><th>Deadline</th></tr></thead>
              <tbody>{tasks.map((task) => <tr key={task._id}><td><Link className="table-title" to={'/tasks?task=' + task._id}>{task.title}</Link></td><td><StatusBadge value={task.status} /></td><td><StatusBadge value={task.priority} /></td><td>{formatDate(task.deadline)}</td></tr>)}</tbody>
            </table></div>
          </Feedback>
        </Panel>
        {dialog === 'edit' && <ProjectForm project={project} action={action} close={close} saved={() => { setDialog(''); resource.reload() }} />}
        {dialog === 'delete' && <ConfirmDialog title="Delete project?" description={'Delete “' + project.name + '”? Remove its tasks first.'} close={close} {...action}
          onConfirm={() => action.run(() => deleteProject(id), 'Project deleted.', () => navigate('/projects', { replace: true, state: { success: 'Project deleted.' } }))} />}
      </>}
    </Feedback>
  </>
}
