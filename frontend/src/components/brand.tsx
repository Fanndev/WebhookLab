import { Workflow } from 'lucide-react'

export default function Brand() {
  return (
    <div className="brand">
      <span className="brand-icon">
        <Workflow size={23} strokeWidth={1.8} />
      </span>
      <strong>
        webhook<span>lab</span>
      </strong>
      <span className="version">BETA</span>
    </div>
  )
}
