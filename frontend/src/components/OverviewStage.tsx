import {
  Activity,
  AlertOctagon,
  ArrowRight,
  CheckCircle2,
  Database,
  Play,
  ShieldAlert,
  Split,
  Terminal,
} from 'lucide-react'
import type {
  AgentRunResponse,
  ExportBatchOut,
  ExportOrderOut,
  HealthResponse,
  SettlementRecordOut,
  WorkspaceTab,
} from '../types/api'
import { formatIDR, formatIDRCompact } from '../lib/format'
import { CostComparisonChart } from './CostComparisonChart'
import { StatusBadge } from './StatusBadge'

interface OverviewStageProps {
  health: HealthResponse | null
  orders: ExportOrderOut[]
  batches: ExportBatchOut[]
  settlements: SettlementRecordOut[]
  agentRun: AgentRunResponse | null
  runningAgent: boolean
  loadingScenario: boolean
  onRunAgent: () => void
  onLoadExtended: () => void
  onOpenTrace: () => void
  onNavigate: (tab: WorkspaceTab) => void
  onInspectBatch: (batchId: string) => void
  onInspectSettlement: (settlementId: string) => void
}

export function OverviewStage({
  health,
  orders,
  batches,
  settlements,
  agentRun,
  runningAgent,
  loadingScenario,
  onRunAgent,
  onLoadExtended,
  onOpenTrace,
  onNavigate,
  onInspectBatch,
  onInspectSettlement,
}: OverviewStageProps) {
  const preShipmentBatches = batches.filter(
    (b) => b.scenario_id !== 'SCN-03' && b.scenario_id !== 'SCN-07',
  )
  const pendingGate1 = preShipmentBatches.filter(
    (b) => b.status === 'PENDING_GATE1' || b.status === 'SPLIT_RECOMMENDED',
  )
  const actionableSettlements = settlements.filter(
    (s) => !['RECONCILED', 'DISPUTE_OPENED', 'MANUAL_HOLD'].includes(s.status),
  )

  const totalFobIdr = orders.reduce((acc, o) => acc + o.fob_value_idr, 0)
  const potentialNetSaving = preShipmentBatches
    .filter((b) => b.status !== 'SPLIT_EXECUTED' && b.net_saving_idr > 0)
    .reduce((acc, b) => acc + b.net_saving_idr, 0)

  const isGeminiLive =
    agentRun?.mode === 'gemini_function_calling' || health?.llm_mode === 'gemini'

  const batchLookup = new Map(batches.map((b) => [b.batch_id, b]))

  return (
    <div className="space-y-6 pb-8">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold text-sn-pine">Ringkasan Operasional</p>
          <h1 className="font-display-editorial mt-1 text-2xl font-medium text-sn-ink sm:text-3xl">
            Pusat kendali ekspor CPO dan rekonsiliasi dana
          </h1>
          <p className="mt-1 text-sm text-sn-ink-secondary">
            Pantau antrean persetujuan Gate 1, selisih pembayaran bank Gate 2, dan status AI Agent
            dari satu layar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onLoadExtended}
            disabled={loadingScenario || runningAgent}
            className="sn-btn-secondary inline-flex h-10 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-medium"
          >
            <Database className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
            <span>{loadingScenario ? 'Memuat...' : 'Muat Dataset 36 PO'}</span>
          </button>
          <button
            type="button"
            onClick={onRunAgent}
            disabled={runningAgent || loadingScenario}
            className="sn-btn-primary inline-flex h-10 cursor-pointer items-center gap-1.5 px-4 text-xs font-medium"
          >
            <Play className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{runningAgent ? 'Menjalankan AI...' : 'Jalankan Agen AI'}</span>
          </button>
        </div>
      </div>

      {/* 4 Crisp Tabular KPI Cards (Mercury / Ramp style: numbers only, zero filler) */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <div className="sn-card p-4">
          <p className="text-xs text-sn-ink-muted">Total Pesanan Aktif</p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-sn-ink">
            {orders.length} PO
          </p>
          <p className="font-mono-num mt-1 text-xs text-sn-ink-secondary">
            FOB {formatIDRCompact(totalFobIdr)}
          </p>
        </div>

        <div className="sn-card p-4">
          <p className="text-xs text-sn-ink-muted">Estimasi Hemat Bersih</p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-sn-ok-fg">
            {formatIDRCompact(potentialNetSaving)}
          </p>
          <p className="mt-1 text-xs text-sn-ink-secondary">
            Dari {preShipmentBatches.filter((b) => b.net_saving_idr > 0).length} batch layak gabung
          </p>
        </div>

        <div className="sn-card p-4">
          <p className="text-xs text-sn-ink-muted">Antrean Gate 1</p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-sn-ink">
            {pendingGate1.length} batch
          </p>
          <p className="mt-1 text-xs text-sn-warn-fg">
            {pendingGate1.filter((b) => b.recommendation === 'SPLIT_DHE_CLIFF').length} perlu pecah
            DHE
          </p>
        </div>

        <div className="sn-card p-4">
          <p className="text-xs text-sn-ink-muted">Antrean Gate 2</p>
          <p className="font-mono-num mt-1.5 text-2xl font-semibold text-sn-ink">
            {actionableSettlements.length} transaksi
          </p>
          <p className="mt-1 text-xs text-sn-danger-fg">
            {
              actionableSettlements.filter(
                (s) =>
                  s.classification === 'ANOMALY_FLAGGED_GATE2' ||
                  s.classification === 'NEED_MANUAL_REVIEW',
              ).length
            }{' '}
            anomali / refusal
          </p>
        </div>
      </div>

      {/* Asymmetric 12-Col Split: Left Exception Queue (Mercury Tasks) + Right AI Transparency Card (Numeric) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left 7 Cols: Unified Exception & Action Queue */}
        <section aria-label="Antrean tindakan prioritas" className="sn-card overflow-hidden lg:col-span-7">
          <div className="flex items-center justify-between border-b border-sn-border bg-sn-canvas px-5 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-sn-ink">Perlu Tindakan Anda</h2>
              <p className="text-xs text-sn-ink-muted">
                Klik satu item untuk langsung membuka layar keputusan Gate 1 atau Gate 2
              </p>
            </div>
            <span className="font-mono-num rounded-full border border-sn-border bg-sn-surface px-2.5 py-0.5 text-xs font-medium text-sn-ink-secondary">
              {pendingGate1.length + actionableSettlements.length} tugas
            </span>
          </div>

          <div className="divide-y divide-sn-border">
            {pendingGate1.length === 0 && actionableSettlements.length === 0 ? (
              <div className="p-6 text-center">
                <CheckCircle2 className="mx-auto h-6 w-6 text-sn-ok-fg" strokeWidth={1.75} />
                <p className="mt-2 text-sm font-medium text-sn-ink">
                  Belum ada antrean tertunda
                </p>
                <p className="mt-1 text-xs text-sn-ink-secondary">
                  Jalankan Agen AI atau tambah PO custom di menu Pesanan & Custom untuk melihat
                  usulan baru.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('pipeline')}
                  className="sn-btn-secondary mt-3 inline-flex h-9 cursor-pointer items-center gap-1.5 px-3.5 text-xs font-medium"
                >
                  <span>Buka Pesanan & Custom</span>
                  <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            ) : (
              <>
                {pendingGate1.map((b) => {
                  const isDhe = b.recommendation === 'SPLIT_DHE_CLIFF'
                  return (
                    <button
                      key={b.batch_id}
                      type="button"
                      onClick={() => onInspectBatch(b.batch_id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-sn-canvas"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isDhe
                              ? 'bg-sn-warn-bg text-sn-warn-fg'
                              : 'bg-sn-subtle text-sn-pine'
                          }`}
                        >
                          <Split className="h-4 w-4" strokeWidth={1.75} />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-sn-ink">
                            Gate 1 · {b.buyer_name.replace(' (Sintetis)', '')}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-sn-ink-muted">
                            {b.port_dest} · {b.order_count} PO ·{' '}
                            {isDhe
                              ? 'Melewati batas DHE, perlu Pecah MILP'
                              : `Dampak bersih ${formatIDR(b.net_saving_idr, true)}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={b.status} compact />
                        <ArrowRight className="h-4 w-4 text-sn-ink-muted" strokeWidth={1.75} />
                      </div>
                    </button>
                  )
                })}

                {actionableSettlements.map((s) => {
                  const linked = batchLookup.get(s.batch_id)
                  const title = linked
                    ? `${linked.buyer_name.replace(' (Sintetis)', '')} · ${linked.port_dest}`
                    : s.settlement_id
                  const isRefusal =
                    s.status === 'NEED_MANUAL_REVIEW' || s.classification === 'NEED_MANUAL_REVIEW'
                  const badge = s.status === 'PENDING_RECONCILE' ? s.status : (s.classification ?? s.status)

                  return (
                    <button
                      key={s.settlement_id}
                      type="button"
                      onClick={() => onInspectSettlement(s.settlement_id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-3 px-5 py-3.5 text-left transition-colors hover:bg-sn-canvas"
                    >
                      <div className="flex min-w-0 items-start gap-3">
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isRefusal
                              ? 'bg-sn-danger-bg text-sn-danger-fg'
                              : s.classification === 'ANOMALY_FLAGGED_GATE2'
                                ? 'bg-sn-danger-bg text-sn-danger-fg'
                                : 'bg-sn-ok-bg text-sn-ok-fg'
                          }`}
                        >
                          {isRefusal ? (
                            <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                          ) : (
                            <AlertOctagon className="h-4 w-4" strokeWidth={1.75} />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-sn-ink">
                            Gate 2 · {title}
                          </p>
                          <p className="font-mono-num mt-0.5 truncate text-xs text-sn-ink-muted">
                            {s.settlement_id} · Selisih{' '}
                            {formatIDR(s.unexplained_variance_idr, true)}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <StatusBadge status={badge} compact />
                        <ArrowRight className="h-4 w-4 text-sn-ink-muted" strokeWidth={1.75} />
                      </div>
                    </button>
                  )
                })}
              </>
            )}
          </div>
        </section>

        {/* Right 5 Cols: Numeric-Style AI Agent & Privacy Transparency Card */}
        <section aria-label="Status AI Agent dan Privasi" className="sn-card p-5 lg:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-sn-ink">Status AI Agent & Privasi</h2>
              <p className="mt-0.5 text-xs text-sn-ink-muted">
                Orkestrator di backend/app/agent/orchestrator.py
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                isGeminiLive
                  ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                  : 'border-sn-border-strong bg-sn-canvas text-sn-ink-secondary'
              }`}
            >
              <Terminal className="h-3 w-3" strokeWidth={1.75} />
              <span>{isGeminiLive ? 'Gemini Live' : 'Fallback Lokal'}</span>
            </span>
          </div>

          <div className="sn-inset-warm mt-4 p-3.5 text-xs leading-relaxed text-sn-ink-secondary">
            {isGeminiLive ? (
              <p>
                <strong className="text-sn-ok-fg">Gemini Function Calling aktif.</strong> Model
                memanggil tool lokal dengan seluruh nama pembeli dan NPWP disamarkan menjadi token
                anonim.
              </p>
            ) : (
              <p>
                <strong className="text-sn-ink">Mode Fallback Lokal Deterministik aktif.</strong>{' '}
                Karena <span className="font-mono-num">GEMINI_API_KEY</span> di{' '}
                <span className="font-mono-num">backend/.env</span> masih kosong, seluruh 7 tool
                (MILP, ML, Guardrail, Privacy Masker) tetap jalan lokal agar demo anti-gagal. Isi
                API key kapan saja untuk beralih ke Gemini Live.
              </p>
            )}
          </div>

          {agentRun ? (
            <div className="mt-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-num rounded border border-sn-border bg-sn-canvas px-2 py-1 text-sn-ink">
                  Tools {agentRun.steps.length}
                </span>
                <span className="font-mono-num rounded border border-sn-ok-border bg-sn-ok-bg px-2 py-1 text-sn-ok-fg">
                  {agentRun.privacy_redactions_count} PII disamarkan
                </span>
                <span
                  className={`font-mono-num rounded border px-2 py-1 ${
                    agentRun.guardrail_status === 'SANITIZED'
                      ? 'border-sn-warn-border bg-sn-warn-bg text-sn-warn-fg'
                      : 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                  }`}
                >
                  Guardrail {agentRun.guardrail_status}
                </span>
              </div>

              <p className="text-xs leading-relaxed text-sn-ink-secondary">
                {agentRun.executive_summary}
              </p>
            </div>
          ) : (
            <p className="mt-4 text-xs text-sn-ink-muted">
              Belum ada jejak eksekusi pada sesi ini. Klik tombol Jalankan Agen AI di atas.
            </p>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-sn-border pt-4">
            <button
              type="button"
              onClick={onOpenTrace}
              className="sn-btn-secondary inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
            >
              <Activity className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
              <span>Inspect Trace & Payload</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="inline-flex h-9 cursor-pointer items-center gap-1 px-2 text-xs font-medium text-sn-pine hover:underline"
            >
              <span>Ubah Instruksi / PO Custom</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          </div>
        </section>
      </div>

      {/* Single Authoritative Chart */}
      {preShipmentBatches.length > 0 ? <CostComparisonChart batches={preShipmentBatches} /> : null}
    </div>
  )
}
