import { useEffect, useId, useRef } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, CircleCheck, Inbox, Layers3, LoaderCircle, Search, X } from 'lucide-react'

export const taskStatuses = ['pending', 'in-progress', 'completed']
export const projectStatuses = ['planning', 'active', 'completed', 'on-hold']
export const priorities = ['low', 'medium', 'high']
export const roles = ['admin', 'manager', 'employee']
export const label = (value) => ({ 'in-progress': 'In progress', 'on-hold': 'On hold', admin: 'Admin' }[value] ??
  (value ? value[0].toUpperCase() + value.slice(1) : '—'))
export const formatDate = (value) => value ? new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(value)) : '—'
export const dateValue = (value) => value?.slice(0, 10) ?? ''
export const isOverdue = (task) => Boolean(task.deadline && task.status !== 'completed' &&
  dateValue(task.deadline) < new Date().toISOString().slice(0, 10))
export const canManage = (user) => user.role !== 'employee'

export function Brand() {
  return <div className="brand"><span className="brand-mark"><Layers3 size={20} /></span><span>TaskFlow</span></div>
}

export function Avatar({ name, size = '' }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()
  return <span className={'avatar ' + size} aria-hidden="true">{initials}</span>
}

export function StatusBadge({ value }) {
  return <span className={'badge badge-' + value}><i />{label(value)}</span>
}

export function PageHeading({ title, subtitle, children }) {
  return <div className="page-heading"><div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{children && <div className="heading-actions">{children}</div>}</div>
}

export function Panel({ title, subtitle, actions, className = '', children }) {
  return <section className={'panel ' + className}>
    <div className="panel-head"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>{actions}</div>
    {children}
  </section>
}

export function Feedback({ loading, error, retry, empty, children }) {
  if (loading) return <div className="feedback" role="status"><LoaderCircle className="spinner" size={22} /> Loading…</div>
  if (error) return <div className="feedback" role="alert"><AlertCircle size={23} /><span>{error}</span>{retry && <button className="button" onClick={retry}>Retry</button>}</div>
  if (empty) return <div className="feedback"><span className="empty-icon"><Inbox size={22} /></span><span>{empty}</span></div>
  return children
}

export function Notice({ error, success }) {
  if (error) return <div className="notice error" role="alert"><AlertCircle size={17} />{error}</div>
  if (success) return <div className="notice success" role="status"><CircleCheck size={17} />{success}</div>
  return null
}

export function Modal({ title, close, children }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <dialog ref={ref} className="modal" aria-labelledby={id} onCancel={(event) => { event.preventDefault(); close() }}>
    <div className="modal-head"><h2 id={id}>{title}</h2><button className="icon-button" type="button" aria-label="Close dialog" onClick={close}><X size={19} /></button></div>
    {children}
  </dialog>
}

export function ConfirmDialog({ title, description, onConfirm, close, busy, error, action = 'Delete' }) {
  return <Modal title={title} close={close}>
    <p className="modal-copy">{description}</p><Notice error={error} />
    <div className="form-actions"><button className="button" onClick={close} disabled={busy}>Cancel</button>
      <button className="button danger" onClick={onConfirm} disabled={busy}>{busy ? 'Working…' : action}</button></div>
  </Modal>
}

export function SearchField({ value, onChange, placeholder = 'Search…', name = 'Search' }) {
  return <label className="search-field"><Search size={17} /><input type="search" aria-label={name} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} /></label>
}

export function FilterSelect({ title, value, onChange, options }) {
  return <select aria-label={title} value={value} onChange={(event) => onChange(event.target.value)}>
    <option value="">{title}</option>{options.map((option) => <option key={option} value={option}>{label(option)}</option>)}
  </select>
}

export function Pagination({ page, pages, total, onChange }) {
  if (!total) return null
  return <div className="pagination"><span>{total} {total === 1 ? 'result' : 'results'}</span><div>
    <button className="icon-button" aria-label="Previous page" disabled={page <= 1} onClick={() => onChange(page - 1)}><ChevronLeft size={17} /></button>
    <span>Page {page} of {pages}</span>
    <button className="icon-button" aria-label="Next page" disabled={page >= pages} onClick={() => onChange(page + 1)}><ChevronRight size={17} /></button>
  </div></div>
}
