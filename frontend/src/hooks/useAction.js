import { useRef, useState } from 'react'
import { errorMessage } from '../services/api.js'

export function useAction() {
  const active = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function reset() {
    setError('')
    setSuccess('')
  }

  async function run(save, message, onSuccess) {
    if (active.current) return
    active.current = true
    setBusy(true)
    reset()
    try {
      const result = await save()
      setSuccess(typeof message === 'function' ? message(result) : message)
      onSuccess?.(result)
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      active.current = false
      setBusy(false)
    }
  }
  return { busy, error, success, reset, run, setError }
}
