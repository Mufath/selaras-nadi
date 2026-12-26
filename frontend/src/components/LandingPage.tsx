import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  EyeOff,
  FileCheck2,
  FileWarning,
  Landmark,
  Layers,
  Lock,
  ShieldCheck,
  Split,
  Terminal,
} from 'lucide-react'
import { useState } from 'react'
import type { ScenarioId } from '../types/api'
import { formatIDR, formatUSD } from '../lib/format'
import { SlidingTabs } from './SlidingTabs'
import { StatusBadge } from './StatusBadge'

interface LandingPageProps {
  onStartDemo: (scenario?: Exclude<ScenarioId, 'CUSTOM'>, autoRun?: boolean) => void
}

type PreviewTab = 'optimizer' | 'reconcile' | 'privacy'

interface WorkflowStep {
  id: string
  stepLabel: string
  title: string
  description: string
  actor: string
  routeStamp: string
  milestonePct: number
  statusText: string
  checks: string[]
}

const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    id: 'step-1',
    stepLabel: 'Langkah 1',
    title: 'Muat data ekspor atau tambah PO custom',
    description:
      'Gunakan 21 PO standar lomba, 36 PO lintas 8 pelabuhan, atau masukkan sendiri pesanan CPO melalui formulir dan impor JSON.',
    actor: 'Tim Ekspor & Komersial',
    routeStamp: 'IDBLW -> MYPKG · HS 1511.10.00',
    milestonePct: 25,
    statusText: 'Pesanan terbuka terenkripsi Fernet di server lokal',
    checks: [
      'Nomor kontrak & rekening terenkripsi otomatis saat disimpan',
      'Kompatibel lintas pembeli, HS code 1511.10.00, dan jendela kapal',
      'Mendukung uji catatan PO untuk deteksi prompt injection',
    ],
  },
  {
    id: 'step-2',
    stepLabel: 'Langkah 2',
    title: 'Agen AI menyusun usulan dengan privasi terjaga',
    description:
      'Orkestrator menjalankan optimasi biaya PT DSI, mengecek ambang DHE USD 250.000, dan mencocokkan dana bank 3-way. Seluruh nama pembeli dan NPWP disamarkan sebelum keluar ke LLM.',
    actor: 'AI Agent (Gemini Live / Fallback Lokal)',
    routeStamp: 'IDDUM -> NLRTM · 7 Tools · 0 PII Bocor',
    milestonePct: 50,
    statusText: 'Payload terverifikasi anonim [BUYER_01] & [TAX_01]',
    checks: [
      'Prompt injection pada catatan bank dinetralkan otomatis',
      'Solver PuLP MILP menghitung pecahan batch aman di bawah USD 250.000',
      'Model Isolation Forest mendeteksi kekurangan bayar tidak wajar',
    ],
  },
  {
    id: 'step-3',
    stepLabel: 'Langkah 3',
    title: 'Kendali persetujuan manusia di Gate 1 dan Gate 2',
    description:
      'AI tidak pernah memiliki izin menyetujui kontrak atau pencairan. Manajer Komersial mengunci Gate 1, sedangkan Tim Keuangan memproses klaim sengketa atau menahan item Refusal di Gate 2.',
    actor: 'Manajer Komersial & Tim Keuangan',
    routeStamp: 'RBAC BFLA 403 · Idempotency Key Aktif',
    milestonePct: 75,
    statusText: 'Pemisahan peran diverifikasi server pada setiap aksi',
    checks: [
      'Pindah peran 1 klik untuk menguji proteksi keamanan server 403',
      'Badge Refusal otomatis jika kelengkapan dokumen di bawah 70%',
      'Webhook notifikasi sengketa dilindungi anti-SSRF',
    ],
  },
  {
    id: 'step-4',
    stepLabel: 'Langkah 4',
    title: 'Unduh PDF Dossier dan verifikasi rantai audit SHA-256',
    description:
      'Setelah Gate 1 terkunci, berkas PDF Dossier siap diunduh untuk pelaporan Portal NADI. Setiap keputusan terhubung secara kriptografis agar tidak bisa diubah diam-diam.',
    actor: 'Auditor Internal & Kepatuhan',
    routeStamp: 'SHA-256 Chain · PDF Dossier Terkunci',
    milestonePct: 100,
    statusText: 'Seluruh catatan audit utuh dan dapat diverifikasi 1 klik',
    checks: [
      'PDF Dossier terkunci fail-closed (409) sebelum Gate 1 disetujui',
      'Setiap baris audit menyimpan prev_hash dan entry_hash SHA-256',
      'Jejak alat AI dan Privacy Payload dapat diperiksa kapan saja',
    ],
  },
]

