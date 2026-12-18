export type Status =
  'pending' | 'processing' | 'retrying' | 'delivered' | 'failed'
export type ReceiverMode =
  'success' | 'flaky' | 'failure' | 'timeout' | 'reject'
export type Endpoint = { id: string; mode: ReceiverMode; path: string }
export type Project = {
  id: string
  name: string
  endpoint: Endpoint
  created_at: string
}
export type Attempt = {
  id: number
  number: number
  status_code: number | null
  duration_ms: number
  response_body: string
  error: string
  signature_valid: boolean
  started_at: string
  completed_at: string | null
}
export type DeliveryEvent = {
  id: string
  project_id: string
  project_name: string
  event_type: string
  payload: Record<string, unknown>
  status: Status
  attempt_count: number
  cycle_attempts: number
  replay_count: number
  next_attempt_at: string
  created_at: string
  updated_at: string
  attempts: Attempt[]
  receipt: { processed_at: string; effect_count: number } | null
}
export type Workspace = {
  projects: Project[]
  events: DeliveryEvent[]
  counts: Record<Status, number>
}
export const receiverModes: {
  value: ReceiverMode
  label: string
  description: string
}[] = [
  {
    value: 'flaky',
    label: 'Fail twice, then recover',
    description: '503 → 503 → 200. Watch automatic retries recover a delivery.',
  },
  {
    value: 'success',
    label: 'Always succeed',
    description: 'Return 200 immediately and record one business effect.',
  },
  {
    value: 'failure',
    label: 'Always fail',
    description: 'Return 503 until the five-attempt limit is reached.',
  },
  {
    value: 'timeout',
    label: 'Respond too slowly',
    description: 'Exceed the two-second timeout without processing the event.',
  },
  {
    value: 'reject',
    label: 'Reject the payload',
    description:
      'Return 400. A permanent error ends delivery without retrying.',
  },
]
