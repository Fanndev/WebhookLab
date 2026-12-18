'use client'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, ApiError } from '@/lib/api'
import type { Workspace } from '@/lib/types'

export function useWorkspace() {
  const [data, setData] = useState<Workspace | null>(null)
  const [loading, setLoading] = useState(true)
  const [needsSession, setNeedsSession] = useState(false)
  const [error, setError] = useState('')
  const [lastSynced, setLastSynced] = useState<Date | null>(null)
  const mounted = useRef(true)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const next = await api<Workspace>('workspace')
      if (!mounted.current) return
      setData(next)
      setError('')
      setNeedsSession(false)
      setLastSynced(new Date())
    } catch (cause) {
      if (!mounted.current) return
      if (cause instanceof ApiError && cause.status === 401) {
        setNeedsSession(true)
        setData(null)
      } else
        setError(
          cause instanceof Error
            ? cause.message
            : 'Unable to load your workspace.',
        )
    } finally {
      inFlight.current = false
      if (mounted.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    void refresh()
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 1500)
    return () => {
      mounted.current = false
      clearInterval(interval)
    }
  }, [refresh])

  async function startSession() {
    setLoading(true)
    setError('')
    try {
      await api('session', { method: 'POST', body: '{}' })
      await refresh()
      window.scrollTo(0, 0)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start demo.')
    } finally {
      setLoading(false)
    }
  }
  return {
    data,
    loading,
    needsSession,
    error,
    lastSynced,
    refresh,
    startSession,
  }
}
