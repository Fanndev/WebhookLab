import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  CheckCheck,
  Code2,
  FlaskConical,
  Layers,
  LoaderCircle,
  ShieldCheck,
  Timer,
  Workflow,
} from 'lucide-react'
import type { Attempt, DeliveryEvent, Status } from '@/lib/types'

type Props = {
  projectEvents: DeliveryEvent[]
  counts: Record<Status, number>
  allAttempts: Attempt[]
  avgLatency: number
  busy: boolean
  runDemo: () => Promise<void>
}
export default function OverviewPanels({
  projectEvents,
  counts,
  allAttempts,
  avgLatency,
  busy,
  runDemo,
}: Props) {
  return (
    <>
      <section className="scenario-banner">
        <span className="scenario-icon">
          <FlaskConical size={23} />
        </span>
        <div>
          <div>
            <strong>A little failure. A better understanding.</strong>
            <span className="tag">INTERVIEW MODE</span>
          </div>
          <p>
            Simulate two failed requests, then watch the delivery recover
            automatically.
          </p>
        </div>
        <button className="button secondary" disabled={busy} onClick={runDemo}>
          {busy ? (
            <LoaderCircle size={15} className="spin" />
          ) : (
            <Workflow size={15} />
          )}
          Run failure demo
          <ArrowUpRight size={14} />
        </button>
      </section>
      <section className="metric-grid" aria-label="Delivery metrics">
        <Metric
          title="Total events"
          value={projectEvents.length}
          detail="Events accepted by the API"
          icon={Layers}
        />
        <Metric
          title="Delivered"
          value={counts.delivered}
          detail={
            projectEvents.length
              ? `${Math.round((counts.delivered / projectEvents.length) * 100)}% of accepted events`
              : 'Waiting for your first delivery'
          }
          icon={CheckCheck}
          positive
        />
        <Metric
          title="In progress"
          value={counts.pending + counts.processing + counts.retrying}
          detail={`${counts.retrying} retrying · ${counts.failed} failed`}
          icon={Timer}
        />
        <Metric
          title="Avg. attempt time"
          value={avgLatency}
          suffix="ms"
          detail={`${allAttempts.length} completed HTTP attempts`}
          icon={Activity}
        />
      </section>
      <section className="pipeline-panel">
        <div className="panel-header">
          <div>
            <span className="live-dot" />
            <h2>The delivery pipeline</h2>
          </div>
          <span className="mono">ACTUAL REQUESTS. NO MOCK DELIVERY.</span>
        </div>
        <div className="pipeline">
          {[
            {
              icon: BracesIcon,
              label: 'Event accepted',
              sub: `${projectEvents.length} persisted`,
            },
            { icon: DatabaseIcon, label: 'Durable outbox', sub: 'PostgreSQL' },
            {
              icon: Workflow,
              label: 'Worker delivery',
              sub: `${allAttempts.length} attempts`,
            },
            {
              icon: ShieldCheck,
              label: 'Verified receiver',
              sub: `${projectEvents.filter((e) => e.receipt).length} receipts`,
            },
          ].map((step, i) => (
            <div className="pipeline-node" key={step.label}>
              <span className="pipeline-node-icon">
                <step.icon size={20} />
              </span>
              <div>
                <strong>{step.label}</strong>
                <span>{step.sub}</span>
              </div>
              {i < 3 && (
                <span className="pipeline-connector">
                  <ArrowRight size={15} />
                </span>
              )}
            </div>
          ))}
        </div>
      </section>
    </>
  )
}

function Metric({
  title,
  value,
  detail,
  icon: Icon,
  positive = false,
  suffix,
}: {
  title: string
  value: number
  detail: string
  icon: typeof Activity
  positive?: boolean
  suffix?: string
}) {
  return (
    <article className={`metric ${positive ? 'positive' : ''}`}>
      <div className="metric-label">
        {title}
        <Icon size={16} />
      </div>
      <strong>
        {value.toString().padStart(2, '0')}
        {suffix && <small>{suffix}</small>}
      </strong>
      <p>
        {positive && <span className="live-dot" />}
        {detail}
      </p>
    </article>
  )
}
function BracesIcon({ size = 20 }: { size?: number }) {
  return <Code2 size={size} />
}
function DatabaseIcon({ size = 20 }: { size?: number }) {
  return <Layers size={size} />
}
