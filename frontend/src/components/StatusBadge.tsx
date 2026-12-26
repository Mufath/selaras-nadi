import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  Split,
  XCircle,
} from 'lucide-react'

interface StatusBadgeProps {
  status: string
  compact?: boolean
}

interface StatusStyle {
  label: string
  className: string
  icon: React.ReactNode
}

function getStatusMeta(status: string): StatusStyle {
  switch (status) {
    case 'PENDING_GATE1':
      return {
        label: 'Menunggu Gate 1',
        className: 'bg-sn-warn-bg text-sn-warn-fg border border-sn-warn-border',
        icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'LOCKED_GATE1':
      return {
        label: 'Terkunci (Gate 1)',
        className: 'bg-sn-ok-bg text-sn-ok-fg border border-sn-ok-border',
        icon: <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'REJECTED_GATE1':
      return {
        label: 'Ditolak (Gate 1)',
        className: 'bg-sn-danger-bg text-sn-danger-fg border border-sn-danger-border',
        icon: <XCircle className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'SPLIT_RECOMMENDED':
      return {
        label: 'Pecah Batch (DHE / Penalti)',
        className: 'sn-badge-split',
        icon: <Split className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'SPLIT_EXECUTED':
      return {
        label: 'Sudah Dipecah (MILP)',
        className: 'bg-sn-subtle text-sn-ink-secondary border border-sn-border-strong',
        icon: <Split className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'NEED_MANUAL_REVIEW':
      return {
        label: 'Refusal: Review Manual',
        className: 'sn-badge-refusal',
        icon: <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'ANOMALY_FLAGGED_GATE2':
      return {
        label: 'Anomali ML (Perlu Gate 2)',
        className: 'bg-sn-danger-bg text-sn-danger-fg border border-sn-danger-border',
        icon: <AlertOctagon className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'AUTO_MATCH_READY_GATE2':
      return {
        label: 'Cocok 3-Way (Siap Gate 2)',
        className: 'bg-sn-ok-bg text-sn-ok-fg border border-sn-ok-border',
        icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'VARIANCE_EXPLAINED_GATE2':
    case 'PENDING_GATE2':
      return {
        label: 'Menunggu Gate 2',
        className: 'bg-sn-warn-bg text-sn-warn-fg border border-sn-warn-border',
        icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'PENDING_RECONCILE':
      return {
        label: 'Belum Direkonsiliasi',
        className: 'bg-sn-subtle text-sn-ink-secondary border border-sn-border-strong',
        icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'RECONCILED':
      return {
        label: 'Terekonsiliasi',
        className: 'bg-sn-ok-bg text-sn-ok-fg border border-sn-ok-border',
        icon: <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'DISPUTE_OPENED':
      return {
        label: 'Klaim Sengketa Dibuka',
        className: 'bg-sn-danger-bg text-sn-danger-fg border border-sn-danger-border',
        icon: <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'MANUAL_HOLD':
      return {
        label: 'Ditahan (Review Manual)',
        className: 'sn-badge-refusal',
        icon: <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'OPEN':
      return {
        label: 'PO Terbuka',
        className: 'bg-sn-subtle text-sn-ink-secondary border border-sn-border-strong',
        icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'PROPOSED_BATCH':
      return {
        label: 'Usulan Batch',
        className: 'bg-sn-warn-bg text-sn-warn-fg border border-sn-warn-border',
        icon: <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    case 'LOCKED_IN_BATCH':
      return {
        label: 'Terkunci di Batch',
        className: 'bg-sn-ok-bg text-sn-ok-fg border border-sn-ok-border',
        icon: <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />,
      }
    default:
      return {
        label: status.replaceAll('_', ' '),
        className: 'bg-sn-subtle text-sn-ink-secondary border border-sn-border',
        icon: null,
      }
  }
}

export function StatusBadge({ status, compact = false }: StatusBadgeProps) {
  const meta = getStatusMeta(status)
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-medium whitespace-nowrap ${
        compact ? 'px-2.5 py-0.5 text-xs' : 'px-3 py-1 text-xs'
      } ${meta.className}`}
    >
      {meta.icon}
      <span>{meta.label}</span>
    </span>
  )
}