const FAQ_ITEMS = [
  {
    q: 'Mengapa website tetap berjalan meski API Key Gemini belum diisi?',
    a: 'Orkestrator dirancang dengan mode ganda. Saat GEMINI_API_KEY diisi di backend/.env, sistem memakai Gemini Function Calling secara langsung. Jika kunci kosong atau kuota habis, sistem otomatis memakai Deterministic Fallback lokal dengan alat hitung, MILP, ML, dan privacy masker yang sama persis agar demo tidak pernah macet.',
  },
  {
    q: 'Apakah nama pembeli, NPWP, dan kontrak rahasia dikirim ke AI?',
    a: 'Tidak pernah. Sebelum data keluar ke model bahasa, lapisan Privacy Masker di server lokal menukar seluruh identitas sensitif menjadi token seperti [BUYER_01] dan [TAX_01], lalu memverifikasi nol kebocoran. Anda dapat mengecek JSON payload aslinya langsung di tab Privacy Payload.',
  },
  {
    q: 'Apakah AI bisa langsung menyetujui batch atau mencairkan dana?',
    a: 'Tidak. Daftar alat AI sengaja tidak memiliki akses persetujuan Gate 1 maupun Gate 2. Keputusan final tetap berada di tangan Manajer Komersial dan Tim Keuangan dengan validasi peran BFLA 403 serta idempotency key di server.',
  },
  {
    q: 'Bisakah saya mencoba dengan dataset pesanan CPO buatan sendiri?',
    a: 'Bisa. Selain 21 PO standar lomba dan 36 PO lintas 8 pelabuhan, tersedia formulir Tambah PO Custom dan Impor JSON di menu Pesanan & Custom. Pesanan yang Anda buat akan langsung dianalisis oleh AI Agent dan solver MILP.',
  },
]

