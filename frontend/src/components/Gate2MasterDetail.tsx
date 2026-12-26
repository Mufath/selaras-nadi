import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  FileWarning,
  PauseCircle,
  Send,
  ShieldAlert,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ActorRole, ExportBatchOut, SettlementRecordOut } from '../types/api'
import { formatIDR, formatIDRCompact, formatPercent } from '../lib/format'
import { StatusBadge } from './StatusBadge'

interface Gate2MasterDetailProps {
  role: ActorRole
  onSwitchRole: (role: ActorRole) => void
  settlements: SettlementRecordOut[]
  batches: ExportBatchOut[]
  initialSettlementId?: string | null
  confidenceThreshold: number
  busySettlementId: string | null
  onGate2Decision: (
    settlementId: string,
    decision: 'APPROVED' | 'DISPUTE_CLAIM' | 'HOLD_MANUAL',
    note: string,
    webhookUrl: string,
  ) => void
  onNextStage: () => void
  onGoToPipeline: () => void
}

function getFriendlySettlementTitle(
  s: SettlementRecordOut,
  batchLookup: Map<string, ExportBatchOut>,
): string {
  const linked = batchLookup.get(s.batch_id)
  if (linked) {
    return `${linked.buyer_name.replace(' (Sintetis)', '')} · ${linked.port_dest}`
  }
  if (s.settlement_id.includes('ANOM')) return 'Straits Oleochemicals · Singapore'
  if (s.settlement_id.includes('REFUSAL')) return 'Formosa Palm Refinery · Kaohsiung'
  return s.settlement_id
}

