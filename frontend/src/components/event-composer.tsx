'use client'
import { useState } from 'react'
import { ArrowUpRight, Braces, LoaderCircle, ShieldCheck } from 'lucide-react'
import { api } from '@/lib/api'
import type { DeliveryEvent, Project } from '@/lib/types'
import Modal from './modal'

export default function EventComposer({
  projects,
  initialProject,
  onClose,
  onCreated,
}: {
  projects: Project[]
  initialProject: string
  onClose: () => void
  onCreated: (event: DeliveryEvent) => void
}) {
  const [projectId, setProjectId] = useState(
    initialProject || projects[0]?.id || '',
  )
  const [eventType, setEventType] = useState('order.paid')
  const [payload, setPayload] = useState(
    JSON.stringify(
      { order_id: 'ORD-1043', amount: 150000, currency: 'IDR' },
      null,
      2,
    ),
  )
  const [key] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setError('')
    let parsed: unknown
    try {
      parsed = JSON.parse(payload)
    } catch {
      setError('Payload is not valid JSON. Check commas and quotation marks.')
      return
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setError('Payload must be a JSON object.')
      return
    }
    setBusy(true)
    try {
      const result = await api<{ event: DeliveryEvent }>('events', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          event_type: eventType,
          payload: parsed,
          idempotency_key: key,
        }),
      })
      onCreated(result.event)
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : 'Could not queue event.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Send a new event" onClose={onClose}>
      <form onSubmit={submit} className="composer">
        <p className="muted">
          A real HTTP request. A traceable delivery. Pick your payload and let
          the worker take it from here.
        </p>
        <div className="form-row">
          <label>
            Project
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Event type
            <input
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              required
              pattern="[a-z][a-z0-9_.\-]{1,79}"
              placeholder="order.paid"
            />
          </label>
        </div>
        <label className="code-label">
          <span>
            <Braces size={15} /> JSON payload
          </span>
          <textarea
            spellCheck={false}
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            rows={9}
            aria-describedby={error ? 'composer-error' : undefined}
          />
        </label>
        <div className="safe-note">
          <ShieldCheck size={16} />
          Signed with HMAC-SHA256. Delivered to your sandbox receiver.
        </div>
        {error && (
          <p className="error-box" role="alert" id="composer-error">
            {error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="button ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? (
              <LoaderCircle className="spin" size={16} />
            ) : (
              <ArrowUpRight size={16} />
            )}
            {busy ? 'Queuing event…' : 'Queue event'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
