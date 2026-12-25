import { useCallback, useState } from 'react'
import { ArrowUpRight, Mail, Pencil, Shield, UserRound, UsersRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext.jsx'
import { useAction } from '../hooks/useAction.js'
import { useResource } from '../hooks/useResource.js'
import { deactivateUser, getUser, getUsers, saveUser } from '../services/workspace.js'
import { Avatar, ConfirmDialog, Feedback, formatDate, label, Modal, Notice, PageHeading, Panel, roles, SearchField, StatusBadge } from '../components/UI.jsx'

function AccountFields({ person, allowRole, action, onSave, close }) {
  return <form className="form-stack" onSubmit={(event) => {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    fields.name = fields.name.trim()
    if (!fields.name) return action.setError('Enter a name.')
    action.run(() => saveUser(person._id, fields), 'Account updated.', onSave)
  }}>
    <Notice error={action.error} />
    <label>Full name<input name="name" maxLength={100} required defaultValue={person.name} /></label>
    <label>Email address<input type="email" name="email" maxLength={254} required defaultValue={person.email} /></label>
    {allowRole && <label>Role<select name="role" defaultValue={person.role}>{roles.map((role) => <option key={role} value={role}>{label(role)}</option>)}</select></label>}
    <div className="form-actions"><button className="button" type="button" disabled={action.busy} onClick={close}>Cancel</button>
      <button className="button primary" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save changes'}</button></div>
  </form>
}

function PersonDetails({ person }) {
  return <>
    <div className="person-overview"><Avatar name={person.name} size="large" /><div><h3>{person.name}</h3><p>{person.email}</p></div><StatusBadge value={person.isActive ? 'active' : 'inactive'} /></div>
    <dl className="details-list">
      <div><dt><Shield size={16} />Role</dt><dd>{label(person.role)}</dd></div>
      <div><dt><UserRound size={16} />Joined</dt><dd>{formatDate(person.createdAt)}</dd></div>
    </dl>
  </>
}

function PersonDialog({ id, close, saved, action }) {
  const { user, updateUser } = useAuth()
  const [mode, setMode] = useState('view')
  const load = useCallback((signal) => getUser(id, signal), [id])
  const resource = useResource(load)
  const person = resource.data
  const admin = user.role === 'admin'
  const self = id === user._id

  function finish(updated) {
    if (updated && self) updateUser(updated)
    saved()
  }

  if (person && mode === 'deactivate') return <ConfirmDialog title="Deactivate account?" action="Deactivate"
    description={person.name + ' will lose access immediately. An admin can reactivate this account.'} {...action}
    close={() => { if (!action.busy) { action.reset(); setMode('view') } }}
    onConfirm={() => action.run(() => deactivateUser(id), 'Account deactivated.', () => finish())} />

  if (person && mode === 'edit') return <Modal title="Edit account" close={close}>
    <AccountFields person={person} allowRole={!self} action={action} onSave={finish} close={close} />
  </Modal>

  return <Modal title="User details" close={close}>
    <Feedback {...resource} retry={resource.reload}>
      {person && <>
        <Notice error={action.error} />
        <PersonDetails person={person} />
        {admin && <div className="form-actions">
          {!self && (person.isActive
            ? <button className="button delete-link" onClick={() => setMode('deactivate')}>Deactivate</button>
            : <button className="button" disabled={action.busy} onClick={() => action.run(() => saveUser(id, { isActive: true }), 'Account activated.', finish)}>Activate</button>)}
          <button className="button primary" onClick={() => { action.reset(); setMode('edit') }}><Pencil size={16} /> Edit account</button>
        </div>}
      </>}
    </Feedback>
  </Modal>
}

export function Team() {
  const resource = useResource(getUsers)
  const action = useAction()
  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState(null)
  const people = resource.data?.filter((person) => [person.name, person.email, person.role]
    .some((field) => field.toLowerCase().includes(search.trim().toLowerCase()))) ?? []
  return <>
    <PageHeading title="Team" subtitle="Browse your team and review workspace access." />
    <Notice success={action.success} />
    <div className="toolbar"><SearchField value={search} onChange={setSearch} name="Search team" placeholder="Search team…" /></div>
    <Feedback {...resource} retry={resource.reload} empty={!people.length && 'No team members match this view.'}>
      <div className="project-grid">{people.map((person) => <button className="person-card panel" key={person._id}
        onClick={() => { action.reset(); setSelected(person._id) }}>
        <div><Avatar name={person.name} size="large" /><StatusBadge value={person.isActive ? 'active' : 'inactive'} /></div>
        <h2>{person.name}</h2><p><Mail size={15} />{person.email}</p>
        <footer><span><UsersRound size={16} />{label(person.role)}</span><ArrowUpRight size={17} /></footer>
      </button>)}</div>
    </Feedback>
    {selected && <PersonDialog id={selected} action={action}
      close={() => { if (!action.busy) { action.reset(); setSelected(null) } }}
      saved={() => { setSelected(null); resource.reload() }} />}
  </>
}

export function Profile() {
  const { user, updateUser } = useAuth()
  const action = useAction()
  const [editing, setEditing] = useState(false)
  const close = () => { if (!action.busy) { action.reset(); setEditing(false) } }
  return <>
    <PageHeading title="Profile" subtitle="Review your account information and workspace role." />
    <Notice success={action.success} />
    <Panel title="Personal information" className="profile-panel" actions={user.role === 'admin' &&
      <button className="button" onClick={() => { action.reset(); setEditing(true) }}><Pencil size={16} /> Edit profile</button>}>
      <PersonDetails person={user} />
    </Panel>
    {editing && <Modal title="Edit profile" close={close}><AccountFields person={user} action={action}
      onSave={(updated) => { updateUser(updated); setEditing(false) }} close={close} /></Modal>}
  </>
}
