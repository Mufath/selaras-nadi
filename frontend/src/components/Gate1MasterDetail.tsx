import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Lock,
  ShieldAlert,
  Split,
  XCircle,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ActorRole, ExportBatchOut } from '../types/api'
import { api } from '../lib/api'
import { formatIDR, formatIDRCompact, formatMT, formatPercent, formatUSD } from '../lib/format'
import { CostComparisonChart } from './CostComparisonChart'
import { StatusBadge } from './StatusBadge'

interface Gate1MasterDetailProps {
  role: ActorRole
  onSwitchRole: (role: ActorRole) => void
  batches: ExportBatchOut[]
  initialBatchId?: string | null
  fxRateIdr: number
  dheThresholdUsd: number
  busyBatchId: string | null
  onGate1Decision: (batchId: string, decision: 'APPROVED' | 'REJECTED', note: string) => void
  onApplySafeSplit: (batchId: string) => void
  onNextStage: () => void
  onGoToPipeline: () => void
}

function plainVerdict(batch: ExportBatchOut, fobUsd: number): {
  tone: 'ok' | 'warn' | 'danger' | 'neutral'
  headline: string
  body: string
} {
  if (batch.status === 'LOCKED_GATE1') {
    return {
      tone: 'ok',
      headline: 'Penggabungan sudah disetujui dan terkunci',
      body: `Kontrak gabungan ini menghemat ${formatIDR(batch.net_saving_idr)}. Anda dapat langsung mengunduh dokumen PDF Dossier di bawah.`,
    }
  }
  if (batch.status === 'SPLIT_EXECUTED') {
    return {
      tone: 'neutral',
      headline: 'Sudah dipecah otomatis menjadi batch aman',
      body: `Silakan pilih batch baru ${batch.batch_id}-SAFE di daftar sebelah kiri untuk menyetujui penggabungan yang aman dari batas DHE.`,
    }
  }
  if (batch.status === 'REJECTED_GATE1') {
    return {
      tone: 'danger',
      headline: 'Penggabungan ditolak',
      body: 'Seluruh pesanan di dalam grup ini sudah dikembalikan ke daftar pesanan terbuka.',
    }
  }
  if (batch.recommendation === 'SPLIT_DHE_CLIFF') {
    return {
      tone: 'warn',
      headline: 'Jangan digabung semua: nilai ekspor melewati batas DHE USD 250.000',
      body: `Jika 4 pesanan ini digabung (${formatUSD(fobUsd)}), dana ekspor wajib ditahan 12 bulan dengan beban modal kerja ${formatIDR(batch.dhe_liquidity_cost_idr)}. Klik "Pecah Otomatis Jadi Aman" agar sistem memilih 3 pesanan aman di bawah batas DHE.`,
    }
  }
  if (batch.recommendation === 'KEEP_SEPARATE_PENALTY') {
    return {
      tone: 'danger',
      headline: 'Lebih baik dikirim terpisah: jadwal kapal terlalu mepet',
      body: `Menunggu penggabungan memicu risiko denda keterlambatan dan biaya simpan ${formatIDR(batch.delay_penalty_idr + batch.storage_cost_idr)}, lebih besar daripada penghematan kontrak ${formatIDR(batch.gross_saving_idr)}.`,
    }
  }
  return {
    tone: 'ok',
    headline: `Layak digabung: Anda menghemat ${formatIDR(batch.net_saving_idr)}`,
    body: `Semua ${batch.order_count} pesanan cocok (pembeli, produk, dan pelabuhan sama), jadwal kapal aman, dan total nilai (${formatUSD(fobUsd)}) berada di bawah batas tahan dana DHE USD 250.000.`,
  }
}