export function LandingPage({ onStartDemo }: LandingPageProps) {
  const [previewTab, setPreviewTab] = useState<PreviewTab>('optimizer')
  const [poCount, setPoCount] = useState<number>(4)
  const [parcelMode, setParcelMode] = useState<'standard' | 'large'>('large')
  const [reconcileCase, setReconcileCase] = useState<'anomaly' | 'refusal'>('anomaly')
  const [showMasked, setShowMasked] = useState<boolean>(true)
  const [activeWorkflowIdx, setActiveWorkflowIdx] = useState<number>(0)

  // Live Interactive Optimizer Calculation (exact PP 45/2026 & PP 21/2026 math)
  const fobPerPoIdr = parcelMode === 'large' ? 1_150_000_000 : 200_000_000
  const fxRate = 16_000
  const fixedFee = 2_500_000
  const varPct = 0.005
  const dheLimitUsd = 250_000

  const totalFobIdr = poCount * fobPerPoIdr
  const totalFobUsd = totalFobIdr / fxRate
  const separateFeeIdr = poCount * (fixedFee + Math.round(fobPerPoIdr * varPct))
  const batchedFeeIdr = fixedFee + Math.round(totalFobIdr * varPct)
  const grossSavingIdr = Math.max(0, separateFeeIdr - batchedFeeIdr)
  const triggersDhe = totalFobUsd >= dheLimitUsd
  const dheCostIdr = triggersDhe ? Math.round(totalFobIdr * 0.035) : 0
  const netImpactIdr = grossSavingIdr - dheCostIdr
  const dheFillPct = Math.min(100, Math.round((totalFobUsd / dheLimitUsd) * 100))

  const activeStep = WORKFLOW_STEPS[activeWorkflowIdx]

  return (
    <div className="flex flex-col">
      {/* ACT 1: LIGHT B2B SAAS HERO + INTERACTIVE PRODUCT FRAME */}
      <section className="sn-band-hero px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20 lg:px-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="mx-auto max-w-3xl text-center">
            <div className="inline-flex items-center gap-2 rounded-full border border-sn-border bg-sn-surface px-3.5 py-1 text-xs font-medium text-sn-ink-secondary">
              <span className="h-2 w-2 rounded-full bg-sn-pine" />
              <span>Optimasi Batch Ekspor CPO & Rekonsiliasi Dana Bank 2027</span>
            </div>

            <h1 className="font-display-editorial mt-5 text-4xl leading-[1.12] font-medium text-sn-ink sm:text-5xl">
              Hemat biaya kontrak ekspor CPO tanpa terjebak tahan dana DHE
            </h1>

            <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-sn-ink-secondary">
              Gabungkan pesanan ekspor di bawah ambang DHE USD 250.000, cocokkan dana masuk bank
              3-way secara otomatis, dan samarkan identitas pembeli sebelum dianalisis AI.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onStartDemo('ALL', true)}
                className="sn-btn-primary inline-flex h-11 cursor-pointer items-center gap-2 px-5 text-sm font-medium"
              >
                <span>Buka Ruang Kerja Demo</span>
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => onStartDemo('EXTENDED', true)}
                className="sn-btn-secondary inline-flex h-11 cursor-pointer items-center gap-2 px-5 text-sm font-medium"
              >
                <Database className="h-4 w-4 text-sn-pine" strokeWidth={1.75} />
                <span>Coba Dataset 36 PO</span>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-sn-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
                <span>Tanpa login untuk juri</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
                <span>0 data pembeli bocor ke AI</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
                <span>21-36 PO sintetis + input PO custom</span>
              </span>
            </div>
          </div>

          {/* HERO FOCAL MOMENT: Interactive SaaS Product Window Preview */}
          <div id="pratinjau" className="sn-app-frame mx-auto mt-10 overflow-hidden sm:mt-12">
            {/* Window Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sn-border bg-sn-canvas px-4 py-3 sm:px-5">
              <div className="flex items-center gap-2.5">
                <span className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-sn-border-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-sn-border-strong" />
                  <span className="h-2.5 w-2.5 rounded-full bg-sn-border-strong" />
                </span>
                <span className="font-mono-num text-xs text-sn-ink-muted">
                  selaras-nadi / workspace-preview
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-mono-num rounded border border-sn-border bg-sn-surface px-2 py-0.5 text-sn-ink-secondary">
                  IDBLW -&gt; MYPKG · HS 1511.10.00
                </span>
                <span className="inline-flex items-center gap-1.5 rounded border border-sn-ok-border bg-sn-ok-bg px-2 py-0.5 font-medium text-sn-ok-fg">
                  <Terminal className="h-3 w-3" strokeWidth={1.75} />
                  <span>AI Agent · 7 Tools · 0 PII</span>
                </span>
              </div>
            </div>

            {/* Interactive Tab Bar inside Product Preview */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sn-border bg-sn-surface px-4 py-3 sm:px-6">
              <SlidingTabs<PreviewTab>
                ariaLabel="Pratinjau fitur utama SelarasNADI"
                activeId={previewTab}
                onChange={setPreviewTab}
                items={[
                  { id: 'optimizer', label: 'Hemat & DHE' },
                  { id: 'reconcile', label: 'Cek Bank' },
                  { id: 'privacy', label: 'Privasi AI' },
                ]}
              />
              <button
                type="button"
                onClick={() => onStartDemo('ALL', true)}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-sn-pine hover:underline"
              >
                <span>Buka versi penuh dengan API</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {/* TAB 1: Interactive Batch Optimizer & DHE Cliff Simulator */}
            {previewTab === 'optimizer' ? (
              <div className="sn-step-enter grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-12">
                {/* Left Controls */}
                <div className="space-y-5 lg:col-span-5">
                  <div>
                    <p className="text-xs font-medium text-sn-ink-muted">
                      Simulasi penggabungan kontrak Portal NADI (PT DSI)
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-sn-ink">
                      Uji ambang batas DHE USD 250.000
                    </h2>
                  </div>

                  {/* Parcel size toggle */}
                  <div className="inline-flex w-full rounded-lg border border-sn-border bg-sn-canvas p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setParcelMode('large')
                        setPoCount(4)
                      }}
                      className={`min-h-9 flex-1 cursor-pointer rounded-md px-3 font-medium transition-colors ${
                        parcelMode === 'large'
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      Rotterdam (Rp1,15 M/PO)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setParcelMode('standard')
                        setPoCount(6)
                      }}
                      className={`min-h-9 flex-1 cursor-pointer rounded-md px-3 font-medium transition-colors ${
                        parcelMode === 'standard'
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      Port Klang (Rp200 jt/PO)
                    </button>
                  </div>

                  {/* PO Count Slider */}
                  <div className="sn-inset-warm p-4">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="preview-po-slider" className="font-medium text-sn-ink">
                        Jumlah pesanan digabung
                      </label>
                      <span className="font-mono-num font-semibold text-sn-pine">
                        {poCount} PO ({formatUSD(totalFobUsd)})
                      </span>
                    </div>
                    <input
                      id="preview-po-slider"
                      type="range"
                      min={1}
                      max={6}
                      step={1}
                      value={poCount}
                      onChange={(e) => setPoCount(Number(e.target.value))}
                      className="sn-range mt-3"
                    />
                    <div className="font-mono-num mt-1.5 flex justify-between text-xs text-sn-ink-muted">
                      <span>1 PO</span>
                      <span>3 PO</span>
                      <span>6 PO</span>
                    </div>
                  </div>

                  {/* Visual MILP split action when over DHE */}
                  {triggersDhe ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sn-warn-border bg-sn-warn-bg p-3.5 text-xs text-sn-warn-fg">
                      <div>
                        <p className="font-semibold">Melewati batas DHE USD 250.000</p>
                        <p className="mt-0.5">
                          Pecah ke 3 PO aman agar terbebas dari tahan dana 12 bulan.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPoCount(3)}
                        className="sn-btn-primary inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
                      >
                        <Split className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Pecah Jadi 3 PO Aman</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-lg border border-sn-ok-border bg-sn-ok-bg p-3.5 text-xs text-sn-ok-fg">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} />
                      <div>
                        <p className="font-semibold">Aman digabung dalam 1 kontrak PEB</p>
                        <p className="mt-0.5">
                          Nilai batch di bawah USD 250.000. Hemat bersih{' '}
                          <span className="font-mono-num font-semibold">
                            {formatIDR(netImpactIdr)}
                          </span>
                          .
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Right Tabular Output Panel */}
                <div className="space-y-4 lg:col-span-7">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                      <p className="text-xs text-sn-ink-muted">Biaya jika terpisah</p>
                      <p className="font-mono-num mt-1 whitespace-nowrap text-base font-semibold text-sn-ink">
                        {formatIDR(separateFeeIdr)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                      <p className="text-xs text-sn-ink-muted">Biaya 1 batch gabungan</p>
                      <p className="font-mono-num mt-1 whitespace-nowrap text-base font-semibold text-sn-ink">
                        {formatIDR(batchedFeeIdr)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-sn-border bg-sn-canvas p-3.5">
                      <p className="text-xs text-sn-ink-muted">Dampak bersih kas</p>
                      <p
                        className={`font-mono-num mt-1 whitespace-nowrap text-base font-semibold ${
                          netImpactIdr >= 0 ? 'text-sn-ok-fg' : 'text-sn-danger-fg'
                        }`}
                      >
                        {formatIDR(netImpactIdr, true)}
                      </p>
                    </div>
                  </div>

                  {/* DHE Meter */}
                  <div className="rounded-lg border border-sn-border bg-sn-surface p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-sn-ink-secondary">
                        Meteran batas DHE SDA (PP 21/2026)
                      </span>
                      <span
                        className={`font-mono-num font-semibold ${
                          triggersDhe ? 'text-sn-warn-fg' : 'text-sn-ok-fg'
                        }`}
                      >
                        {formatUSD(totalFobUsd)} / USD 250.000
                      </span>
                    </div>
                    <div className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-sn-subtle">
                      <div
                        className={`h-full rounded-full transition-[width] duration-200 ${
                          triggersDhe ? 'bg-sn-warn-fg' : 'bg-sn-pine'
                        }`}
                        style={{ width: `${dheFillPct}%` }}
                      />
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-sn-ink-muted">
                      <span>
                        Tarif PT DSI: Rp2,5 jt/kontrak + 0,50% FOB
                      </span>
                      <span>
                        {triggersDhe
                          ? `Beban modal kerja 12 bln: ${formatIDR(dheCostIdr)}`
                          : 'Beban tahan dana DHE: Rp0'}
                      </span>
                    </div>
                  </div>

                  {/* Ramp-style plain-Indonesian audit toast */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-sn-border bg-sn-canvas px-4 py-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 shrink-0 text-sn-pine" strokeWidth={1.75} />
                      <span className="text-sn-ink-secondary">
                        Status usulan:{' '}
                        <strong className="text-sn-ink">
                          {triggersDhe
                            ? 'Perlu Pecah MILP sebelum persetujuan Gate 1'
                            : 'Siap dikunci Manajer Komersial di Gate 1'}
                        </strong>
                      </span>
                    </div>
                    <StatusBadge
                      status={triggersDhe ? 'SPLIT_RECOMMENDED' : 'PENDING_GATE1'}
                      compact
                    />
                  </div>
                </div>
              </div>
            ) : previewTab === 'reconcile' ? (
              /* TAB 2: Numeric-inspired 3-Way Variance & Refusal Preview */
              <div className="sn-step-enter space-y-5 p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-sn-ink-muted">
                      Pencocokan PEB, Invoice Final, CoA/CoW, dan Mutasi Bank
                    </p>
                    <h2 className="mt-0.5 text-lg font-semibold text-sn-ink">
                      Deteksi kurang bayar dan penolakan otomatis saat bukti kurang
                    </h2>
                  </div>

                  <div className="inline-flex rounded-lg border border-sn-border bg-sn-canvas p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setReconcileCase('anomaly')}
                      className={`min-h-9 cursor-pointer rounded-md px-3 font-medium transition-colors ${
                        reconcileCase === 'anomaly'
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      Singapore · Anomali
                    </button>
                    <button
                      type="button"
                      onClick={() => setReconcileCase('refusal')}
                      className={`min-h-9 cursor-pointer rounded-md px-3 font-medium transition-colors ${
                        reconcileCase === 'refusal'
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      Kaohsiung · Refusal
                    </button>
                  </div>
                </div>

                {/* Numeric-style Exception Callout Bar directly above Ledger Columns */}
                {reconcileCase === 'anomaly' ? (
                  <div className="sn-variance-banner border border-sn-danger-border border-l-sn-danger-fg bg-sn-danger-bg p-4 text-xs text-sn-danger-fg sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        Kurang bayar Rp14.500.000 tidak terjelaskan oleh CoW, tarif DSI, maupun
                        kurs
                      </p>
                      <StatusBadge status="ANOMALY_FLAGGED_GATE2" compact />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed">
                      Upaya prompt injection pada catatan remittance bank juga dinetralkan oleh
                      guardrail sebelum masuk ke agen. Menunggu keputusan Tim Keuangan (Gate 2).
                    </p>
                  </div>
                ) : (
                  <div className="sn-badge-refusal rounded-lg p-4 text-xs sm:text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold">
                        Sistem menolak menebak (Refusal): keyakinan bukti 48% di bawah batas 70%
                      </p>
                      <StatusBadge status="NEED_MANUAL_REVIEW" compact />
                    </div>
                    <p className="mt-1 text-xs leading-relaxed">
                      Sertifikat Mutu (CoA) dan Invoice Final belum diterima. Transaksi wajib
                      ditinjau manual oleh Tim Keuangan.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-sn-border bg-sn-canvas p-4">
                    <p className="text-xs text-sn-ink-muted">Seharusnya masuk bank</p>
                    <p className="font-mono-num mt-1 text-lg font-semibold text-sn-ink">
                      {reconcileCase === 'anomaly' ? 'Rp985.500.000' : 'Rp591.400.000'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-sn-border bg-sn-canvas p-4">
                    <p className="text-xs text-sn-ink-muted">Dana diterima di bank</p>
                    <p className="font-mono-num mt-1 text-lg font-semibold text-sn-ink">
                      {reconcileCase === 'anomaly' ? 'Rp971.000.000' : 'Rp585.000.000'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-sn-border bg-sn-canvas p-4">
                    <p className="text-xs text-sn-ink-muted">Selisih tak terjelaskan</p>
                    <p className="font-mono-num mt-1 text-lg font-semibold text-sn-danger-fg">
                      {reconcileCase === 'anomaly' ? '-Rp14.500.000' : '-Rp6.400.000'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-sn-ok-border bg-sn-ok-bg px-3 py-1.5 font-medium text-sn-ok-fg">
                    <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>CoW: Ada</span>
                  </span>
                  {reconcileCase === 'anomaly' ? (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sn-ok-border bg-sn-ok-bg px-3 py-1.5 font-medium text-sn-ok-fg">
                        <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>CoA: Ada</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sn-ok-border bg-sn-ok-bg px-3 py-1.5 font-medium text-sn-ok-fg">
                        <FileCheck2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Invoice Final: Ada</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sn-danger-border bg-sn-danger-bg px-3 py-1.5 font-medium text-sn-danger-fg">
                        <FileWarning className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>CoA: Belum Ada</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-sn-danger-border bg-sn-danger-bg px-3 py-1.5 font-medium text-sn-danger-fg">
                        <FileWarning className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Invoice Final: Belum Ada</span>
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              /* TAB 3: Zero-Raw-Contract Privacy Vault & AI Transparency */
              <div className="sn-step-enter grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-12">
                <div className="space-y-4 lg:col-span-5">
                  <div>
                    <p className="text-xs font-medium text-sn-ink-muted">
                      Zero-Raw-Contract Privacy Masking
                    </p>
                    <h2 className="mt-1 text-lg font-semibold text-sn-ink">
                      AI menganalisis angka tanpa pernah melihat identitas asli
                    </h2>
                    <p className="mt-1.5 text-xs leading-relaxed text-sn-ink-secondary">
                      Bandingkan data internal di server Anda dengan payload teranonimisasi yang
                      keluar ke model bahasa.
                    </p>
                  </div>

                  <div className="inline-flex w-full rounded-lg border border-sn-border bg-sn-canvas p-1 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowMasked(true)}
                      className={`inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 font-medium transition-colors ${
                        showMasked
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Payload ke AI (Aman)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowMasked(false)}
                      className={`inline-flex min-h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 font-medium transition-colors ${
                        !showMasked
                          ? 'bg-sn-pine text-sn-pine-fg'
                          : 'text-sn-ink-secondary hover:text-sn-ink'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>Data Lokal Server</span>
                    </button>
                  </div>

                  <ul className="space-y-2 text-xs text-sn-ink-secondary">
                    <li className="flex items-center gap-2 rounded-md border border-sn-border bg-sn-canvas px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-sn-ok-fg" strokeWidth={1.75} />
                      <span>guardrail_scan_instruction · Prompt injection dicegah</span>
                    </li>
                    <li className="flex items-center gap-2 rounded-md border border-sn-border bg-sn-canvas px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-sn-ok-fg" strokeWidth={1.75} />
                      <span>run_batch_optimizer · Solver MILP + risiko telat lokal</span>
                    </li>
                    <li className="flex items-center gap-2 rounded-md border border-sn-border bg-sn-canvas px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-sn-ok-fg" strokeWidth={1.75} />
                      <span>privacy_mask_and_synthesize · 0 kebocoran terverifikasi</span>
                    </li>
                  </ul>
                </div>

                <div className="lg:col-span-7">
                  <div className="rounded-lg border border-sn-border bg-sn-canvas p-4">
                    <div className="flex items-center justify-between border-b border-sn-border pb-2.5 text-xs">
                      <span className="font-mono-num font-semibold text-sn-ink">
                        {showMasked
                          ? 'outbound_llm_payload.json (Tersamarkan)'
                          : 'local_database_record.json (Terenkripsi di Server)'}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          showMasked
                            ? 'border border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                            : 'border border-sn-warn-border bg-sn-warn-bg text-sn-warn-fg'
                        }`}
                      >
                        {showMasked ? '0 PII Bocor' : 'Hanya Lokal'}
                      </span>
                    </div>
                    <pre className="font-mono-num mt-3 overflow-x-auto text-xs leading-relaxed text-sn-ink-secondary">
                      {showMasked ? (
                        <code>
                          {`{
  "batch_id": "BATCH-SCN01-01",
  "buyer_name": `}
                          <mark className="rounded bg-sn-ok-bg px-1 font-semibold text-sn-ok-fg">
                            "[BUYER_01]"
                          </mark>
                          {`,
  "buyer_tax_id": `}
                          <mark className="rounded bg-sn-ok-bg px-1 font-semibold text-sn-ok-fg">
                            "[TAX_01]"
                          </mark>
                          {`,
  "contract_ref": `}
                          <mark className="rounded bg-sn-ok-bg px-1 font-semibold text-sn-ok-fg">
                            "[REDACTED_LOCAL_ONLY]"
                          </mark>
                          {`,
  "hs_code": "1511.10.00",
  "total_fob_idr": 1200000000,
  "net_saving_idr": 12500000,
  "dhe_lock_flag": false
}`}
                        </code>
                      ) : (
                        <code>{`{
  "batch_id": "BATCH-SCN01-01",
  "buyer_name": "Syarikat Minyak Selatan Bhd (Sintetis)",
  "buyer_tax_id": "01.234.567.8-901.000",
  "contract_ref": "Fernet(CTR-CPO-2027-001|ACCT-HIMBARA)",
  "hs_code": "1511.10.00",
  "total_fob_idr": 1200000000,
  "net_saving_idr": 12500000,
  "dhe_lock_flag": false
}`}</code>
                      )}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ACT 2: RAMP-STYLE 3 CROPPED WORKFLOW VALUE CARDS */}
      <section id="manfaat" className="sn-band-subtle px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-sn-pine">Manfaat Terukur</p>
            <h2 className="font-display-editorial mt-1.5 text-3xl font-medium text-sn-ink sm:text-4xl">
              Tiga kebocoran ekspor CPO yang langsung ditutup
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-5 lg:grid-cols-3">
            {/* Card 1 */}
            <div className="sn-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sn-subtle text-sn-pine">
                    <Layers className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono-num text-xs text-sn-ink-muted">PP 45/2026</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-sn-ink">
                  Pangkas biaya tetap kontrak PT DSI
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-sn-ink-secondary">
                  Enam PO terpisah membayar biaya tetap 6 kali. Menggabungkannya ke 1 batch aman
                  memangkas biaya tetap secara langsung.
                </p>
              </div>
              <div className="sn-inset-warm mt-5 space-y-2 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">6 kontrak terpisah</span>
                  <span className="font-mono-num font-medium text-sn-ink">Rp21.000.000</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">1 batch gabungan</span>
                  <span className="font-mono-num font-medium text-sn-pine">Rp8.500.000</span>
                </div>
                <div className="flex items-center justify-between border-t border-sn-border pt-2 font-semibold text-sn-ok-fg">
                  <span>Hemat bersih</span>
                  <span className="font-mono-num">+Rp12.500.000</span>
                </div>
              </div>
            </div>

            {/* Card 2 */}
            <div className="sn-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sn-warn-bg text-sn-warn-fg">
                    <AlertTriangle className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono-num text-xs text-sn-ink-muted">PP 21/2026</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-sn-ink">
                  Hindari jebakan tahan dana DHE
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-sn-ink-secondary">
                  Batch melewati USD 250.000 memicu retensi devisa 12 bulan. Solver MILP memecah
                  otomatis ke subset aman 1 klik.
                </p>
              </div>
              <div className="sn-inset-warm mt-5 space-y-2 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">4 PO Rotterdam</span>
                  <span className="font-mono-num font-medium text-sn-warn-fg">USD 287.500</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">Setelah pecah MILP (3 PO)</span>
                  <span className="font-mono-num font-medium text-sn-ok-fg">USD 215.625</span>
                </div>
                <div className="flex items-center justify-between border-t border-sn-border pt-2 font-semibold text-sn-pine">
                  <span>Status DHE</span>
                  <span>Bebas Tahan Dana</span>
                </div>
              </div>
            </div>

            {/* Card 3 */}
            <div className="sn-card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-sn-ok-bg text-sn-ok-fg">
                    <Landmark className="h-4 w-4" strokeWidth={1.75} />
                  </span>
                  <span className="font-mono-num text-xs text-sn-ink-muted">Gate 1 & Gate 2</span>
                </div>
                <h3 className="mt-4 text-base font-semibold text-sn-ink">
                  Rekonsiliasi bank & audit anti-ubah
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-sn-ink-secondary">
                  Kurang bayar tidak wajar langsung ditandai untuk klaim sengketa, dan dokumen
                  tidak lengkap ditolak otomatis agar diperiksa manusia.
                </p>
              </div>
              <div className="sn-inset-warm mt-5 space-y-2 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">Anomali Singapore</span>
                  <span className="font-mono-num font-medium text-sn-danger-fg">-Rp14.500.000</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sn-ink-muted">Dokumen Kaohsiung</span>
                  <span className="font-medium text-sn-danger-fg">Refusal (&lt; 70%)</span>
                </div>
                <div className="flex items-center justify-between border-t border-sn-border pt-2 font-semibold text-sn-ok-fg">
                  <span>Integritas log</span>
                  <span className="font-mono-num">SHA-256 Utuh</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 3: FLEXPORT-STYLE SYNCED 4-STEP ACCORDION + MILESTONE TRACKER */}
      <section id="alur-kerja" className="sn-band-canvas px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
            {/* Left Accordion */}
            <div className="lg:col-span-6">
              <p className="text-xs font-semibold text-sn-pine">Alur Kolaborasi Manusia & AI</p>
              <h2 className="font-display-editorial mt-1.5 text-3xl font-medium text-sn-ink sm:text-4xl">
                Empat langkah ringkas dari PO hingga bukti audit
              </h2>

              <div className="mt-6 divide-y divide-sn-border border-y border-sn-border">
                {WORKFLOW_STEPS.map((step, idx) => {
                  const isActive = idx === activeWorkflowIdx
                  return (
                    <button
                      key={step.id}
                      type="button"
                      onClick={() => setActiveWorkflowIdx(idx)}
                      aria-expanded={isActive}
                      className="block w-full cursor-pointer py-4 text-left transition-colors"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`text-sm font-semibold sm:text-base ${
                            isActive ? 'text-sn-pine' : 'text-sn-ink-secondary hover:text-sn-ink'
                          }`}
                        >
                          {step.stepLabel} · {step.title}
                        </span>
                        <span className="font-mono-num text-xs text-sn-ink-muted">
                          0{idx + 1}
                        </span>
                      </div>
                      {isActive ? (
                        <p className="mt-2 text-sm leading-relaxed text-sn-ink-secondary">
                          {step.description}
                        </p>
                      ) : null}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Right Synced Live Milestone Card */}
            <div className="lg:col-span-6 lg:pt-14">
              <div className="sn-app-frame overflow-hidden">
                <div className="flex items-center justify-between border-b border-sn-border bg-sn-canvas px-5 py-3.5 text-xs">
                  <span className="font-mono-num font-semibold text-sn-pine">
                    {activeStep.routeStamp}
                  </span>
                  <span className="font-mono-num text-sn-ink-muted">
                    {activeStep.milestonePct}% alur
                  </span>
                </div>

                <div className="space-y-5 p-5 sm:p-6">
                  <div>
                    <p className="text-xs text-sn-ink-muted">Penanggung jawab aktif</p>
                    <p className="mt-0.5 text-lg font-semibold text-sn-ink">{activeStep.actor}</p>
                    <p className="mt-1 text-xs text-sn-pine">{activeStep.statusText}</p>
                  </div>

                  {/* Progress Track */}
                  <div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-sn-subtle">
                      <div
                        className="h-full rounded-full bg-sn-pine transition-[width] duration-200"
                        style={{ width: `${activeStep.milestonePct}%` }}
                      />
                    </div>
                    <div className="mt-2 grid grid-cols-4 text-xs text-sn-ink-muted">
                      <span>1. PO</span>
                      <span>2. AI</span>
                      <span>3. Gate</span>
                      <span className="text-right">4. Audit</span>
                    </div>
                  </div>

                  <ul className="space-y-2.5 border-t border-sn-border pt-4 text-xs text-sn-ink-secondary sm:text-sm">
                    {activeStep.checks.map((check) => (
                      <li key={check} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-sn-ok-fg"
                          strokeWidth={1.75}
                        />
                        <span>{check}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ACT 4: LAYPERSON & JUDGE FAQ */}
      <section id="tanya-jawab" className="sn-band-subtle px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-[1200px]">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-sn-pine">Tanya Jawab Singkat</p>
            <h2 className="font-display-editorial mt-1.5 text-3xl font-medium text-sn-ink sm:text-4xl">
              Hal yang paling sering ditanyakan juri dan pengguna baru
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
            {FAQ_ITEMS.map((item) => (
              <div key={item.q} className="sn-card p-5">
                <h3 className="text-sm font-semibold text-sn-ink sm:text-base">{item.q}</h3>
                <p className="mt-2 text-xs leading-relaxed text-sn-ink-secondary sm:text-sm">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ACT 5: SINGLE DEEP MARITIME PINE CLOSING CTA BAND */}
      <section className="sn-band-pine px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h2 className="font-display-editorial text-2xl font-medium sm:text-3xl">
              Siap mencoba langsung alur optimasi, MILP split, dan audit SHA-256?
            </h2>
            <p className="mt-2 text-sm text-sn-pine-fg/80">
              Tidak perlu akun atau login. Anda dapat langsung memuat 21 PO standar, 36 PO lintas 8
              pelabuhan, atau memasukkan data pesanan custom.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onStartDemo('ALL', true)}
              className="sn-btn-inverse inline-flex h-11 cursor-pointer items-center gap-2 px-5 text-sm font-semibold"
            >
              <span>Mulai Demo Interaktif</span>
              <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
