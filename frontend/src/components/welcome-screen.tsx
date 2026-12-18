import { ArrowUpRight, LoaderCircle, ShieldCheck } from 'lucide-react'
import Brand from './brand'

type Props = {
  loading: boolean
  needsSession: boolean
  error: string
  startSession: () => Promise<void>
}
export default function WelcomeScreen({
  loading,
  needsSession,
  error,
  startSession,
}: Props) {
  return (
    <main className="welcome">
      <div className="welcome-grid" aria-hidden="true" />
      <div className="welcome-top">
        <Brand />
        <span className="mono">A FANNDEV EXPERIMENT / 001</span>
      </div>
      <div className="welcome-content">
        <div className="welcome-label">
          <span className="live-dot" /> THE WEBHOOK DELIVERY LAB
        </div>
        <h1>
          Make failure
          <br />
          <span>part of the demo.</span>
        </h1>
        <p>
          Send an event. Break the receiver. Watch it recover.
          <br />A real delivery pipeline, with nothing hidden between the lines.
        </p>
        <button
          className="button primary large"
          onClick={() => void startSession()}
          disabled={loading}
        >
          {loading ? (
            <LoaderCircle size={19} className="spin" />
          ) : (
            <ArrowUpRight size={19} />
          )}
          {loading
            ? 'Connecting to your lab…'
            : needsSession
              ? 'Open your sandbox'
              : 'Connect to the lab'}
        </button>
        <div className="welcome-footnote">
          <ShieldCheck size={15} />
          Private browser session · sample data only · no signup
        </div>
        {error && (
          <p className="error-box" role="alert">
            {error}
          </p>
        )}
        <div className="welcome-preview">
          <div className="mini-terminal">
            <span />
            <span />
            <span />
            <code>delivery.trace</code>
          </div>
          <div>
            <span className="mono trace-red">503</span>
            <span>Receiver unavailable</span>
            <span className="mono">attempt 01</span>
          </div>
          <div>
            <span className="mono trace-amber">↻</span>
            <span>Retry scheduled</span>
            <span className="mono">+2 seconds</span>
          </div>
          <div>
            <span className="mono trace-green">200</span>
            <span>Event delivered</span>
            <span className="mono">recovered</span>
          </div>
        </div>
      </div>
      <div className="welcome-bottom">
        <span>Next.js / Django / PostgreSQL / Celery</span>
        <span>Built to inspect. Built to understand.</span>
      </div>
    </main>
  )
}
