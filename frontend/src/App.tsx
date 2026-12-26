import {
  Activity,
  AlertCircle,
  Anchor,
  ArrowLeft,
  ArrowLeftRight,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  Compass,
  Landmark,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { AgentTracePanel } from './components/AgentTracePanel'
import { AuditPolicyWorkspace } from './components/AuditPolicyWorkspace'
import { CustomSelect } from './components/CustomSelect'
import { Gate1MasterDetail } from './components/Gate1MasterDetail'
import { Gate2MasterDetail } from './components/Gate2MasterDetail'
import { LandingPage } from './components/LandingPage'
import { OverviewStage } from './components/OverviewStage'
import { PipelineStage } from './components/PipelineStage'
import { TopBar } from './components/TopBar'
import { API_BASE_URL, ApiError, api } from './lib/api'
import { roleLabel } from './lib/format'
import type {
  ActorRole,
  AgentRunResponse,
  AuditLogOut,
  AuditVerifyResponse,
  CreateCustomOrderPayload,
  ExportBatchOut,
  ExportOrderOut,
  HealthResponse,
  PolicyRuleOut,
  ScenarioId,
  SettlementRecordOut,
  WorkspaceTab,
} from './types/api'

type AppView = 'landing' | 'workspace'

interface BannerNotice {
  tone: 'ok' | 'warn' | 'danger'
  title: string
  message: string
  suggestedRole?: ActorRole
}

const DEFAULT_INSTRUCTION =
  'Optimalkan batch PO CPO bulan ini, periksa batas DHE SDA USD 250.000, dan rekonsiliasi settlement pasca-kirim.'

const ROLE_OPTIONS = [
  {
    value: 'COMMERCIAL_MANAGER',
    label: 'Manajer Komersial',
    description: 'Gate 1 · Setujui batch, pecah MILP, & unduh PDF',
  },
  {
    value: 'FINANCE_CONTROLLER',
    label: 'Tim Keuangan',
    description: 'Gate 2 · Cocokkan bank, klaim sengketa, & webhook',
  },
]

function getInitialView(): AppView {
  if (typeof window !== 'undefined' && window.location.hash === '#workspace') {
    return 'workspace'
  }
  return 'landing'
}

export function App() {
  const [view, setView] = useState<AppView>(getInitialView)
  const [role, setRole] = useState<ActorRole>('COMMERCIAL_MANAGER')
  const [scenarioId, setScenarioId] = useState<ScenarioId>('ALL')
  const [activeStage, setActiveStage] = useState<WorkspaceTab>('overview')
  const [instruction, setInstruction] = useState(DEFAULT_INSTRUCTION)
  const [traceModalOpen, setTraceModalOpen] = useState(false)
  const [showGuide, setShowGuide] = useState(true)
  const [focusedBatchId, setFocusedBatchId] = useState<string | null>(null)
  const [focusedSettlementId, setFocusedSettlementId] = useState<string | null>(null)

  const [health, setHealth] = useState<HealthResponse | null>(null)
  const [backendOnline, setBackendOnline] = useState(true)
  const [policy, setPolicy] = useState<PolicyRuleOut | null>(null)
  const [orders, setOrders] = useState<ExportOrderOut[]>([])
  const [batches, setBatches] = useState<ExportBatchOut[]>([])
  const [settlements, setSettlements] = useState<SettlementRecordOut[]>([])
  const [auditLogs, setAuditLogs] = useState<AuditLogOut[]>([])
  const [auditVerify, setAuditVerify] = useState<AuditVerifyResponse | null>(null)
  const [agentRun, setAgentRun] = useState<AgentRunResponse | null>(null)

  const [loadingScenario, setLoadingScenario] = useState(false)
  const [runningAgent, setRunningAgent] = useState(false)
  const [savingCustom, setSavingCustom] = useState(false)
  const [verifyingAudit, setVerifyingAudit] = useState(false)
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null)
  const [busySettlementId, setBusySettlementId] = useState<string | null>(null)
  const [notice, setNotice] = useState<BannerNotice | null>(null)

  const switchView = useCallback((nextView: AppView) => {
    setView(nextView)
    if (typeof window !== 'undefined') {
      if (nextView === 'workspace') {
        window.history.replaceState(null, '', '#workspace')
      } else {
        window.history.replaceState(null, '', window.location.pathname)
      }
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [])

  const handleApiError = useCallback((err: unknown, fallbackTitle: string) => {
    if (err instanceof ApiError) {
      if (err.status === 403 && err.requiredRole) {
        setNotice({
          tone: 'warn',
          title: 'Peran Tidak Sesuai (Proteksi Keamanan Server 403)',
          message: `Aksi ini khusus untuk ${roleLabel(err.requiredRole)}. Anda dapat langsung berpindah peran dengan tombol di samping.`,
          suggestedRole: err.requiredRole,
        })
        return
      }
      setNotice({
        tone: 'danger',
        title: fallbackTitle,
        message: err.detail,
      })
      return
    }
    setNotice({
      tone: 'danger',
      title: fallbackTitle,
      message: `Gagal terhubung ke server API (${API_BASE_URL}). Pastikan backend sedang berjalan.`,
    })
  }, [])

  const refreshWorkspaceData = useCallback(async () => {
    try {
      const [h, pol, ords, btchs, sets, logs, runs] = await Promise.all([
        api.getHealth(),
        api.getPolicy(),
        api.listOrders(),
        api.listBatches(),
        api.listSettlements(),
        api.listAuditLogs(60),
        api.listAgentRuns(),
      ])
      setHealth(h)
      setBackendOnline(true)
      setPolicy(pol)
      setOrders(ords)
      setBatches(btchs)
      setSettlements(sets)
      setAuditLogs(logs)

      if (runs.length > 0) {
        try {
          const latest = await api.getAgentRun(runs[0].run_id)
          setAgentRun(latest)
        } catch {
          setAgentRun(null)
        }
      } else {
        setAgentRun(null)
      }
    } catch (err) {
      setBackendOnline(false)
      if (view === 'workspace') {
        handleApiError(err, 'Gagal Memuat Data')
      }
    }
  }, [handleApiError, view])

  useEffect(() => {
    if (view === 'workspace') {
      void refreshWorkspaceData()
    }
  }, [refreshWorkspaceData, view])

  const handleLoadScenario = async (targetScenario?: Exclude<ScenarioId, 'CUSTOM'>) => {
    const chosen: Exclude<ScenarioId, 'CUSTOM'> =
      targetScenario ?? (scenarioId === 'CUSTOM' ? 'ALL' : scenarioId)
    setScenarioId(chosen)
    setLoadingScenario(true)
    setNotice(null)
    try {
      const res = await api.loadScenario(chosen, true)
      setAgentRun(null)
      setAuditVerify(null)
      await refreshWorkspaceData()
      setNotice({
        tone: 'ok',
        title: `Dataset ${res.scenario_id} Siap (${res.orders_loaded} PO, ${res.settlements_loaded} Settlement)`,
        message:
          'Klik "Jalankan Agen AI" untuk mengelompokkan batch, mengecek ambang DHE USD 250.000, dan mencocokkan dana bank.',
      })
    } catch (err) {
      handleApiError(err, 'Gagal Memuat Dataset')
    } finally {
      setLoadingScenario(false)
    }
  }

  const handleRunAgent = async (overrideScenario?: ScenarioId) => {
    const chosen = overrideScenario ?? scenarioId
    setRunningAgent(true)
    setNotice(null)
    try {
      const res = await api.runAgent(role, chosen, instruction)
      setAgentRun(res)
      const [h, ords, btchs, sets, logs] = await Promise.all([
        api.getHealth(),
        api.listOrders(),
        api.listBatches(),
        api.listSettlements(),
        api.listAuditLogs(60),
      ])
      setHealth(h)
      setBackendOnline(true)
      setOrders(ords)
      setBatches(btchs)
      setSettlements(sets)
      setAuditLogs(logs)
      setNotice({
        tone: 'ok',
        title: `Analisis AI Selesai (${res.mode === 'gemini_function_calling' ? 'Gemini Live' : 'Fallback Lokal'})`,
        message: `Menghasilkan ${res.batches_created.length} batch Gate 1 dan mengevaluasi ${res.settlements_evaluated.length} settlement Gate 2 dengan ${res.privacy_redactions_count} entitas rahasia disamarkan.`,
      })
    } catch (err) {
      handleApiError(err, 'Gagal Menjalankan AI Agent')
    } finally {
      setRunningAgent(false)
    }
  }

  const handleStartDemo = async (
    chosenScenario: Exclude<ScenarioId, 'CUSTOM'> = 'ALL',
    autoRun = true,
  ) => {
    switchView('workspace')
    setScenarioId(chosenScenario)
    setLoadingScenario(true)
    setNotice(null)
    try {
      const loaded = await api.loadScenario(chosenScenario, true)
      setAuditVerify(null)
      if (autoRun) {
        setLoadingScenario(false)
        setRunningAgent(true)
        const res = await api.runAgent('COMMERCIAL_MANAGER', chosenScenario, DEFAULT_INSTRUCTION)
        setAgentRun(res)
        const [h, pol, ords, btchs, sets, logs] = await Promise.all([
          api.getHealth(),
          api.getPolicy(),
          api.listOrders(),
          api.listBatches(),
          api.listSettlements(),
          api.listAuditLogs(60),
        ])
        setHealth(h)
        setBackendOnline(true)
        setPolicy(pol)
        setOrders(ords)
        setBatches(btchs)
        setSettlements(sets)
        setAuditLogs(logs)
        setActiveStage('overview')
        setNotice({
          tone: 'ok',
          title: `Ruang Kerja Siap (${loaded.orders_loaded} PO Dianalisis)`,
          message:
            'Pilih item di daftar "Perlu Tindakan Anda" untuk mencoba Pecah MILP, kunci Gate 1, uji proteksi peran 403, dan verifikasi audit SHA-256.',
        })
      } else {
        await refreshWorkspaceData()
        setActiveStage('pipeline')
      }
    } catch (err) {
      handleApiError(err, 'Gagal Menyiapkan Demo')
    } finally {
      setLoadingScenario(false)
      setRunningAgent(false)
    }
  }

  const handleCreateCustomOrder = async (payload: CreateCustomOrderPayload) => {
    setSavingCustom(true)
    setNotice(null)
    try {
      const created = await api.createCustomOrder(payload)
      const [ords, logs] = await Promise.all([api.listOrders(), api.listAuditLogs(60)])
      setOrders(ords)
      setAuditLogs(logs)
      setScenarioId('ALL')
      setNotice({
        tone: 'ok',
        title: `PO Custom ${created.order_id} Ditambahkan`,
        message:
          'Pesanan tersimpan dengan enkripsi Fernet. Klik "Jalankan Agen AI" untuk mengevaluasi penggabungan batch-nya.',
      })
    } catch (err) {
      handleApiError(err, 'Gagal Menyimpan PO Custom')
    } finally {
      setSavingCustom(false)
    }
  }

  const handleBulkImportOrders = async (
    items: CreateCustomOrderPayload[],
    resetCustom: boolean,
  ) => {
    setSavingCustom(true)
    setNotice(null)
    try {
      const res = await api.createBulkCustomOrders(items, resetCustom)
      const [ords, logs] = await Promise.all([api.listOrders(), api.listAuditLogs(60)])
      setOrders(ords)
      setAuditLogs(logs)
      setScenarioId('ALL')
      setNotice({
        tone: 'ok',
        title: `${res.created_count} PO Custom Berhasil Diimpor`,
        message:
          'Klik "Jalankan Agen AI" untuk menghitung penghematan tarif PT DSI dan batas DHE pada pesanan baru Anda.',
      })
    } catch (err) {
      handleApiError(err, 'Gagal Mengimpor Dataset JSON')
    } finally {
      setSavingCustom(false)
    }
  }

  const handleDeleteOrder = async (orderId: string) => {
    setNotice(null)
    try {
      await api.deleteOrder(orderId)
      const [ords, logs] = await Promise.all([api.listOrders(), api.listAuditLogs(60)])
      setOrders(ords)
      setAuditLogs(logs)
      setNotice({
        tone: 'ok',
        title: `Pesanan ${orderId} Dihapus`,
        message: 'Daftar pesanan terbuka dan riwayat audit sudah diperbarui.',
      })
    } catch (err) {
      handleApiError(err, 'Gagal Menghapus Pesanan')
    }
  }

  const handleGate1Decision = async (
    batchId: string,
    decision: 'APPROVED' | 'REJECTED',
    note: string,
  ) => {
    setBusyBatchId(batchId)
    setNotice(null)
    try {
      const res = await api.decideGate1(role, batchId, decision, note)
      const [ords, btchs, logs] = await Promise.all([
        api.listOrders(),
        api.listBatches(),
        api.listAuditLogs(60),
      ])
      setOrders(ords)
      setBatches(btchs)
      setAuditLogs(logs)
      setNotice({
        tone: 'ok',
        title:
          decision === 'APPROVED'
            ? 'Kontrak Gabungan Disetujui & Terkunci'
            : 'Penggabungan Ditolak',
        message:
          decision === 'APPROVED'
            ? `Persetujuan ${res.approval_id} tersimpan. Laporan PDF Dossier kini dapat diunduh.`
            : 'Seluruh pesanan telah dikembalikan ke daftar pesanan terbuka.',
      })
    } catch (err) {
      handleApiError(err, 'Gagal Menyimpan Keputusan Gate 1')
    } finally {
      setBusyBatchId(null)
    }
  }

  const handleApplySafeSplit = async (batchId: string) => {
    setBusyBatchId(batchId)
    setNotice(null)
    try {
      const res = await api.applySafeSplit(role, batchId)
      const [ords, btchs, logs] = await Promise.all([
        api.listOrders(),
        api.listBatches(),
        api.listAuditLogs(60),
      ])
      setOrders(ords)
      setBatches(btchs)
      setAuditLogs(logs)
      setFocusedBatchId(res.safe_batch.batch_id)
      setNotice({
        tone: 'ok',
        title: `Berhasil Dipecah Jadi Batch Aman (${res.safe_batch.batch_id})`,
        message: `${res.safe_batch.order_count} pesanan aman di bawah batas DHE siap disetujui, dan ${res.released_order_ids.length} pesanan sisa dilepas ke daftar terbuka.`,
      })
    } catch (err) {
      handleApiError(err, 'Gagal Memecah Batch Otomatis')
    } finally {
      setBusyBatchId(null)
    }
  }

  const handleGate2Decision = async (
    settlementId: string,
    decision: 'APPROVED' | 'DISPUTE_CLAIM' | 'HOLD_MANUAL',
    note: string,
    webhookUrl: string,
  ) => {
    setBusySettlementId(settlementId)
    setNotice(null)
    try {
      const res = await api.decideGate2(role, settlementId, decision, note, webhookUrl)
      const [btchs, sets, logs] = await Promise.all([
        api.listBatches(),
        api.listSettlements(),
        api.listAuditLogs(60),
      ])
      setBatches(btchs)
      setSettlements(sets)
      setAuditLogs(logs)
      setNotice({
        tone: 'ok',
        title: 'Keputusan Tim Keuangan Tercatat',
        message: `Status ${res.settlement.settlement_id} diperbarui menjadi ${res.settlement.status} dan terkunci di riwayat audit.`,
      })
    } catch (err) {
      handleApiError(err, 'Gagal Menyimpan Keputusan Gate 2')
    } finally {
      setBusySettlementId(null)
    }
  }

  const handleVerifyAudit = async () => {
    setActiveStage('audit')
    setVerifyingAudit(true)
    try {
      const [verifyRes, logs] = await Promise.all([
        api.verifyAuditChain(),
        api.listAuditLogs(60),
      ])
      setAuditVerify(verifyRes)
      setAuditLogs(logs)
    } catch (err) {
      handleApiError(err, 'Gagal Memeriksa Keaslian Riwayat')
    } finally {
      setVerifyingAudit(false)
    }
  }

  const gate1ActionableCount = batches.filter(
    (b) =>
      b.scenario_id !== 'SCN-03' &&
      b.scenario_id !== 'SCN-07' &&
      (b.status === 'PENDING_GATE1' || b.status === 'SPLIT_RECOMMENDED'),
  ).length
  const gate2ActionableCount = settlements.filter(
    (s) => !['RECONCILED', 'DISPUTE_OPENED', 'MANUAL_HOLD'].includes(s.status),
  ).length

  const navItems: Array<{
    id: WorkspaceTab
    label: string
    mobileLabel: string
    sub: string
    badge?: number
    icon: typeof LayoutDashboard
  }> = [
    {
      id: 'overview',
      label: 'Ringkasan',
      mobileLabel: 'Utama',
      sub: 'KPI & Antrean Tugas',
      badge: gate1ActionableCount + gate2ActionableCount,
      icon: LayoutDashboard,
    },
    {
      id: 'pipeline',
      label: 'Pesanan & Custom',
      mobileLabel: 'Pesanan',
      sub: 'Dataset, PO Custom, AI',
      badge: orders.length,
      icon: ClipboardList,
    },
    {
      id: 'gate1',
      label: 'Gate 1 · Batch',
      mobileLabel: 'Gate 1',
      sub: 'Komersial & Pecah MILP',
      badge: gate1ActionableCount,
      icon: Layers,
    },
    {
      id: 'gate2',
      label: 'Gate 2 · Dana Bank',
      mobileLabel: 'Gate 2',
      sub: 'Keuangan & Refusal',
      badge: gate2ActionableCount,
      icon: Landmark,
    },
    {
      id: 'audit',
      label: 'Audit & Privasi',
      mobileLabel: 'Audit',
      sub: 'SHA-256 & Privacy AI',
      badge: auditLogs.length,
      icon: ShieldCheck,
    },
  ]

  // LANDING VIEW (Light B2B SaaS)
  if (view === 'landing') {
    return (
      <div className="flex min-h-screen flex-col">
        <TopBar
          onStartDemo={() => {
            void handleStartDemo('ALL', true)
          }}
          onStartExtended={() => {
            void handleStartDemo('EXTENDED', true)
          }}
        />
        <main className="flex-1">
          <LandingPage
            onStartDemo={(scn, autoRun) => {
              void handleStartDemo(scn, autoRun)
            }}
          />
        </main>
        <footer className="sn-band-footer px-4 py-10 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-4 text-xs text-sn-ink-secondary sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-display-editorial text-lg font-medium text-sn-ink">SelarasNADI</p>
              <p className="mt-1 max-w-xl text-sn-ink-muted">
                Seluruh data pembeli, NPWP, kontrak, dan mutasi bank pada demo ini 100% data
                sintetis tanpa koneksi ke portal pemerintah maupun bank.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-sn-ink-muted">
              <button
                type="button"
                onClick={() => {
                  void handleStartDemo('ALL', true)
                }}
                className="cursor-pointer underline decoration-sn-border-strong underline-offset-4 hover:text-sn-pine"
              >
                Buka Demo Interaktif
              </button>
              <a
                href="https://github.com/Mufath/selaras-nadi"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-sn-border-strong underline-offset-4 hover:text-sn-pine"
              >
                Repositori GitHub
              </a>
              <a
                href={`${API_BASE_URL}/docs`}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-sn-border-strong underline-offset-4 hover:text-sn-pine"
              >
                API Docs
              </a>
            </div>
          </div>
        </footer>
      </div>
    )
  }

  // WORKSPACE VIEW: Clean Mercury / Ramp Light SaaS Shell
  return (
    <div className="flex min-h-screen flex-col bg-sn-workspace lg:flex-row">
      {/* Desktop Left Sidebar (256px, crisp white surface with hairline border) */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-sn-border bg-sn-surface p-4 lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div>
          <div className="flex items-center justify-between gap-2 px-1 pb-3">
            <button
              type="button"
              onClick={() => switchView('landing')}
              className="flex cursor-pointer items-center gap-2.5 text-left"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sn-pine text-sn-pine-fg">
                <Anchor className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <span className="font-display-editorial text-lg font-medium text-sn-ink">
                SelarasNADI
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => switchView('landing')}
            className="mb-4 inline-flex w-full cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-sn-ink-muted transition-colors hover:bg-sn-canvas hover:text-sn-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>Kembali ke Beranda</span>
          </button>

          <p className="px-2.5 pb-1.5 text-xs font-medium text-sn-ink-muted">Ruang Kerja</p>
          <nav aria-label="Menu ruang kerja SelarasNADI" className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = activeStage === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => setActiveStage(item.id)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isActive
                      ? 'bg-sn-pine text-sn-pine-fg'
                      : 'text-sn-ink hover:bg-sn-canvas'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive ? 'text-sn-pine-fg' : 'text-sn-ink-muted'
                      }`}
                      strokeWidth={1.75}
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{item.label}</span>
                      <span
                        className={`block truncate text-xs ${
                          isActive ? 'text-sn-pine-fg/80' : 'text-sn-ink-muted'
                        }`}
                      >
                        {item.sub}
                      </span>
                    </span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 ? (
                    <span
                      className={`font-mono-num shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${
                        isActive
                          ? 'bg-sn-pine-hover text-sn-pine-fg'
                          : 'bg-sn-subtle text-sn-ink-secondary'
                      }`}
                    >
                      {item.badge}
                    </span>
                  ) : null}
                </button>
              )
            })}
          </nav>

          {/* Quick Live Trace Inspector Button */}
          <div className="mt-4 border-t border-sn-border pt-4">
            <button
              type="button"
              onClick={() => setTraceModalOpen((prev) => !prev)}
              className="flex w-full cursor-pointer items-center justify-between rounded-lg border border-sn-border bg-sn-canvas px-3 py-2 text-xs font-medium text-sn-ink transition-colors hover:bg-sn-subtle"
            >
              <span className="inline-flex items-center gap-2">
                <Activity className="h-4 w-4 text-sn-pine" strokeWidth={1.75} />
                <span>Trace & Privasi AI</span>
              </span>
              {agentRun ? (
                <span className="font-mono-num rounded bg-sn-ok-bg px-1.5 py-0.5 text-sn-ok-fg">
                  {agentRun.privacy_redactions_count} PII
                </span>
              ) : null}
            </button>
          </div>
        </div>

        {/* Bottom Sidebar: Role Switcher & Connection Status */}
        <div className="space-y-3 border-t border-sn-border pt-4">
          <div>
            <p className="mb-1.5 text-xs font-medium text-sn-ink-muted">Peran Demo (Tanpa Login)</p>
            <CustomSelect
              value={role}
              onValueChange={(val) => {
                setRole(val as ActorRole)
                setNotice(null)
              }}
              options={ROLE_OPTIONS}
              ariaLabel="Pilih peran demo pengguna"
              minWidthClass="w-full"
              prefixIcon={
                role === 'COMMERCIAL_MANAGER' ? (
                  <Briefcase className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                )
              }
            />
          </div>

          <div className="flex items-center justify-between text-xs text-sn-ink-muted">
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  backendOnline ? 'bg-sn-ok-fg' : 'bg-sn-danger-fg'
                }`}
              />
              <span>
                {backendOnline
                  ? health?.llm_mode === 'gemini'
                    ? 'Gemini Live Aktif'
                    : 'Fallback Lokal Aktif'
                  : 'API Offline'}
              </span>
            </span>
            <a
              href={`${API_BASE_URL}/docs`}
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-sn-pine"
            >
              Swagger
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Top Navigation (< lg) */}
      <div className="sticky top-0 z-40 lg:hidden">
        <div className="sn-topbar px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => switchView('landing')}
              className="flex cursor-pointer items-center gap-2 text-left"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sn-pine text-sn-pine-fg">
                <Anchor className="h-4 w-4" strokeWidth={1.75} />
              </span>
              <span className="font-display-editorial text-lg font-medium text-sn-ink">
                SelarasNADI
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTraceModalOpen((prev) => !prev)}
                className="sn-btn-secondary inline-flex h-9 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium"
              >
                <Activity className="h-3.5 w-3.5 text-sn-pine" strokeWidth={1.75} />
                <span>Trace AI</span>
              </button>
              <button
                type="button"
                onClick={() => switchView('landing')}
                className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md px-2 text-xs font-medium text-sn-ink-secondary hover:bg-sn-subtle"
              >
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Beranda</span>
              </button>
            </div>
          </div>

          <div className="mt-2.5">
            <CustomSelect
              value={role}
              onValueChange={(val) => {
                setRole(val as ActorRole)
                setNotice(null)
              }}
              options={ROLE_OPTIONS}
              ariaLabel="Pilih peran demo pengguna"
              minWidthClass="w-full"
              prefixIcon={
                role === 'COMMERCIAL_MANAGER' ? (
                  <Briefcase className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                )
              }
            />
          </div>

          <nav
            aria-label="Navigasi tahapan mobile"
            className="mt-2.5 grid grid-cols-5 gap-1"
          >
            {navItems.map((item) => {
              const isActive = activeStage === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveStage(item.id)}
                  className={`flex min-h-9 cursor-pointer items-center justify-center rounded-md border px-1 text-center text-xs font-medium transition-colors ${
                    isActive
                      ? 'border-sn-pine bg-sn-pine text-sn-pine-fg'
                      : 'border-sn-border bg-sn-surface text-sn-ink-secondary'
                  }`}
                >
                  <span className="truncate">{item.mobileLabel}</span>
                </button>
              )
            })}
          </nav>
        </div>
      </div>

      {/* Main Workspace Content Area */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          {/* Dismissible Contextual Guide Strip */}
          {showGuide ? (
            <div className="mb-5 flex items-start justify-between gap-3 rounded-lg border border-sn-border bg-sn-surface px-4 py-3 text-xs text-sn-ink-secondary">
              <div className="flex items-start gap-2.5">
                <Compass className="mt-0.5 h-4 w-4 shrink-0 text-sn-pine" strokeWidth={1.75} />
                <p className="leading-relaxed">
                  <strong className="text-sn-ink">Panduan Cepat:</strong>{' '}
                  {activeStage === 'overview'
                    ? 'Klik item pada kotak "Perlu Tindakan Anda" untuk langsung memproses pecah MILP, kunci Gate 1, atau cek selisih bank Gate 2. Klik "Muat Dataset 36 PO" untuk skenario 8 pelabuhan.'
                    : activeStage === 'pipeline'
                      ? 'Pilih dataset 21 PO atau 36 PO, tambah PO Custom / Impor JSON, lalu klik "Jalankan Agen AI". Anda juga bisa klik "Uji Guardrail Injeksi" untuk melihat proteksi prompt injection.'
                      : activeStage === 'gate1'
                        ? 'Klik "Pecah Otomatis Jadi Aman (MILP)" pada batch melewati DHE (Rotterdam/Busan), lalu setujui batch aman (Port Klang) agar PDF Dossier terbuka.'
                        : activeStage === 'gate2'
                          ? 'Coba klik "Ajukan Klaim Sengketa" saat masih berperan Manajer Komersial untuk menguji blokir 403, lalu klik "Pindah ke Tim Keuangan" dan proses klaim. Cek juga Kaohsiung (Refusal).'
                          : 'Klik "Verifikasi Keaslian Riwayat" untuk memeriksa rantai hash SHA-256, lalu buka tab "Langkah & Privasi AI" untuk memverifikasi token [BUYER_01] dan [TAX_01].'}
                </p>
              </div>
              <button
                type="button"
                aria-label="Sembunyikan panduan cepat"
                onClick={() => setShowGuide(false)}
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded text-sn-ink-muted hover:bg-sn-subtle hover:text-sn-ink"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          ) : null}

          {/* Calm Status / BFLA 403 Notice */}
          {notice ? (
            <div
              role="status"
              className={`mb-5 flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3.5 text-sm shadow-xs ${
                notice.tone === 'ok'
                  ? 'border-sn-ok-border bg-sn-ok-bg text-sn-ok-fg'
                  : notice.tone === 'warn'
                    ? 'border-sn-warn-border bg-sn-warn-bg text-sn-warn-fg'
                    : 'border-sn-danger-border bg-sn-danger-bg text-sn-danger-fg'
              }`}
            >
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                {notice.tone === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} />
                )}
                <div className="min-w-0">
                  <p className="font-semibold">{notice.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed sm:text-sm">{notice.message}</p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {notice.suggestedRole ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (notice.suggestedRole) {
                        setRole(notice.suggestedRole)
                        setNotice(null)
                      }
                    }}
                    className="sn-btn-primary inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-xs font-medium"
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Pindah ke {roleLabel(notice.suggestedRole)}</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setNotice(null)}
                  className="cursor-pointer rounded px-2 py-1 text-xs underline underline-offset-2 opacity-80 hover:opacity-100"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : null}

          {/* Active Stage Content */}
          {activeStage === 'overview' ? (
            <OverviewStage
              health={health}
              orders={orders}
              batches={batches}
              settlements={settlements}
              agentRun={agentRun}
              runningAgent={runningAgent}
              loadingScenario={loadingScenario}
              onRunAgent={() => {
                void handleRunAgent()
              }}
              onLoadExtended={() => {
                void handleStartDemo('EXTENDED', true)
              }}
              onOpenTrace={() => setTraceModalOpen(true)}
              onNavigate={setActiveStage}
              onInspectBatch={(id) => {
                setFocusedBatchId(id)
                setActiveStage('gate1')
              }}
              onInspectSettlement={(id) => {
                setFocusedSettlementId(id)
                setActiveStage('gate2')
              }}
            />
          ) : activeStage === 'pipeline' ? (
            <PipelineStage
              scenarioId={scenarioId}
              onScenarioChange={setScenarioId}
              instruction={instruction}
              onInstructionChange={setInstruction}
              orders={orders}
              fxRateIdr={policy?.fx_rate_idr ?? 16_000}
              health={health}
              agentRun={agentRun}
              loadingScenario={loadingScenario}
              runningAgent={runningAgent}
              savingCustom={savingCustom}
              onLoadScenario={(target) => {
                void handleLoadScenario(target)
              }}
              onRunAgent={() => {
                void handleRunAgent()
              }}
              onCreateCustomOrder={handleCreateCustomOrder}
              onBulkImportOrders={handleBulkImportOrders}
              onDeleteOrder={handleDeleteOrder}
              onNextStage={() => setActiveStage('gate1')}
              onOpenTrace={() => setTraceModalOpen(true)}
            />
          ) : activeStage === 'gate1' ? (
            <Gate1MasterDetail
              role={role}
              onSwitchRole={(r) => {
                setRole(r)
                setNotice(null)
              }}
              batches={batches}
              initialBatchId={focusedBatchId}
              fxRateIdr={policy?.fx_rate_idr ?? 16_000}
              dheThresholdUsd={policy?.dhe_threshold_usd ?? 250_000}
              busyBatchId={busyBatchId}
              onGate1Decision={(batchId, decision, note) => {
                void handleGate1Decision(batchId, decision, note)
              }}
              onApplySafeSplit={(batchId) => {
                void handleApplySafeSplit(batchId)
              }}
              onNextStage={() => setActiveStage('gate2')}
              onGoToPipeline={() => setActiveStage('pipeline')}
            />
          ) : activeStage === 'gate2' ? (
            <Gate2MasterDetail
              role={role}
              onSwitchRole={(r) => {
                setRole(r)
                setNotice(null)
              }}
              settlements={settlements}
              batches={batches}
              initialSettlementId={focusedSettlementId}
              confidenceThreshold={policy?.confidence_threshold ?? 0.7}
              busySettlementId={busySettlementId}
              onGate2Decision={(settlementId, decision, note, webhookUrl) => {
                void handleGate2Decision(settlementId, decision, note, webhookUrl)
              }}
              onNextStage={() => setActiveStage('audit')}
              onGoToPipeline={() => setActiveStage('pipeline')}
            />
          ) : (
            <AuditPolicyWorkspace
              auditLogs={auditLogs}
              auditVerify={auditVerify}
              verifyingAudit={verifyingAudit}
              onVerifyAudit={() => {
                void handleVerifyAudit()
              }}
              policy={policy}
              agentRun={agentRun}
              runningAgent={runningAgent}
              onRunAgent={() => {
                void handleRunAgent()
              }}
            />
          )}
        </div>
      </main>

      {/* Slide-Over AI Trace & Privacy Payload Drawer */}
      {traceModalOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspektor Jejak & Privasi AI"
          className="fixed inset-0 z-50 flex justify-end bg-sn-ink/35 backdrop-blur-[1px]"
          onClick={() => setTraceModalOpen(false)}
        >
          <div
            className="sn-scroll h-full w-full max-w-xl overflow-y-auto border-l border-sn-border bg-sn-canvas p-4 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-sn-ink">Inspektor Jejak & Privasi AI</p>
              <button
                type="button"
                onClick={() => setTraceModalOpen(false)}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-sn-border bg-sn-surface text-sn-ink-secondary hover:text-sn-ink"
                aria-label="Tutup panel trace AI"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <AgentTracePanel
              agentRun={agentRun}
              runningAgent={runningAgent}
              onRunAgent={() => {
                void handleRunAgent()
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  )
}
