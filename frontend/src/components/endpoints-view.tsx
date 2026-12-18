'use client'
import { useState } from 'react'
import { ArrowUpRight, Link2, Plus, Settings2 } from 'lucide-react'
import { api } from '@/lib/api'
import { receiverModes } from '@/lib/types'
import type { Project, ReceiverMode } from '@/lib/types'

type Props = {
  projects: Project[]
  refresh: () => Promise<void>
  onCompose: (id: string) => void
  onError: (message: string) => void
  onNotify: (message: string) => void
}
export default function EndpointsView({
  projects,
  refresh,
  onCompose,
  onError,
  onNotify,
}: Props) {
  const [busy, setBusy] = useState(false)
  const [newProjectName, setNewProjectName] = useState('')
  async function changeMode(project: Project, mode: ReceiverMode) {
    setBusy(true)
    onError('')
    try {
      await api(`endpoints/${project.endpoint.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ mode }),
      })
      await refresh()
      onNotify(`Receiver updated for ${project.name}.`)
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : 'Unable to update receiver.',
      )
    } finally {
      setBusy(false)
    }
  }
  async function createProject(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    onError('')
    try {
      await api('projects', {
        method: 'POST',
        body: JSON.stringify({ name: newProjectName }),
      })
      setNewProjectName('')
      await refresh()
    } catch (cause) {
      onError(
        cause instanceof Error ? cause.message : 'Unable to create project.',
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="endpoint-view">
      <div className="receiver-explainer">
        <Settings2 size={22} />
        <div>
          <h2>Your controlled failure environment.</h2>
          <p>
            Each project has one signed receiver. Select its behavior, then send
            an event. Mode changes apply to subsequent delivery attempts.
          </p>
        </div>
      </div>
      <div className="endpoint-grid">
        {projects.map((project) => (
          <article className="endpoint-card" key={project.id}>
            <div className="endpoint-card-heading">
              <span className="endpoint-icon">
                <Link2 size={21} />
              </span>
              <div>
                <h3>{project.name}</h3>
                <span className="muted">HMAC-signed receiver</span>
              </div>
              <span className="tag">MANAGED</span>
            </div>
            <code className="endpoint-url">{project.endpoint.path}</code>
            <label>
              Receiver behavior
              <select
                value={project.endpoint.mode}
                disabled={busy}
                onChange={(e) =>
                  void changeMode(project, e.target.value as ReceiverMode)
                }
              >
                {receiverModes.map((mode) => (
                  <option value={mode.value} key={mode.value}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
            <p className="endpoint-description">
              {
                receiverModes.find(
                  (mode) => mode.value === project.endpoint.mode,
                )?.description
              }
            </p>
            <button
              className="text-button"
              onClick={() => {
                onCompose(project.id)
              }}
            >
              Send an event
              <ArrowUpRight size={16} />
            </button>
          </article>
        ))}
      </div>
      <form className="create-project" onSubmit={createProject}>
        <div>
          <h3>Add another project</h3>
          <p>Keep delivery traces separate. Up to five projects per sandbox.</p>
        </div>
        <label className="sr-only" htmlFor="project-name">
          Project name
        </label>
        <input
          id="project-name"
          placeholder="e.g. Billing service"
          minLength={2}
          maxLength={60}
          required
          value={newProjectName}
          onChange={(e) => setNewProjectName(e.target.value)}
        />
        <button
          className="button secondary"
          disabled={busy || projects.length >= 5}
        >
          <Plus size={16} />
          Create project
        </button>
      </form>
    </section>
  )
}
