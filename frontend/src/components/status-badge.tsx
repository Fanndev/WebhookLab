import { Check, Circle, LoaderCircle, RotateCw, X } from 'lucide-react'
import type { Status } from '@/lib/types'

const icons = {
  pending: Circle,
  processing: LoaderCircle,
  retrying: RotateCw,
  delivered: Check,
  failed: X,
}
export default function StatusBadge({ status }: { status: Status }) {
  const Icon = icons[status]
  return (
    <span className={`status status-${status}`}>
      <Icon size={12} aria-hidden="true" />
      {status}
    </span>
  )
}