function DocPill({ label, present }: { label: string; present: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium ${
        present
          ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
          : 'border-sn-danger-border bg-sn-danger-bg text-sn-danger-fg'
      }`}
    >
      {present ? (
        <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
      ) : (
        <FileWarning className="h-3.5 w-3.5" strokeWidth={1.75} />
      )}
      <span>
        {label}: {present ? 'Ada' : 'Belum Ada'}
      </span>
    </span>
  )
}

export function Gate2MasterDetail({
  role,
  onSwitchRole,
  settlements,
  batches,
  initialSettlementId,
  confidenceThreshold,
  busySettlementId,
  onGate2Decision,
  onNextStage,
  onGoToPipeline,
}: Gate2MasterDetailProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSettlementId ?? null)
  const [note, setNote] = useState('')
  const [webhookUrl, setWebhookUrl] = useState('mock://finance-alerts')
  const [showBreakdown, setShowBreakdown] = useState(false)

  const batchLookup = new Map(batches.map((b) => [b.batch_id, b]))

  useEffect(() => {
    if (initialSettlementId) {
      setSelectedId(initialSettlementId)
    }
  }, [initialSettlementId])

  useEffect(() => {
    if (settlements.length === 0) {
      setSelectedId(null)
      return
    }
    if (!selectedId || !settlements.some((s) => s.settlement_id === selectedId)) {
      setSelectedId(settlements[0].settlement_id)
    }
  }, [settlements, selectedId])

  const selected = settlements.find((s) => s.settlement_id === selectedId) ?? settlements[0] ?? null

  if (!selected) {
    return (
      <div className="sn-card p-8 text-center">
        <p className="font-display-editorial text-xl font-medium text-sn-ink">
          Belum ada data pembayaran bank
        </p>
        <p className="mx-auto mt-2 max-w-md text-sm text-sn-ink-secondary">
          Muat skenario <strong>Semua Skenario</strong> atau <strong>SCN-03</strong> di menu{' '}
          <strong>1. Pesanan & AI</strong> lalu jalankan analisis.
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

  const isBusy = busySettlementId === selected.settlement_id
  const isFinalized = ['RECONCILED', 'DISPUTE_OPENED', 'MANUAL_HOLD'].includes(selected.status)
  const isPendingReconcile = selected.status === 'PENDING_RECONCILE'
  const isRefusal =
    selected.status === 'NEED_MANUAL_REVIEW' || selected.classification === 'NEED_MANUAL_REVIEW'
  const isAnomaly =
    selected.status === 'ANOMALY_FLAGGED_GATE2' ||
    selected.classification === 'ANOMALY_FLAGGED_GATE2'
  const badgeStatus =
    isFinalized || isPendingReconcile ? selected.status : (selected.classification ?? selected.status)

  return (
    <div className="space-y-5 pb-8">
      <div>
        <p className="text-xs font-semibold text-sn-pine">
          Tahap 3 · Cocokkan Uang Masuk Bank (Gate 2)
        </p>
        <h1 className="font-display-editorial mt-1 text-2xl font-medium text-sn-ink sm:text-3xl">
          Periksa pembayaran bermasalah dan tentukan tindak lanjutnya
        </h1>
      </div>

      {/* Role notice if currently Commercial Manager */}
      {role !== 'FINANCE_CONTROLLER' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sn-warn-border bg-sn-warn-bg px-4 py-3 text-xs text-sn-warn-fg sm:text-sm">
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>
              Peran Anda sekarang <strong>Manajer Komersial (Gate 1)</strong>. Persetujuan dana
              masuk & klaim sengketa khusus <strong>Tim Keuangan (Gate 2)</strong> (klik tombol
              aksi jika ingin menguji blokir keamanan 403).
            </span>
          </div>
          <button
            type="button"
            onClick={() => onSwitchRole('FINANCE_CONTROLLER')}
            className="sn-btn-secondary inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Pindah ke Tim Keuangan</span>
          </button>
        </div>
      ) : null}

      {/* MASTER-DETAIL SPLIT */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* MASTER LIST (Left 4 cols) */}
        <div
          role="listbox"
          aria-label="Daftar pembayaran masuk Gate 2"
          className="sn-card divide-y divide-sn-border overflow-hidden lg:col-span-4"
        >
          <div className="bg-sn-canvas px-4 py-3 text-xs font-semibold text-sn-ink-muted">
            Pembayaran Perlu Dicek ({settlements.length})
          </div>
          {settlements.map((s) => {
            const isSelected = selected.settlement_id === s.settlement_id
            const rowBadge = ['RECONCILED', 'DISPUTE_OPENED', 'MANUAL_HOLD', 'PENDING_RECONCILE'].includes(
              s.status,
            )
              ? s.status
              : (s.classification ?? s.status)

            return (
              <button
                key={s.settlement_id}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  setSelectedId(s.settlement_id)
                  setNote('')
                  setShowBreakdown(false)
                }}
                className={`block w-full cursor-pointer px-4 py-3.5 text-left transition-colors ${
                  isSelected
                    ? 'border-l-4 border-l-sn-pine bg-sn-subtle'
                    : 'border-l-4 border-l-transparent bg-sn-surface hover:bg-sn-canvas'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="min-w-0 truncate text-sm font-semibold text-sn-ink">
                    {getFriendlySettlementTitle(s, batchLookup)}
                  </p>
                  <span
                    className={`font-mono-num shrink-0 text-xs font-semibold ${
                      s.unexplained_variance_idr === 0 ? 'text-sn-ok-fg' : 'text-sn-danger-fg'
                    }`}
                  >
                    {formatIDRCompact(s.unexplained_variance_idr)}
                  </span>
                </div>
                <p className="font-mono-num mt-0.5 text-xs text-sn-ink-muted">
                  {s.settlement_id} · {s.batch_id}
                </p>
                <div className="mt-2">
                  <StatusBadge status={rowBadge} compact />
                </div>
              </button>
            )
          })}
        </div>

        {/* DETAIL PANE (Right 8 cols) */}
        <article className="sn-manifest-sheet overflow-hidden lg:col-span-8">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-sn-border bg-sn-canvas px-5 py-4 sm:px-6">
            <div>
              <p className="font-mono-num text-xs font-semibold text-sn-pine">
                {selected.settlement_id} · {selected.batch_id}
              </p>
              <h2 className="mt-1 text-xl font-semibold text-sn-ink">
                {getFriendlySettlementTitle(selected, batchLookup)}
              </h2>
              <p className="mt-0.5 text-xs text-sn-ink-muted">
                Kurs pencairan{' '}
                <span className="font-mono-num text-sn-ink">
                  Rp{selected.fx_rate_used.toLocaleString('id-ID')}/USD
                </span>
              </p>
            </div>
            <StatusBadge status={badgeStatus} />
          </div>

          <div className="space-y-5 p-5 sm:p-6">
            {/* 1. Plain-Language Diagnosis Box */}
            {isPendingReconcile ? (
              <div className="rounded-lg border border-sn-border bg-sn-subtle p-4 text-sm text-sn-ink-secondary">
                <p className="font-semibold text-sn-ink">Pembayaran ini belum dianalisis</p>
                <p className="mt-1 text-xs sm:text-sm">
                  Jalankan <strong>Analisis dengan AI</strong> di menu 1 agar sistem mencocokkan
                  kontrak, dokumen muatan, dan mutasi bank terlebih dahulu.
                </p>
              </div>
            ) : isRefusal ? (
              <div className="sn-badge-refusal rounded-lg p-4 text-sm">
                <p className="font-semibold">
                  Perlu Cek Manual: Sistem menolak menebak (Refusal &lt;{' '}
                  {formatPercent(confidenceThreshold)})
                </p>
                <p className="mt-1 text-xs leading-relaxed sm:text-sm">
                  Dokumen pendukung (CoA dan Invoice Final) belum lengkap, sehingga tingkat
                  keyakinan hanya {formatPercent(selected.match_confidence)}. Tim Keuangan wajib
                  memeriksa bukti asli atau menahan transaksi sementara.
                </p>
              </div>
            ) : isAnomaly ? (
              <div className="sn-variance-banner border border-sn-danger-border border-l-sn-danger-fg bg-sn-danger-bg p-4 text-sm text-sn-danger-fg">
                <p className="font-semibold">
                  Pembayaran kurang {formatIDR(Math.abs(selected.unexplained_variance_idr))} tidak
                  wajar
                </p>
                <p className="mt-1 text-xs leading-relaxed sm:text-sm">
                  Setelah dikurangi tarif PT DSI, biaya bank, dan selisih kurs, masih ada kekurangan
                  dana yang terdeteksi sebagai anomali oleh model lokal (skor{' '}
                  {selected.ml_anomaly_score.toFixed(2)}). Disarankan membuka klaim sengketa ke
                  pembeli.
                </p>
              </div>
            ) : !isFinalized && selected.classification === 'AUTO_MATCH_READY_GATE2' ? (
              <div className="sn-variance-banner border border-sn-ok-border border-l-sn-ok-fg bg-sn-ok-bg p-4 text-sm text-sn-ok-fg">
                <p className="font-semibold">
                  Pembayaran cocok 3-way tanpa selisih tak terjelaskan
                </p>
                <p className="mt-1 text-xs leading-relaxed sm:text-sm">
                  PEB, CoA, CoW, Invoice Final, dan mutasi rekening DHE sesuai (keyakinan{' '}
                  {formatPercent(selected.match_confidence)}). Tim Keuangan dapat langsung
                  menyetujui rekonsiliasi.
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-sn-ok-border bg-sn-ok-bg p-4 text-sm text-sn-ok-fg">
                <p className="font-semibold">Pembayaran telah diproses</p>
                <p className="mt-1 text-xs sm:text-sm">
                  Keputusan akhir sudah terkunci dan tercatat di riwayat audit SHA-256.
                </p>
              </div>
            )}

            {/* 2. Three Big Scannable Numbers */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                <p className="text-xs text-sn-ink-muted">Seharusnya masuk bank</p>
                <p className="font-mono-num mt-1 whitespace-nowrap text-lg font-semibold text-sn-ink">
                  {formatIDR(selected.expected_net_idr)}
                </p>
              </div>
              <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                <p className="text-xs text-sn-ink-muted">Uang diterima di bank</p>
                <p className="font-mono-num mt-1 whitespace-nowrap text-lg font-semibold text-sn-ink">
                  {formatIDR(selected.received_net_idr)}
                </p>
              </div>
              <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                <p className="text-xs text-sn-ink-muted">Selisih tak terjelaskan</p>
                <p
                  className={`font-mono-num mt-1 whitespace-nowrap text-lg font-semibold ${
                    Math.abs(selected.unexplained_variance_idr) > 0
                      ? 'text-sn-danger-fg'
                      : 'text-sn-ok-fg'
                  }`}
                >
                  {formatIDR(selected.unexplained_variance_idr, true)}
                </p>
              </div>
            </div>

            {/* 3. Visual 3-Document Checklist */}
            <div className="sn-inset-warm p-4">
              <p className="text-xs font-medium text-sn-ink-secondary">
                Kelengkapan 3 dokumen pencocokan (Keyakinan bukti:{' '}
                <strong className="font-mono-num text-sn-ink">
                  {formatPercent(selected.match_confidence)}
                </strong>
                )
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <DocPill label="Sertifikat Mutu (CoA)" present={selected.coa_present} />
                <DocPill label="Sertifikat Berat (CoW)" present={selected.cow_present} />
                <DocPill label="Invoice Final" present={selected.final_invoice_present} />
              </div>
            </div>

            {/* 4. Gate 2 Decision Bar */}
            {!isPendingReconcile && !isFinalized ? (
              <div className="space-y-3 rounded-lg border border-sn-border bg-sn-canvas p-4">
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Catatan Tim Keuangan (opsional)"
                    aria-label={`Catatan Gate 2 untuk ${selected.settlement_id}`}
                    className="h-11 rounded-md border border-sn-border-strong bg-sn-surface px-3 text-sm text-sn-ink placeholder:text-sn-ink-muted focus:border-sn-ring focus:outline-none focus:ring-2 focus:ring-sn-ring/30"
                  />
                  <input
                    type="text"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="mock://finance-alerts"
                    aria-label={`URL webhook untuk ${selected.settlement_id}`}
                    className="font-mono-num h-11 rounded-md border border-sn-border-strong bg-sn-surface px-3 text-xs text-sn-ink placeholder:text-sn-ink-muted focus:border-sn-ring focus:outline-none focus:ring-2 focus:ring-sn-ring/30"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onGate2Decision(
                        selected.settlement_id,
                        'DISPUTE_CLAIM',
                        note || 'Selisih kas tak terjelaskan; ajukan klaim ke pembeli.',
                        webhookUrl,
                      )
                    }
                    className="sn-btn-danger inline-flex h-11 cursor-pointer items-center gap-1.5 px-4 text-sm font-medium"
                  >
                    <Send className="h-4 w-4" strokeWidth={1.75} />
                    <span>Ajukan Klaim Sengketa</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onGate2Decision(
                        selected.settlement_id,
                        'APPROVED',
                        note || 'Cocok dengan mutasi rekening DHE.',
                        webhookUrl,
                      )
                    }
                    className="sn-btn-approve inline-flex h-11 cursor-pointer items-center gap-1.5 px-4 text-sm font-medium"
                  >
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                    <span>Setujui Rekonsiliasi</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() =>
                      onGate2Decision(
                        selected.settlement_id,
                        'HOLD_MANUAL',
                        note || 'Ditahan menunggu dokumen CoA & Invoice Final.',
                        webhookUrl,
                      )
                    }
                    className="sn-btn-secondary inline-flex h-11 cursor-pointer items-center gap-1.5 px-4 text-sm font-medium"
                  >
                    <PauseCircle className="h-4 w-4" strokeWidth={1.75} />
                    <span>Tahan Cek Manual</span>
                  </button>
                </div>
              </div>
            ) : selected.webhook_delivery ? (
              <div className="rounded-lg border border-sn-ok-border bg-sn-ok-bg p-3.5 text-xs text-sn-ok-fg">
                <p className="font-semibold">
                  Notifikasi Webhook Terkirim ({selected.webhook_delivery.mode})
                </p>
                <p className="font-mono-num mt-0.5">Target: {selected.webhook_delivery.target}</p>
              </div>
            ) : null}

            {/* 5. Progressive Disclosure: Detailed 3-Way Breakdown */}
            <div className="border-t border-sn-border pt-3">
              <button
                type="button"
                onClick={() => setShowBreakdown((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sn-ink-secondary hover:text-sn-pine"
              >
                {showBreakdown ? (
                  <ChevronUp className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ChevronDown className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>
                  {showBreakdown
                    ? 'Sembunyikan rincian potongan biaya & kurs'
                    : 'Lihat rincian potongan biaya, CoW, dan kurs'}
                </span>
              </button>

              {showBreakdown ? (
                <dl className="mt-3 space-y-2 rounded-lg border border-sn-border bg-sn-canvas p-4 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-sn-ink-secondary">Nilai Kontrak / PEB</dt>
                    <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                      {formatIDR(selected.peb_fob_idr)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-sn-ink-secondary">Invoice Final</dt>
                    <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                      {selected.final_invoice_idr !== null
                        ? formatIDR(selected.final_invoice_idr)
                        : 'Belum tersedia'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-sn-ink-secondary">Penyesuaian Berat (CoW)</dt>
                    <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                      {formatIDR(selected.cow_weight_adj_idr, true)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-sn-ink-secondary">Tarif PT DSI + Biaya Bank</dt>
                    <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                      {formatIDR(-(selected.dsi_total_fee_idr + selected.bank_fee_idr))}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-sn-ink-secondary">Selisih Kurs (FX)</dt>
                    <dd className="font-mono-num whitespace-nowrap text-sn-ink">
                      {formatIDR(selected.fx_variance_idr, true)}
                    </dd>
                  </div>
                </dl>
              ) : null}
            </div>
          </div>
        </article>
      </div>

      {/* Clear Next-Stage Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-sn-border bg-sn-surface px-5 py-3.5">
        <p className="text-xs text-sn-ink-secondary sm:text-sm">
          Langkah terakhir: periksa keaslian riwayat audit dan bukti penyamaran privasi AI.
        </p>
        <button
          type="button"
          onClick={onNextStage}
          className="sn-btn-primary inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 px-4 text-xs font-medium sm:text-sm"
        >
          <span>Lanjut ke 4. Audit & Privasi</span>
          <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </div>
    </div>
  )
}
