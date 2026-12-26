import { CheckCircle2, RefreshCw, Scale, ShieldAlert, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import type { AgentRunResponse, AuditLogOut, AuditVerifyResponse, PolicyRuleOut } from '../types/api'
import { formatIDR, formatPercent, formatUSD, formatWibTimestamp, roleLabel, shortHash } from '../lib/format'
import { AgentTracePanel } from './AgentTracePanel'
import { SlidingTabs } from './SlidingTabs'

interface AuditPolicyWorkspaceProps {
  auditLogs: AuditLogOut[]
  auditVerify: AuditVerifyResponse | null
  verifyingAudit: boolean
  onVerifyAudit: () => void
  policy: PolicyRuleOut | null
  agentRun: AgentRunResponse | null
  runningAgent: boolean
  onRunAgent: () => void
}

type SecuritySubTab = 'trace' | 'audit' | 'policy'

export function AuditPolicyWorkspace({
  auditLogs,
  auditVerify,
  verifyingAudit,
  onVerifyAudit,
  policy,
  agentRun,
  runningAgent,
  onRunAgent,
}: AuditPolicyWorkspaceProps) {
  const [subTab, setSubTab] = useState<SecuritySubTab>('audit')

  return (
    <div className="space-y-5 pb-8">
      <div>
        <p className="text-xs font-semibold text-sn-pine">Tahap 4 · Riwayat Audit & Privasi AI</p>
        <h1 className="font-display-editorial mt-1 text-2xl font-medium text-sn-ink sm:text-3xl">
          Buktikan keaslian riwayat dan keamanan data kontrak
        </h1>
        <p className="mt-1 text-sm text-sn-ink-secondary">
          Periksa apakah ada catatan yang diubah diam-diam, lihat data apa saja yang disamarkan
          sebelum dikirim ke AI, dan cek aturan tarif aktif.
        </p>
      </div>

      <SlidingTabs<SecuritySubTab>
        ariaLabel="Sub-menu audit dan privasi"
        activeId={subTab}
        onChange={setSubTab}
        items={[
          { id: 'audit', label: 'Cek Keaslian Audit', badge: auditLogs.length },
          {
            id: 'trace',
            label: 'Langkah & Privasi AI',
            badge: agentRun?.privacy_redactions_count,
          },
          { id: 'policy', label: 'Aturan Tarif 2027' },
        ]}
      />

      {subTab === 'trace' ? (
        <AgentTracePanel
          agentRun={agentRun}
          runningAgent={runningAgent}
          onRunAgent={onRunAgent}
        />
      ) : subTab === 'audit' ? (
        <div className="space-y-5">
          {/* SHA-256 Chain Verification Card */}
          <div className="sn-manifest-sheet p-5">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {auditVerify && !auditVerify.valid ? (
                    <ShieldAlert className="h-5 w-5 text-sn-danger-fg" strokeWidth={1.75} />
                  ) : (
                    <ShieldCheck className="h-5 w-5 text-sn-pine" strokeWidth={1.75} />
                  )}
                  <h2 className="text-lg font-semibold text-sn-ink">
                    Verifikasi Rantai Audit SHA-256
                  </h2>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-sn-ink-secondary">
                  Setiap persetujuan Gate 1, pemecahan MILP, dan keputusan Gate 2 saling terhubung
                  secara kriptografis. Klik tombol di samping untuk memeriksa keaslian seluruh log.
                </p>
              </div>

              <button
                type="button"
                onClick={onVerifyAudit}
                disabled={verifyingAudit}
                className="sn-btn-primary inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 px-4 text-sm font-medium"
              >
                <RefreshCw
                  className={`h-4 w-4 ${verifyingAudit ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                />
                <span>{verifyingAudit ? 'Memeriksa...' : 'Verifikasi Keaslian Riwayat'}</span>
              </button>
            </div>

            {auditVerify ? (
              <div
                className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs sm:text-sm ${
                  auditVerify.valid
                    ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                    : 'border-sn-danger-border bg-sn-danger-bg text-sn-danger-fg'
                }`}
              >
                <div className="flex items-center gap-2 font-medium">
                  {auditVerify.valid ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} />
                  ) : (
                    <ShieldAlert className="h-4 w-4 shrink-0" strokeWidth={2} />
                  )}
                  <span>
                    {auditVerify.valid
                      ? 'Seluruh catatan audit asli dan tidak pernah dimanipulasi.'
                      : auditVerify.message}
                  </span>
                </div>
                <span className="font-mono-num font-semibold">
                  {auditVerify.checked_records} catatan utuh
                </span>
              </div>
            ) : null}
          </div>

          {/* Audit Ledger Table */}
          <section
            aria-label="Riwayat audit SHA-256"
            className="rounded-xl border border-sn-border bg-sn-subtle p-3 pt-4 sm:p-4"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-1 pb-3">
              <h3 className="text-base font-semibold text-sn-ink">Riwayat Keputusan Terbaru</h3>
              <span className="font-mono-num text-xs text-sn-ink-muted">
                {auditLogs.length} catatan
              </span>
            </div>

            <div className="sn-scroll max-h-96 overflow-auto rounded-lg border border-sn-border bg-sn-surface">
              {auditLogs.length === 0 ? (
                <p className="p-6 text-center text-xs text-sn-ink-muted">
                  Belum ada riwayat audit tercatat.
                </p>
              ) : (
                <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                  <thead className="sticky top-0 z-10 border-b border-sn-border bg-sn-canvas text-sn-ink-muted">
                    <tr>
                      <th className="px-3 py-2.5 font-semibold">Kejadian & Peran</th>
                      <th className="px-3 py-2.5 font-semibold">Ringkasan</th>
                      <th className="px-3 py-2.5 font-semibold">Kode Hash SHA-256</th>
                      <th className="px-3 py-2.5 font-semibold">Waktu</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sn-border/70">
                    {auditLogs.map((log) => (
                      <tr key={log.log_id} className="hover:bg-sn-canvas/60">
                        <td className="px-3 py-2.5 align-top">
                          <p className="font-mono-num font-semibold text-sn-pine">
                            {log.event_type}
                          </p>
                          <p className="mt-0.5 text-sn-ink-muted">{roleLabel(log.actor_role)}</p>
                        </td>
                        <td className="px-3 py-2.5 align-top text-sn-ink-secondary">
                          <p className="leading-relaxed">{log.summary}</p>
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <p className="font-mono-num text-sn-ink-muted">
                            Prev: {shortHash(log.prev_hash)}
                          </p>
                          <p className="font-mono-num font-medium text-sn-ink">
                            Hash: {shortHash(log.entry_hash)}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 align-top text-sn-ink-muted">
                          {formatWibTimestamp(log.created_at_iso)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </div>
      ) : policy ? (
        <section className="sn-card p-5" aria-label="Aturan Regulasi Aktif">
          <div className="flex items-center gap-2">
            <Scale className="h-4 w-4 text-sn-pine" strokeWidth={1.75} />
            <h2 className="text-lg font-semibold text-sn-ink">
              Aturan Tarif & Kepatuhan ({policy.rule_id})
            </h2>
          </div>
          <p className="mt-1 text-xs text-sn-ink-muted">
            Dasar aturan: {policy.regulation_ref} · Berlaku mulai {policy.effective_date}
          </p>

          <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Biaya Tetap per Kontrak (PT DSI)</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-ink">
                {formatIDR(policy.fixed_fee_idr)}
              </dd>
            </div>
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Biaya Variabel PEB</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-ink">
                {formatPercent(policy.var_fee_pct, 2)} FOB (min. {formatIDR(policy.min_var_fee_idr)}
                )
              </dd>
            </div>
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Batas Tahan Dana DHE SDA</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-warn-fg">
                {formatUSD(policy.dhe_threshold_usd)} ({formatPercent(policy.dhe_retention_pct)},{' '}
                {policy.dhe_retention_months} bln)
              </dd>
            </div>
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Kurs Acuan Konversi</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-ink">
                {formatIDR(policy.fx_rate_idr)} / USD
              </dd>
            </div>
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Estimasi Beban Modal Kerja DHE</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-ink">
                {formatPercent(policy.dhe_opp_cost_rate, 1)} / tahun
              </dd>
            </div>
            <div className="sn-inset-warm p-3.5">
              <dt className="text-xs text-sn-ink-muted">Batas Tolak Tebak (Refusal)</dt>
              <dd className="font-mono-num mt-1 text-base font-semibold text-sn-danger-fg">
                Keyakinan bukti &lt; {formatPercent(policy.confidence_threshold)}
              </dd>
            </div>
          </dl>
        </section>
      ) : null}
    </div>
  )
}
