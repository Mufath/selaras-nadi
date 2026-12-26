import {
  Activity,
  CheckCircle2,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react'
import { Fragment, useState } from 'react'
import type { AgentRunResponse } from '../types/api'
import { SlidingTabs } from './SlidingTabs'

interface AgentTracePanelProps {
  agentRun: AgentRunResponse | null
  runningAgent: boolean
  onRunAgent: () => void
}

type TraceTab = 'steps' | 'privacy'

const TOKEN_SPLIT_RE = /(\[(?:BUYER|TAX|ACCT|CONTRACT|EMAIL|PHONE)_\d{2}\])/g

function HighlightedMaskedJson({ payload }: { payload: Record<string, unknown> }) {
  const formatted = JSON.stringify(payload, null, 2)
  const parts = formatted.split(TOKEN_SPLIT_RE)

  return (
    <pre className="sn-scroll font-mono-num max-h-[440px] overflow-auto rounded-lg border border-sn-border bg-sn-canvas p-3.5 text-xs leading-relaxed text-sn-ink-secondary">
      <code>
        {parts.map((part, idx) => {
          if (TOKEN_SPLIT_RE.test(part)) {
            TOKEN_SPLIT_RE.lastIndex = 0
            return (
              <mark
                key={idx}
                className="rounded border border-sn-ok-border bg-sn-ok-bg px-1 py-0.5 font-semibold text-sn-ok-fg"
              >
                {part}
              </mark>
            )
          }
          return <Fragment key={idx}>{part}</Fragment>
        })}
      </code>
    </pre>
  )
}

export function AgentTracePanel({ agentRun, runningAgent, onRunAgent }: AgentTracePanelProps) {
  const [innerTab, setInnerTab] = useState<TraceTab>('steps')

  const isGeminiLive = agentRun?.mode === 'gemini_function_calling'

  return (
    <aside aria-label="Panel Live Agent Trace dan Privacy Payload" className="sn-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-sn-pine" strokeWidth={1.75} />
            <h2 className="font-display-editorial text-xl font-medium text-sn-ink">
              Live Agent Trace
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-sn-ink-muted">
            Jejak pemanggilan alat deterministik dan payload yang disamarkan sebelum ke LLM.
          </p>
        </div>

        {agentRun ? (
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
              isGeminiLive
                ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                : 'border-sn-border-strong bg-sn-subtle text-sn-ink-secondary'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{isGeminiLive ? 'Gemini Function Calling' : 'Deterministic Fallback'}</span>
          </span>
        ) : null}
      </div>

      <div className="mt-4">
        <SlidingTabs<TraceTab>
          ariaLabel="Tab panel Live Agent Trace"
          activeId={innerTab}
          onChange={setInnerTab}
          fullWidth
          items={[
            {
              id: 'steps',
              label: 'Langkah Eksekusi',
              badge: agentRun?.steps.length,
            },
            {
              id: 'privacy',
              label: 'Privacy Payload',
              badge: agentRun?.privacy_redactions_count,
            },
          ]}
        />
      </div>

      {!agentRun ? (
        <div className="sn-inset-warm mt-4 p-5 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-sn-surface text-sn-pine shadow-xs">
            <EyeOff className="h-5 w-5" strokeWidth={1.75} />
          </div>
          <p className="mt-3 text-sm font-semibold text-sn-ink">
            Belum ada eksekusi agen pada sesi ini
          </p>
          <p className="mt-1 text-xs leading-relaxed text-sn-ink-secondary">
            Klik tombol di bawah untuk menjalankan orkestrator agen. Anda akan melihat urutan
            pemanggilan alat, guardrail anti-injeksi, serta bukti tokenisasi entitas{' '}
            <span className="font-mono-num font-medium">[BUYER_01]</span> dan{' '}
            <span className="font-mono-num font-medium">[TAX_01]</span>.
          </p>
          <button
            type="button"
            onClick={onRunAgent}
            disabled={runningAgent}
            className="sn-btn-primary mt-4 inline-flex h-10 cursor-pointer items-center gap-2 px-4 text-xs font-medium"
          >
            <span>{runningAgent ? 'Menjalankan Agen...' : 'Jalankan Agen Sekarang'}</span>
          </button>
        </div>
      ) : innerTab === 'steps' ? (
        <div className="mt-4 space-y-4">
          {/* Dual-Mode AI Explanation Strip */}
          {!isGeminiLive ? (
            <div className="rounded-lg border border-sn-border bg-sn-canvas px-3.5 py-2.5 text-xs leading-relaxed text-sn-ink-secondary">
              <strong className="text-sn-ink">Mode Fallback Lokal Deterministik:</strong>{' '}
              <span className="font-mono-num">GEMINI_API_KEY</span> di{' '}
              <span className="font-mono-num">backend/.env</span> belum diisi, sehingga seluruh 7
              alat optimasi, guardrail, dan privacy masking dijalankan lokal tanpa ketergantungan
              jaringan luar.
            </div>
          ) : null}

          {/* Guardrail & Run ID strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sn-border bg-sn-canvas px-3 py-2 text-xs">
            <span className="font-mono-num text-sn-ink-secondary">
              Run ID: <strong className="text-sn-ink">{agentRun.run_id}</strong>
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${
                agentRun.guardrail_status === 'SANITIZED'
                  ? 'border-sn-warn-border bg-sn-warn-bg text-sn-warn-fg'
                  : 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
              }`}
            >
              {agentRun.guardrail_status === 'SANITIZED' ? (
                <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.75} />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
              )}
              <span>Guardrail: {agentRun.guardrail_status}</span>
            </span>
          </div>

          {agentRun.guardrail_alerts.length > 0 ? (
            <div className="rounded-lg border border-sn-warn-border bg-sn-warn-bg p-3 text-xs text-sn-warn-fg">
              <p className="font-semibold">
                Upaya Prompt Injection Dinetralkan ({agentRun.guardrail_alerts.length})
              </p>
              <ul className="font-mono-num mt-1.5 space-y-1">
                {agentRun.guardrail_alerts.map((alert) => (
                  <li key={alert} className="break-all">
                    • {alert}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {/* Executive Summary */}
          <div className="sn-inset-warm p-3.5">
            <p className="text-xs font-semibold text-sn-pine">Ringkasan Eksekutif Agen</p>
            <p className="mt-1.5 text-xs leading-relaxed text-sn-ink-secondary">
              {agentRun.executive_summary}
            </p>
          </div>

          {/* Step timeline */}
          <ol className="space-y-2.5">
            {agentRun.steps.map((step, idx) => (
              <li
                key={`${step.step_no}-${step.tool_name}`}
                className="sn-step-enter rounded-lg border border-sn-border bg-sn-surface p-3"
                style={{ animationDelay: `${Math.min(idx * 45, 270)}ms` }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sn-subtle text-xs font-semibold text-sn-pine">
                      {step.step_no}
                    </span>
                    <span className="font-mono-num truncate text-xs font-semibold text-sn-ink">
                      {step.tool_name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono-num text-xs text-sn-ink-muted">
                      {step.duration_ms} ms
                    </span>
                    <CheckCircle2 className="h-3.5 w-3.5 text-sn-ok-fg" strokeWidth={2} />
                  </div>
                </div>
                <p className="mt-1.5 pl-8 text-xs leading-relaxed text-sn-ink-secondary">
                  {step.summary}
                </p>
              </li>
            ))}
          </ol>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          <div className="rounded-lg border border-sn-ok-border bg-sn-ok-bg p-3 text-xs text-sn-ok-fg">
            <div className="flex items-center gap-2 font-semibold">
              <Lock className="h-4 w-4 shrink-0" strokeWidth={1.75} />
              <span>
                Zero-Raw-Contract Terverifikasi: {agentRun.privacy_redactions_count} entitas
                disamarkan (0 kebocoran PII)
              </span>
            </div>
            <p className="mt-1 leading-relaxed text-sn-ok-fg/90">
              Nama pembeli, NPWP 16 digit, nomor rekening, dan referensi kontrak ditokenisasi di
              server lokal sebelum keluar ke LLM.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-sn-ink-muted">Token aktif:</span>
            <span className="font-mono-num rounded border border-sn-ok-border bg-sn-ok-bg px-2 py-0.5 font-medium text-sn-ok-fg">
              [BUYER_01]
            </span>
            <span className="font-mono-num rounded border border-sn-ok-border bg-sn-ok-bg px-2 py-0.5 font-medium text-sn-ok-fg">
              [TAX_01]
            </span>
            <span className="font-mono-num rounded border border-sn-ok-border bg-sn-ok-bg px-2 py-0.5 font-medium text-sn-ok-fg">
              [ACCT_01]
            </span>
          </div>

          <HighlightedMaskedJson payload={agentRun.masked_llm_payload_preview} />
        </div>
      )}
    </aside>
  )
}
