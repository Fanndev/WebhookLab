import {
  ArrowRight,
  BookOpen,
  Box,
  Code2,
  Database,
  GitBranch,
  Layers,
  ShieldCheck,
  Workflow,
} from 'lucide-react'

const decisions = [
  {
    icon: Layers,
    title: 'Thin views, explicit services',
    file: 'backend/lab/services.py',
    description:
      'HTTP handlers validate input. Services own transactions and state changes. Selectors scope reads to the authenticated owner.',
  },
  {
    icon: GitBranch,
    title: 'A pure retry policy',
    file: 'backend/lab/domain.py',
    description:
      'Status classification and backoff have no dependency on Django, Redis, or the clock. Small tests cover every branch.',
  },
  {
    icon: Box,
    title: 'An injectable HTTP adapter',
    file: 'backend/lab/transport.py',
    description:
      'The delivery service accepts a transport. Tests can simulate timeouts and failures without making network calls.',
  },
  {
    icon: Database,
    title: 'A database-backed outbox',
    file: 'backend/lab/tasks.py',
    description:
      'Accepted events remain pending in PostgreSQL. The periodic dispatcher republishes due work after a broker outage.',
  },
  {
    icon: ShieldCheck,
    title: 'Idempotency at both ends',
    file: 'backend/lab/models.py',
    description:
      'An endpoint + key constraint deduplicates event creation. A unique receiver receipt prevents duplicate business effects.',
  },
]

export default function EngineeringNotes() {
  return (
    <div className="engineering-view">
      <div className="notes-intro">
        <span className="eyebrow">BUILT TO BE UNDERSTOOD</span>
        <h2>
          Follow the request.
          <br />
          <span>Understand the decisions.</span>
        </h2>
        <p>
          A small system with real boundaries. Explore the patterns behind the
          demo, then open the source and follow one event from request to
          receipt.
        </p>
      </div>
      <div className="architecture-flow">
        {[
          { icon: Code2, text: 'Next.js dashboard' },
          { icon: Workflow, text: 'Django API' },
          { icon: Database, text: 'PostgreSQL outbox' },
          { icon: Layers, text: 'Redis + Celery' },
          { icon: ShieldCheck, text: 'Signed receiver' },
        ].map((item, index) => (
          <div key={item.text}>
            <item.icon size={22} />
            <span>{item.text}</span>
            {index < 4 && <ArrowRight size={15} className="flow-arrow" />}
          </div>
        ))}
      </div>
      <div className="decision-grid">
        {decisions.map((item) => (
          <article className="decision-card" key={item.title}>
            <item.icon size={20} />
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <code>{item.file}</code>
          </article>
        ))}
      </div>
      <div className="learning-callout">
        <BookOpen size={24} />
        <div>
          <h3>Turn the demo into an interview story.</h3>
          <p>
            Start with <code>docs/LEARNING_GUIDE.md</code>, then practice the
            scenarios in <code>docs/INTERVIEW.md</code>. Both guides use the
            actual code in this repository.
          </p>
        </div>
      </div>
    </div>
  )
}
