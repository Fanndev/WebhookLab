import {
  Boxes,
  ChevronRight,
  Plus,
  Radio,
  Search,
  Send,
  ShieldCheck,
} from 'lucide-react'
import type { DeliveryEvent, Project, Status } from '@/lib/types'
import StatusBadge from './status-badge'

const statuses: ('all' | Status)[] = [
  'all',
  'delivered',
  'retrying',
  'failed',
  'pending',
  'processing',
]
type Props = {
  compact: boolean
  connected: boolean
  projects: Project[]
  projectEvents: DeliveryEvent[]
  filteredEvents: DeliveryEvent[]
  counts: Record<Status, number>
  projectId: string
  status: 'all' | Status
  search: string
  onSearch: (value: string) => void
  onProject: (value: string) => void
  onStatus: (value: 'all' | Status) => void
  onInspect: (id: string) => void
  onCompose: () => void
}
export default function EventList({
  compact,
  connected,
  projects,
  projectEvents,
  filteredEvents,
  counts,
  projectId,
  status,
  search,
  onSearch,
  onProject,
  onStatus,
  onInspect,
  onCompose,
}: Props) {
  return (
    <section className="events-panel">
      <div className="events-heading">
        <div>
          <h2>{compact ? 'Recent deliveries' : 'All events'}</h2>
          <span className="count-pill">{projectEvents.length}</span>
        </div>
        <span className="sync-label">
          <Radio size={13} />
          {connected ? 'Live · 1.5s refresh' : 'Connecting'}
        </span>
      </div>
      <div className="event-toolbar">
        <div className="search-input">
          <Search size={16} />
          <input
            aria-label="Search events"
            placeholder="Search event type, ID, or project…"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </div>
        <label className="project-filter">
          <Boxes size={15} />
          <select
            aria-label="Filter by project"
            value={projectId}
            onChange={(e) => onProject(e.target.value)}
          >
            <option value="all">All projects</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="status-filters" aria-label="Filter by status">
        {statuses.map((s) => (
          <button
            className={status === s ? 'selected' : ''}
            aria-pressed={status === s}
            key={s}
            onClick={() => onStatus(s)}
          >
            {s === 'all' ? 'All events' : s}
            <span>{s === 'all' ? projectEvents.length : counts[s]}</span>
          </button>
        ))}
      </div>
      <div className="event-table">
        <div className="event-table-header">
          <span>EVENT / PROJECT</span>
          <span>STATUS</span>
          <span>ATTEMPTS</span>
          <span>CREATED</span>
          <span />
        </div>
        {filteredEvents.map((event) => (
          <button
            className="event-row"
            key={event.id}
            onClick={() => onInspect(event.id)}
            aria-label={`Inspect ${event.event_type} ${event.id.slice(0, 8)}`}
          >
            <div className="event-identity">
              <span className="event-icon">
                <Send size={16} />
              </span>
              <div>
                <strong>{event.event_type}</strong>
                <span>
                  {event.project_name}
                  <i>·</i>
                  <code>evt_{event.id.slice(0, 8)}</code>
                </span>
              </div>
            </div>
            <StatusBadge status={event.status} />
            <span className="attempt-count mono">
              {event.attempt_count.toString().padStart(2, '0')}
              <span> total</span>
            </span>
            <time dateTime={event.created_at}>
              {new Date(event.created_at).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
              <span>
                {new Date(event.created_at).toLocaleDateString([], {
                  month: 'short',
                  day: 'numeric',
                })}
              </span>
            </time>
            <ChevronRight size={15} className="row-arrow" />
          </button>
        ))}
        {!filteredEvents.length && (
          <div className="empty-state">
            <Search size={25} />
            <h3>No events found</h3>
            <p>
              Adjust your filters or send an event to start a delivery trace.
            </p>
            <button
              className="button secondary"
              onClick={() => {
                onStatus('all')
                onSearch('')
                onCompose()
              }}
            >
              Create an event
              <Plus size={15} />
            </button>
          </div>
        )}
      </div>
      <div className="table-footer">
        <span>
          Showing {filteredEvents.length} of {projectEvents.length} events
        </span>
        <span>
          <ShieldCheck size={13} />
          Sandbox data · 100-event limit
        </span>
      </div>
    </section>
  )
}
