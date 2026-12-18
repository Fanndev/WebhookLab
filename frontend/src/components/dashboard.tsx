'use client'
import { useEffect, useMemo, useState } from 'react'
import {
  Activity,
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Code2,
  FlaskConical,
  LayoutDashboard,
  Link2,
  Menu,
  Plus,
  X,
} from 'lucide-react'
import { api } from '@/lib/api'
import type { DeliveryEvent, Status } from '@/lib/types'
import { useWorkspace } from '@/hooks/use-workspace'
import EventComposer from './event-composer'
import EventDetail from './event-detail'
import EngineeringNotes from './engineering-notes'
import Brand from './brand'
import WelcomeScreen from './welcome-screen'
import EventList from './event-list'
import OverviewPanels from './overview-panels'
import EndpointsView from './endpoints-view'

type View = 'overview' | 'events' | 'endpoints' | 'engineering'
const navigation: { id: View; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'events', label: 'Events', icon: Activity },
  { id: 'endpoints', label: 'Endpoints', icon: Link2 },
  { id: 'engineering', label: 'Engineering notes', icon: BookOpen },
]

export default function Dashboard() {
  const {
    data,
    loading,
    needsSession,
    error,
    refresh,
    startSession,
    lastSynced,
  } = useWorkspace()
  const [view, setView] = useState<View>('overview')
  const [projectId, setProjectId] = useState('all')
  const [status, setStatus] = useState<'all' | Status>('all')
  const [search, setSearch] = useState('')
  const [composerOpen, setComposerOpen] = useState(false)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [createdEvent, setCreatedEvent] = useState<DeliveryEvent | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const applyLocation = () => {
      const value = new URLSearchParams(window.location.search).get(
        'view',
      ) as View | null
      setView(
        value && navigation.some((n) => n.id === value) ? value : 'overview',
      )
    }
    applyLocation()
    window.addEventListener('popstate', applyLocation)
    return () => window.removeEventListener('popstate', applyLocation)
  }, [])
  function navigate(next: View) {
    setView(next)
    setMenuOpen(false)
    window.history.pushState(null, '', `?view=${next}`)
  }
  const projectEvents = useMemo(
    () =>
      (data?.events ?? []).filter(
        (event) => projectId === 'all' || event.project_id === projectId,
      ),
    [data, projectId],
  )
  const filteredEvents = projectEvents.filter(
    (event) =>
      (status === 'all' || event.status === status) &&
      `${event.id} ${event.event_type} ${event.project_name}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  )
  const selected =
    data?.events.find((event) => event.id === selectedId) ??
    (createdEvent?.id === selectedId ? createdEvent : null)
  const counts = projectEvents.reduce(
    (acc, event) => {
      acc[event.status]++
      return acc
    },
    { pending: 0, processing: 0, retrying: 0, delivered: 0, failed: 0 },
  )
  const activeProject =
    data?.projects.find((p) => p.id === projectId) ?? data?.projects[0]
  const allAttempts = projectEvents
    .flatMap((event) => event.attempts)
    .filter((attempt) => attempt.completed_at)
  const avgLatency = allAttempts.length
    ? Math.round(
        allAttempts.reduce((sum, a) => sum + a.duration_ms, 0) /
          allAttempts.length,
      )
    : 0

  async function runDemo() {
    if (!activeProject) return
    setBusy(true)
    setActionError('')
    try {
      await api(`endpoints/${activeProject.endpoint.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ mode: 'flaky' }),
      })
      const result = await api<{ event: DeliveryEvent }>('events', {
        method: 'POST',
        body: JSON.stringify({
          project_id: activeProject.id,
          event_type: 'order.paid',
          payload: {
            order_id: `ORD-${Date.now().toString().slice(-6)}`,
            amount: 150000,
            currency: 'IDR',
          },
          idempotency_key: crypto.randomUUID(),
        }),
      })
      setCreatedEvent(result.event)
      setSelectedId(result.event.id)
      await refresh()
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : 'Unable to start scenario.',
      )
    } finally {
      setBusy(false)
    }
  }

  if (!data)
    return (
      <WelcomeScreen
        loading={loading}
        needsSession={needsSession}
        error={error}
        startSession={startSession}
      />
    )

  return (
    <div className="app-shell">
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      {menuOpen && (
        <button
          className="sidebar-backdrop"
          aria-label="Close navigation"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={`sidebar ${menuOpen ? 'is-open' : ''}`}
        aria-label="Main navigation"
      >
        <Brand />
        <div className="workspace-switch">
          <span className="workspace-avatar">W</span>
          <div>
            <strong>Personal sandbox</strong>
            <span>Developer workspace</span>
          </div>
          <ChevronDown size={14} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {navigation.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? 'nav-item active' : 'nav-item'}
              onClick={() => navigate(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              <item.icon size={18} />
              {item.label}
              {item.id === 'events' && (
                <span className="nav-count">{data.events.length}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="sidebar-projects">
          <div className="nav-label">
            PROJECTS{' '}
            <button
              aria-label="Manage projects"
              onClick={() => navigate('endpoints')}
            >
              <Plus size={15} />
            </button>
          </div>
          {data.projects.map((project) => (
            <button
              key={project.id}
              className={`project-nav ${projectId === project.id ? 'selected' : ''}`}
              onClick={() => {
                setProjectId(project.id)
                navigate('events')
              }}
            >
              <span className="project-dot" />
              {project.name}
            </button>
          ))}
        </div>
        <div className="sidebar-bottom">
          <div className="learning-card">
            <Code2 size={19} />
            <strong>Go beyond the dashboard.</strong>
            <p>
              Explore the architecture and the decisions behind each delivery.
            </p>
            <button onClick={() => navigate('engineering')}>
              Read engineering notes <ArrowUpRight size={14} />
            </button>
          </div>
          <div className="sidebar-profile">
            <span className="profile-avatar">FD</span>
            <div>
              <strong>Built by fanndev</strong>
              <span>Fullstack engineering demo</span>
            </div>
            <FlaskConical size={17} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <button
            className="icon-button mobile-menu"
            aria-label="Open navigation"
            onClick={() => setMenuOpen(true)}
          >
            <Menu size={20} />
          </button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{navigation.find((n) => n.id === view)?.label}</strong>
          </div>
          <div className="topbar-right">
            <span className={`connection ${error ? 'offline' : ''}`}>
              <span />
              {error ? 'Connection interrupted' : 'API connected'}
            </span>
            <span className="environment">
              <FlaskConical size={13} />
              Sandbox
            </span>
            <button
              className="icon-button help-button"
              aria-label="Open engineering notes"
              onClick={() => navigate('engineering')}
            >
              <CircleHelp size={18} />
            </button>
          </div>
        </header>
        <main className="content" id="content">
          <div className="page-heading">
            <div>
              <p className="eyebrow">YOUR DELIVERY CONTROL ROOM</p>
              <h1>
                {view === 'overview'
                  ? 'Delivery overview'
                  : view === 'events'
                    ? 'Event stream'
                    : view === 'endpoints'
                      ? 'Receiver endpoints'
                      : 'Inside the lab'}
              </h1>
              <p>
                {view === 'overview'
                  ? 'From the first request to the final receipt. Follow every hop.'
                  : view === 'events'
                    ? 'Search, inspect, and replay every event in your workspace.'
                    : view === 'endpoints'
                      ? 'Control how your receiver behaves. Make failure reproducible.'
                      : 'A practical guide to the code, patterns, and trade-offs.'}
              </p>
            </div>
            <button
              className="button primary"
              aria-label="New event"
              onClick={() => setComposerOpen(true)}
            >
              <Plus size={17} />
              New event
            </button>
          </div>
          {(error || actionError) && (
            <div className="error-box" role="alert">
              {actionError || error}
              <button
                className="button small ghost"
                onClick={() => {
                  setActionError('')
                  void refresh()
                }}
              >
                Try again
              </button>
            </div>
          )}
          {notice && (
            <div className="notice" role="status">
              <Check size={16} />
              {notice}
              <button
                className="icon-button"
                onClick={() => setNotice('')}
                aria-label="Dismiss notification"
              >
                <X size={15} />
              </button>
            </div>
          )}
          {(view === 'overview' || view === 'events') && (
            <>
              {view === 'overview' && (
                <OverviewPanels
                  projectEvents={projectEvents}
                  counts={counts}
                  allAttempts={allAttempts}
                  avgLatency={avgLatency}
                  busy={busy}
                  runDemo={runDemo}
                />
              )}
              <EventList
                compact={view === 'overview'}
                connected={!!lastSynced}
                projects={data.projects}
                projectEvents={projectEvents}
                filteredEvents={filteredEvents}
                counts={counts}
                projectId={projectId}
                status={status}
                search={search}
                onSearch={setSearch}
                onProject={setProjectId}
                onStatus={setStatus}
                onInspect={setSelectedId}
                onCompose={() => setComposerOpen(true)}
              />
            </>
          )}
          {view === 'endpoints' && (
            <EndpointsView
              projects={data.projects}
              refresh={refresh}
              onCompose={(id) => {
                setProjectId(id)
                setComposerOpen(true)
              }}
              onError={setActionError}
              onNotify={setNotice}
            />
          )}
          {view === 'engineering' && <EngineeringNotes />}
          <footer className="content-footer">
            <span>
              <span className="live-dot" />
              WebhookLab <span className="mono">/ v0.1.0</span>
            </span>
            <button onClick={() => navigate('engineering')}>
              Designed to fail gracefully.
              <ArrowUpRight size={13} />
            </button>
          </footer>
        </main>
      </div>
      {composerOpen && (
        <EventComposer
          projects={data.projects}
          initialProject={projectId === 'all' ? '' : projectId}
          onClose={() => setComposerOpen(false)}
          onCreated={(event) => {
            setComposerOpen(false)
            setCreatedEvent(event)
            setSelectedId(event.id)
            void refresh()
          }}
        />
      )}
      {selected && (
        <EventDetail
          event={selected}
          onClose={() => setSelectedId(null)}
          onRefresh={refresh}
        />
      )}
    </div>
  )
}
