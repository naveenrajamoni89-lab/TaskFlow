import { useCallback, useRef, useState } from 'react'
import { Download, Paperclip, Trash2, Upload } from 'lucide-react'
import { useAction } from '../hooks/useAction.js'
import { useResource } from '../hooks/useResource.js'
import { deleteAttachment, downloadAttachment, getAttachment, uploadAttachment } from '../services/attachments.js'
import { Feedback, formatDate, Notice } from './UI.jsx'

const types = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
}
const maxBytes = 5 * 1024 * 1024

function formatSize(size) {
  if (size < 1024) return size + ' B'
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + ' KiB'
  return (size / (1024 * 1024)).toFixed(2) + ' MiB'
}

export default function TaskAttachment({ taskId }) {
  const load = useCallback((signal) => getAttachment(taskId, signal), [taskId])
  const resource = useResource(load)
  const action = useAction()
  const input = useRef(null)
  const [file, setFile] = useState(null)
  const [progress, setProgress] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [warning, setWarning] = useState('')
  const attachment = resource.data

  function selectFile(event) {
    const selected = event.target.files[0]
    action.reset()
    setFile(null)
    setWarning('')
    if (!selected) return
    const extension = selected.name.includes('.') ? selected.name.split('.').pop().toLowerCase() : ''
    const validType = Object.hasOwn(types, extension) ? types[extension] : null
    if (!validType || (selected.type && selected.type !== validType)) {
      input.current.value = ''
      return action.setError('Choose a PDF, PNG, JPG, JPEG, or DOCX file.')
    }
    if (!selected.size || selected.size > maxBytes || selected.name.length > 200) {
      input.current.value = ''
      return action.setError('Select a non-empty file of 5 MB or less with a filename of up to 200 characters.')
    }
    setFile(selected.type ? selected : new File([selected], selected.name, { type: validType }))
  }

  function completed(result) {
    setWarning(result?.warning || '')
    setFile(null)
    setConfirmDelete(false)
    if (input.current) input.current.value = ''
    resource.reload()
  }

  async function upload() {
    setProgress(0)
    setWarning('')
    try {
      await action.run(() => uploadAttachment(taskId, file, ({ progress: fraction }) => {
        if (fraction !== undefined) setProgress(Math.round(fraction * 100))
      }), attachment ? 'Attachment replaced.' : 'Attachment uploaded.', completed)
    } finally {
      setProgress(null)
    }
  }

  return <section className="task-attachment" aria-label="Task attachment">
    <h3><Paperclip size={17} /> Attachment</h3>
    <Notice error={action.error} success={action.success} />
    {warning && <p className="attachment-hint" role="status">{warning}</p>}
    <Feedback {...resource} retry={resource.reload}>
      {!resource.loading && !resource.error && <>
        {attachment ? <div className="attachment-item">
          <div><strong>{attachment.originalName}</strong><small>{formatSize(attachment.size)} · {formatDate(attachment.uploadedAt)}</small>
            {!attachment.available && <small role="status">The file is missing from storage. You can replace it or remove the attachment.</small>}</div>
          <button type="button" className="icon-button" aria-label="Download attachment" disabled={action.busy || !attachment.available}
            onClick={() => action.run(() => downloadAttachment(taskId, attachment.originalName), 'Download started.')}><Download size={17} /></button>
          <button type="button" className="icon-button" aria-label="Remove attachment" disabled={action.busy}
            onClick={() => { action.reset(); setConfirmDelete(true) }}><Trash2 size={17} /></button>
        </div> : <p className="attachment-hint">No file attached.</p>}
        {confirmDelete && attachment ? <div className="attachment-confirm">
          <p>Delete this attachment?</p>
          <button type="button" className="button" disabled={action.busy} onClick={() => setConfirmDelete(false)}>Cancel</button>
          <button type="button" className="button danger" disabled={action.busy}
            onClick={() => action.run(() => deleteAttachment(taskId), 'Attachment deleted.', completed)}>{action.busy ? 'Deleting…' : 'Delete attachment'}</button>
        </div> : <div className="attachment-controls">
          <label>{attachment ? 'Choose replacement file' : 'Choose attachment'}
            <input ref={input} type="file" disabled={action.busy} accept=".pdf,.png,.jpg,.jpeg,.docx" onChange={selectFile} />
          </label>
          <button type="button" className="button" disabled={!file || action.busy} onClick={upload}>
            <Upload size={16} /> {progress !== null ? (progress === 100 ? 'Saving…' : 'Uploading ' + progress + '%') : attachment ? 'Replace file' : 'Upload file'}
          </button>
        </div>}
        <p className="attachment-hint">PDF, PNG, JPG, JPEG, or DOCX · 5 MB max</p>
      </>}
    </Feedback>
  </section>
}
