'use client'
import { useState } from 'react'
import {
  Check,
  CheckCheck,
  Copy,
  FileJson,
  LoaderCircle,
  RotateCcw,
  ShieldCheck,
  Timer,
} from 'lucide-react'
import type { DeliveryEvent } from '@/lib/types'
import { api } from '@/lib/api'
import Modal from './modal'
import StatusBadge from './status-badge'

export default function EventDetail({
  event,
  onClose,
  onRefresh,
}: {
  event: DeliveryEvent
  onClose: () => void
  onRefresh: () => Promise<void>
}) {
  const [tab, setTab] = useState<'attempts' | 'payload' | 'receiver'>(
    'attempts',
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const active = ['pending', 'processing', 'retrying'].includes(event.status)
  async function replay() {
    setBusy(true)
    setError('')
    try {
      await api(`events/${event.id}/replay`, { method: 'POST', body: '{}' })
      await onRefresh()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to replay.')
    } finally {
      setBusy(false)
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        JSON.stringify(event.payload, null, 2),
      )
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError(
        'Clipboard unavailable. You can select and copy the payload below.',
      )
    }
  }
  return (
    <Modal
      title={event.event_type}
      eyebrow="WEBHOOKLAB / DELIVERY TRACE"
      onClose={onClose}
    >
      <div className="detail-body">
        <div className="detail-meta">
          <StatusBadge status={event.status} />
          <span>{event.project_name}</span>
          <span className="mono">evt_{event.id.slice(0, 8)}</span>
        </div>
        <div className="delivery-summary">
          <div>
            <span>Delivery attempts</span>
            <strong>{event.attempt_count.toString().padStart(2, '0')}</strong>
          </div>
          <div>
            <span>Receiver effects</span>
            <strong>
              {event.receipt?.effect_count ?? 0}
              <small> / processed once</small>
            </strong>
          </div>
          <div>
            <span>Manual replays</span>
            <strong>{event.replay_count.toString().padStart(2, '0')}</strong>
          </div>
        </div>
        <div
          className="detail-tabs"
          role="tablist"
          aria-label="Event details"
          onKeyDown={(event) => {
            const tabs = ['attempts', 'payload', 'receiver'] as const
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
              return
            event.preventDefault()
            const index =
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? 2
                  : (tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : 2)) %
                    3
            setTab(tabs[index])
            document.getElementById(`tab-${tabs[index]}`)?.focus()
          }}
        >
          {(['attempts', 'payload', 'receiver'] as const).map((value) => (
            <button
              key={value}
              role="tab"
              tabIndex={tab === value ? 0 : -1}
              aria-selected={tab === value}
              aria-controls={`panel-${value}`}
              id={`tab-${value}`}
              onClick={() => setTab(value)}
            >
              {value === 'attempts' ? (
                <Timer size={15} />
              ) : value === 'payload' ? (
                <FileJson size={15} />
              ) : (
                <ShieldCheck size={15} />
              )}
              {value === 'attempts'
                ? 'Delivery timeline'
                : value === 'payload'
                  ? 'Payload'
                  : 'Receiver'}
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="detail-content"
        >
          {tab === 'attempts' && (
            <>
              <div className="timeline-intro">
                <span className={active ? 'live-dot' : 'quiet-dot'} />
                {active
                  ? 'Watching delivery. Updates every 1.5 seconds.'
                  : 'Delivery finished. Every attempt stays in the trace.'}
              </div>
              {!event.attempts.length && (
                <div className="pending-note">
                  <LoaderCircle className="spin" size={18} />
                  <div>
                    <strong>Waiting for the worker</strong>
                    <p>
                      The event is saved. The dispatcher will pick it up
                      shortly.
                    </p>
                  </div>
                </div>
              )}
              <ol className="attempt-timeline">
                {event.attempts.map((attempt) => (
                  <li
                    key={attempt.id}
                    className={
                      attempt.status_code && attempt.status_code < 300
                        ? 'attempt-good'
                        : 'attempt-error'
                    }
                  >
                    <span className="attempt-marker">
                      {attempt.status_code && attempt.status_code < 300 ? (
                        <Check size={14} />
                      ) : (
                        <RotateCcw size={13} />
                      )}
                    </span>
                    <div className="attempt-card">
                      <div className="attempt-heading">
                        <strong>
                          Attempt {attempt.number.toString().padStart(2, '0')}
                        </strong>
                        <span className="mono">
                          {new Date(attempt.started_at).toLocaleTimeString()}
                        </span>
                      </div>
                      <div className="attempt-result">
                        <span
                          className={`http-code ${attempt.status_code && attempt.status_code < 300 ? 'good' : ''}`}
                        >
                          {attempt.completed_at
                            ? (attempt.status_code ?? 'TIMEOUT')
                            : 'SENDING'}
                        </span>
                        <span>{attempt.duration_ms} ms</span>
                        {attempt.signature_valid && (
                          <span className="verified">
                            <ShieldCheck size={12} />
                            Signature verified
                          </span>
                        )}
                      </div>
                      <pre>
                        {attempt.error ||
                          attempt.response_body ||
                          'Request in flight…'}
                      </pre>
                    </div>
                  </li>
                ))}
              </ol>
              {event.status === 'retrying' && (
                <p className="retry-note">
                  Next attempt scheduled for{' '}
                  {new Date(event.next_attempt_at).toLocaleTimeString()}. Retry{' '}
                  {event.cycle_attempts} of 5.
                </p>
              )}
            </>
          )}
          {tab === 'payload' && (
            <>
              <div className="code-toolbar">
                <span className="mono">application/json</span>
                <button className="button small ghost" onClick={copy}>
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  {copied ? 'Copied' : 'Copy JSON'}
                </button>
              </div>
              <pre className="payload-code">
                {JSON.stringify(
                  { id: event.id, type: event.event_type, data: event.payload },
                  null,
                  2,
                )}
              </pre>
              <p className="muted small-copy">
                The event ID and payload stay unchanged across retries and
                manual replays.
              </p>
            </>
          )}
          {tab === 'receiver' && (
            <div className="receiver-proof">
              <span className="proof-icon">
                <CheckCheck size={30} />
              </span>
              <h3>
                {event.receipt
                  ? 'One event. One business effect.'
                  : 'No business effect recorded yet.'}
              </h3>
              <p>
                {event.receipt
                  ? 'The receiver stores a unique receipt for this event. Replaying it returns duplicate: true without processing it again.'
                  : 'The receiver verifies the signature before accepting the event. Failed simulations do not create a receipt.'}
              </p>
              <pre>
                {JSON.stringify(
                  {
                    event_id: event.id,
                    processed: !!event.receipt,
                    effect_count: event.receipt?.effect_count ?? 0,
                    processed_at: event.receipt?.processed_at ?? null,
                  },
                  null,
                  2,
                )}
              </pre>
            </div>
          )}
        </div>
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
        <div className="detail-footer">
          <span>
            <ShieldCheck size={14} />
            HMAC-SHA256 · timestamp verification
          </span>
          <button
            className="button secondary"
            disabled={busy || active}
            onClick={replay}
          >
            {busy ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <RotateCcw size={15} />
            )}
            {busy ? 'Queuing…' : 'Replay event'}
          </button>
        </div>
      </div>
    </Modal>
  )
}
