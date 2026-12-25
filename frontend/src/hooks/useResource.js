import { useEffect, useState } from 'react'
import { errorMessage } from '../services/api.js'

export function useResource(load) {
  const [result, setResult] = useState({ load: null, loading: true })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ load, data, revision }) },
      (error) => { if (!controller.signal.aborted) setResult({ load, error: errorMessage(error), revision }) },
    )
    return () => controller.abort()
  }, [load, revision])
  const current = result.load === load && result.revision === revision
  return { ...(current ? result : { loading: true }), reload: () => setRevision((value) => value + 1) }
}