export function Gate1MasterDetail({
  role,
  onSwitchRole,
  batches,
  initialBatchId,
  fxRateIdr,
  dheThresholdUsd,
  busyBatchId,
  onGate1Decision,
  onApplySafeSplit,
  onNextStage,
  onGoToPipeline,
}: Gate1MasterDetailProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialBatchId ?? null)
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'ACTIONABLE' | 'LOCKED'>('ALL')
  const [note, setNote] = useState('')
  const [showMathDetails, setShowMathDetails] = useState(false)
  const [showChart, setShowChart] = useState(false)
  const [showHistorical, setShowHistorical] = useState(false)

  // Separate Gate 1 pre-shipment batches from SCN-03/SCN-07 historical batches that belong in Gate 2
  const gate1Batches = batches.filter(
    (b) => b.scenario_id !== 'SCN-03' && b.scenario_id !== 'SCN-07',
  )
  const historicalBatches = batches.filter(
    (b) => b.scenario_id === 'SCN-03' || b.scenario_id === 'SCN-07',
  )
  const baseList = showHistorical ? batches : gate1Batches
  const visibleList = baseList.filter((b) => {
    if (queueFilter === 'ACTIONABLE') {
      return b.status === 'PENDING_GATE1' || b.status === 'SPLIT_RECOMMENDED'
    }
    if (queueFilter === 'LOCKED') {
      return b.status === 'LOCKED_GATE1'
    }
    return true
  })

  useEffect(() => {
    if (initialBatchId) {
      setSelectedId(initialBatchId)
    }
  }, [initialBatchId])

  const sortedList = [...visibleList].sort((a, b) => {
    const rank = (item: ExportBatchOut) => {
      if (item.status === 'SPLIT_RECOMMENDED' && item.recommendation === 'SPLIT_DHE_CLIFF') return 0
      if (item.status === 'PENDING_GATE1') return 1
      if (item.status === 'SPLIT_RECOMMENDED') return 2
      if (item.status === 'LOCKED_GATE1') return 3
      if (item.status === 'SPLIT_EXECUTED') return 5
      return 4
    }
    return rank(a) - rank(b)
  })

  useEffect(() => {
    if (sortedList.length === 0) {
      setSelectedId(null)
      return
    }
    if (!selectedId || !sortedList.some((b) => b.batch_id === selectedId)) {
      setSelectedId(sortedList[0].batch_id)
    }
  }, [sortedList, selectedId])

  const selected = sortedList.find((b) => b.batch_id === selectedId) ?? sortedList[0] ?? null

  if (sortedList.length === 0) {
    return (
      <div className="sn-card p-8 text-center">
        <p className="font-display-editorial text-xl font-medium text-sn-ink">
          Belum ada usulan penggabungan kontrak
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-sn-ink-secondary">
          Kembali ke menu <strong>1. Pesanan & AI</strong> lalu klik{' '}
          <strong>Analisis dengan AI</strong> agar sistem mengevaluasi pesanan terbuka.
        </p>
        <button
          type="button"
          onClick={onGoToPipeline}
          className="sn-btn-primary mt-5 inline-flex h-11 cursor-pointer items-center gap-2 px-5 text-sm font-medium"
        >
          <span>Ke Menu Pesanan & AI</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    )
  }

  const fobUsd = selected && fxRateIdr > 0 ? selected.total_fob_idr / fxRateIdr : 0
  const dhePct = Math.min(100, Math.round((fobUsd / Math.max(dheThresholdUsd, 1)) * 100))
  const verdict = selected ? plainVerdict(selected, fobUsd) : null
  const isBusy = selected ? busyBatchId === selected.batch_id : false
  const canSafeSplit =
    selected?.status === 'SPLIT_RECOMMENDED' && selected.recommendation === 'SPLIT_DHE_CLIFF'
  const canDecide =
    selected && (selected.status === 'PENDING_GATE1' || selected.status === 'SPLIT_RECOMMENDED')

  return (
    <div className="space-y-5 pb-8">
      {/* Top Stage Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-sn-pine">
            Tahap 2 · Persetujuan Penggabungan Kontrak (Gate 1)
          </p>
          <h1 className="font-display-editorial mt-1 text-2xl font-medium text-sn-ink sm:text-3xl">
            Pilih satu pengiriman di kiri untuk meninjau dan memutuskan
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg border border-sn-border bg-sn-surface p-0.5 text-xs">
            {(
              [
                ['ALL', 'Semua'],
                ['ACTIONABLE', 'Perlu Aksi'],
                ['LOCKED', 'Terkunci'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setQueueFilter(key)}
                className={`min-h-8 cursor-pointer rounded-md px-2.5 font-medium transition-colors ${
                  queueFilter === key
                    ? 'bg-sn-pine text-sn-pine-fg'
                    : 'text-sn-ink-secondary hover:text-sn-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowChart((prev) => !prev)}
            className="sn-btn-secondary inline-flex h-10 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
          >
            <BarChart3 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{showChart ? 'Tutup Grafik' : 'Grafik Biaya'}</span>
          </button>
          {historicalBatches.length > 0 ? (
            <button
              type="button"
              onClick={() => setShowHistorical((prev) => !prev)}
              className="sn-btn-secondary inline-flex h-10 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
            >
              <span>
                {showHistorical
                  ? 'Sembunyikan Batch Lama'
                  : `Batch Lama (${historicalBatches.length})`}
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Role notice if currently Finance Controller */}
      {role !== 'COMMERCIAL_MANAGER' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sn-warn-border bg-sn-warn-bg px-4 py-3 text-xs text-sn-warn-fg sm:text-sm">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>
              Peran Anda sekarang <strong>Tim Keuangan (Gate 2)</strong>. Keputusan Gate 1 hanya
              bisa dilakukan oleh <strong>Manajer Komersial</strong> (Anda tetap dapat mengklik
              tombol untuk melihat blokir keamanan 403).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSwitchRole('COMMERCIAL_MANAGER')}
            className="sn-btn-secondary inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Pindah ke Manajer Komersial</span>
          </button>
        </div>
      ) : null}

      {/* Optional Chart Drawer */}
      {showChart ? <CostComparisonChart batches={sortedList} /> : null}

      {/* MASTER-DETAIL SPLIT (Mercury / Ramp Pattern) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* MASTER LIST (Left 4 cols): Crisp clickable shipment rows */}
        <div
          role="listbox"
          aria-label="Daftar usulan pengiriman Gate 1"
          className="sn-card divide-y divide-sn-border overflow-hidden lg:col-span-4"
        >
          <div className="bg-sn-canvas px-4 py-3 text-xs font-semibold text-sn-ink-muted">
            Antrean Keputusan ({sortedList.length})
          </div>
          {sortedList.map((b) => {
            const isSelected = selected?.batch_id === b.batch_id
            return (
              <button
                key={b.batch_id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedId(b.batch_id)
                  setNote('')
                  setShowMathDetails(false)
                }}
                className={`block w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-l-4 border-l-sn-pine bg-sn-subtle'
                    : 'border-l-4 border-l-transparent bg-sn-surface hover:bg-sn-canvas'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold text-sn-ink">
                    {b.buyer_name.replace(' (Sintetis)', '')}
                  </p>
                  <span
                    className={`font-mono-num shrink-0 text-xs font-semibold ${
                      b.net_saving_idr > 0
                        ? 'text-sn-ok-fg'
                        : b.net_saving_idr < 0
                          ? 'text-sn-danger-fg'
                          : 'text-sn-ink-muted'
                    }`}
                  >
                    {formatIDRCompact(b.net_saving_idr)}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-sn-ink-muted">
                  {b.port_dest} · {b.order_count} pesanan
                </p>
                <div className="mt-2">
                  <StatusBadge status={b.status} compact />
                </div>
              </button>
            )
          })}
        </div>

        {/* DETAIL PANE (Right 8 cols): Focused 1-item decision sheet */}
        {selected && verdict ? (
          <article className="sn-manifest-sheet overflow-hidden lg:col-span-8">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sn-border bg-sn-canvas px-5 py-4 sm:px-6">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-num text-xs font-semibold text-sn-pine">
                    {selected.batch_id}
                  </span>
                  <span className="text-xs text-sn-ink-muted">·</span>
                  <span className="text-xs text-sn-ink-muted">{selected.port_dest}</span>
                </div>
                <h2 className="mt-1 text-xl font-semibold text-sn-ink">
                  {selected.buyer_name}
                </h2>
                <p className="mt-0.5 text-xs text-sn-ink-muted">
                  {selected.order_count} pesanan CPO · {formatMT(selected.total_qty_mt)} · Total FOB{' '}
                  <span className="font-mono-num text-sn-ink">
                    {formatIDR(selected.total_fob_idr)} ({formatUSD(fobUsd)})
                  </span>
                </p>
              </div>
              <StatusBadge status={selected.status} />
            </div>

            <div className="space-y-5 p-5 sm:p-6">
              {/* 1. Plain-Language AI Recommendation Box */}
              <div
                className={`rounded-lg border p-4 text-sm ${
                  verdict.tone === 'ok'
                    ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                    : verdict.tone === 'warn'
                      ? 'border-sn-warn-border bg-sn-warn-bg text-sn-warn-fg'
                      : verdict.tone === 'danger'
                        ? 'border-sn-danger-border bg-sn-danger-bg text-sn-danger-fg'
                        : 'border-sn-border bg-sn-subtle text-sn-ink-secondary'
                }`}
              >
                <p className="font-semibold">{verdict.headline}</p>
                <p className="mt-1 text-xs leading-relaxed sm:text-sm">{verdict.body}</p>
              </div>

              {/* 2. Three Big Scannable Numbers */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                  <p className="text-xs text-sn-ink-muted">Biaya jika dikirim terpisah</p>
                  <p className="font-mono-num mt-1 whitespace-nowrap text-lg font-semibold text-sn-ink">
                    {formatIDR(selected.separate_dsi_fee_idr)}
                  </p>
                </div>
                <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                  <p className="text-xs text-sn-ink-muted">Biaya jika digabung 1 batch</p>
                  <p className="font-mono-num mt-1 whitespace-nowrap text-lg font-semibold text-sn-ink">
                    {formatIDR(selected.batched_dsi_fee_idr)}
                  </p>
                </div>
                <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                  <p className="text-xs text-sn-ink-muted">Dampak bersih ke kas</p>
                  <p
                    className={`font-mono-num mt-1 whitespace-nowrap text-lg font-semibold ${
                      selected.net_saving_idr > 0
                        ? 'text-sn-ok-fg'
                        : selected.net_saving_idr < 0
                          ? 'text-sn-danger-fg'
                          : 'text-sn-ink'
                    }`}
                  >
                    {formatIDR(selected.net_saving_idr, true)}
                  </p>
                </div>
              </div>

              {/* 3. Simple Visual DHE Gauge */}
              <div className="sn-inset-warm p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-sn-ink-secondary">
                    Batas Tahan Dana Ekspor (DHE SDA USD 250.000)
                  </span>
                  <span
                    className={`font-mono-num font-semibold ${
                      selected.dhe_lock_flag ? 'text-sn-warn-fg' : 'text-sn-ok-fg'
                    }`}
                  >
                    {formatUSD(fobUsd)} / {formatUSD(dheThresholdUsd)}
                  </span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-sn-border">
                  <div
                    className={`h-full rounded-full ${
                      selected.dhe_lock_flag ? 'bg-sn-warn-fg' : 'bg-sn-pine'
                    }`}
                    style={{ width: `${dhePct}%` }}
                  />
                </div>
              </div>

              {/* 4. PRIMARY ACTION AREA (Immediately visible without scrolling!) */}
              <div className="rounded-lg border border-sn-border bg-sn-canvas p-4">
                {canSafeSplit ? (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="text-xs text-sn-ink-secondary">
                      <p className="font-semibold text-sn-ink">Aksi yang disarankan:</p>
                      <p className="mt-0.5">
                        Pecah menjadi 3 pesanan aman di bawah USD 250 ribu (solver PuLP MILP) dan
                        kembalikan 1 sisa pesanan ke daftar terbuka.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onApplySafeSplit(selected.batch_id)}
                      className="sn-btn-primary inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 px-4 text-sm font-medium"
                    >
                      <Split className="h-4 w-4" strokeWidth={1.75} />
                      <span>
                        {isBusy ? 'Memecah Batch...' : 'Pecah Otomatis Jadi Aman (MILP)'}
                      </span>
                    </button>
                  </div>
                ) : canDecide ? (
                  <div className="space-y-3">
                    <input
                      type="text"
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Tambahkan catatan keputusan (opsional)"
                      aria-label={`Catatan keputusan untuk ${selected.batch_id}`}
                      className="h-11 w-full rounded-md border border-sn-border-strong bg-sn-surface px-3 text-sm text-sn-ink placeholder:text-sn-ink-muted focus:border-sn-ring focus:outline-none focus:ring-2 focus:ring-sn-ring/30"
                    />
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onGate1Decision(
                            selected.batch_id,
                            'APPROVED',
                            note || 'Disetujui sesuai analisis penghematan dan keamanan DHE.',
                          )
                        }
                        className="sn-btn-approve inline-flex h-11 cursor-pointer items-center gap-2 px-4 text-sm font-medium"
                      >
                        <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                        <span>{isBusy ? 'Menyimpan...' : 'Setujui & Kunci Gate 1'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          onGate1Decision(
                            selected.batch_id,
                            'REJECTED',
                            note || 'Ditolak di Gate 1; pesanan dikirim terpisah.',
                          )
                        }
                        className="sn-btn-danger inline-flex h-11 cursor-pointer items-center gap-1.5 px-4 text-sm font-medium"
                      >
                        <XCircle className="h-4 w-4" strokeWidth={1.75} />
                        <span>Tolak Penggabungan</span>
                      </button>
                    </div>
                  </div>
                ) : selected.dossier_available ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs font-medium text-sn-ok-fg">
                      <Lock className="h-4 w-4" strokeWidth={1.75} />
                      <span>Terkunci di Gate 1. Laporan PDF resmi siap diunduh.</span>
                    </span>
                    <a
                      href={api.getDossierUrl(selected.batch_id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sn-btn-primary inline-flex h-10 items-center gap-2 px-4 text-xs font-medium no-underline"
                    >
                      <Download className="h-4 w-4" strokeWidth={1.75} />
                      <span>Unduh PDF Dossier</span>
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-sn-ink-muted">
                    Status akhir batch ini sudah tersimpan di riwayat audit.
                  </p>
                )}
              </div>

              {/* 5. Progressive Disclosure: Detailed Math Breakdown (Collapsed by default!) */}
              <div className="border-t border-sn-border pt-3">
                <button
                  type="button"
                  onClick={() => setShowMathDetails((prev) => !prev)}
                  className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sn-ink-secondary hover:text-sn-pine"
                >
                  {showMathDetails ? (
                    <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>
                    {showMathDetails
                      ? 'Sembunyikan rincian hitungan & skor risiko ML'
                      : 'Lihat rincian hitungan lengkap & skor risiko keterlambatan'}
                  </span>
                </button>

                {showMathDetails ? (
                  <div className="mt-3 space-y-3 rounded-lg border border-sn-border bg-sn-canvas p-4 text-xs">
                    <dl className="space-y-2">
                      <div className="flex justify-between gap-2">
                        <dt className="text-sn-ink-secondary">Penghematan biaya tetap (kotor)</dt>
                        <dd className="font-mono-num whitespace-nowrap font-medium text-sn-ok-fg">
                          {formatIDR(selected.gross_saving_idr, true)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-sn-ink-secondary">
                          Estimasi denda telat & biaya simpan tangki
                        </dt>
                        <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                          {formatIDR(-(selected.delay_penalty_idr + selected.storage_cost_idr))}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-sn-ink-secondary">Beban likuiditas DHE (3,5%/thn)</dt>
                        <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                          {formatIDR(-selected.dhe_liquidity_cost_idr)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="text-sn-ink-secondary">
                          Prediksi risiko terlambat kapal (ML lokal)
                        </dt>
                        <dd className="font-mono-num whitespace-nowrap font-medium text-sn-ink">
                          {formatPercent(selected.ml_delay_risk_score)} (
                          {selected.ml_delay_risk_score.toFixed(2)})
                        </dd>
                      </div>
                    </dl>

                    {selected.compliance_flags.length > 0 ? (
                      <div className="rounded border border-sn-warn-border bg-sn-warn-bg p-2.5 text-sn-warn-fg">
                        <p className="flex items-center gap-1.5 font-semibold">
                          <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Peringatan Regulasi</span>
                        </p>
                        <ul className="mt-1 space-y-1">
                          {selected.compliance_flags.map((f, i) => (
                            <li key={i}>• {f}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </article>
        ) : null}
      </div>

      {/* Clear Next-Stage Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sn-border bg-sn-surface px-5 py-3.5">
        <p className="text-xs text-sn-ink-secondary sm:text-sm">
          Sudah selesai meninjau Gate 1? Lanjutkan untuk mengecek uang masuk dari bank.
        </p>
        <button
          type="button"
          onClick={onNextStage}
          className="sn-btn-primary inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 px-4 text-xs font-medium sm:text-sm"
        >
          <span>Lanjut ke 3. Cek Dana Bank</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
