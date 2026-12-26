import type {
  ActorRole,
  AgentRunResponse,
  AgentRunSummaryOut,
  AuditLogOut,
  AuditVerifyResponse,
  BulkCustomOrdersResponse,
  CreateCustomOrderPayload,
  ExportBatchOut,
  ExportOrderOut,
  Gate1Response,
  Gate2Response,
  HealthResponse,
  PolicyRuleOut,
  SafeSplitResponse,
  ScenarioId,
  ScenarioLoadResponse,
  SettlementRecordOut,
} from '../types/api'

const RAW_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || 'http://localhost:8000'
export const API_BASE_URL = RAW_BASE.replace(/\/+$/, '')

export class ApiError extends Error {
  status: number
  detail: string
  requiredRole?: ActorRole

  constructor(status: number, detail: string) {
    super(detail)
    this.name = 'ApiError'
    this.status = status
    this.detail = detail
    if (status === 403) {
      const reqMatch = detail.match(/requires role '([A-Z_]+)'/i)
      const extracted = reqMatch?.[1]?.toUpperCase()
      if (extracted === 'COMMERCIAL_MANAGER' || extracted === 'FINANCE_CONTROLLER') {
        this.requiredRole = extracted
      } else if (detail.includes('Gate 1')) {
        this.requiredRole = 'COMMERCIAL_MANAGER'
      } else if (detail.includes('Gate 2')) {
        this.requiredRole = 'FINANCE_CONTROLLER'
      }
    }
  }
}

export function actorDisplayName(role: ActorRole): string {
  return role === 'COMMERCIAL_MANAGER'
    ? 'Mufath (Commercial Manager)'
    : 'Adel (Finance Controller)'
}

function makeIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'DELETE'
    role?: ActorRole
    withIdempotency?: boolean
    body?: unknown
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
  }

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  if (options.role) {
    headers['X-Actor-Role'] = options.role
    headers['X-Actor-Name'] = actorDisplayName(options.role)
  }
  if (options.withIdempotency) {
    headers['X-Idempotency-Key'] = makeIdempotencyKey()
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  })

  if (!res.ok) {
    let detail = `Permintaan gagal (HTTP ${res.status}).`
    try {
      const errData = (await res.json()) as { detail?: unknown }
      if (typeof errData.detail === 'string') {
        detail = errData.detail
      } else if (Array.isArray(errData.detail) && errData.detail.length > 0) {
        detail = String((errData.detail[0] as { msg?: string }).msg ?? detail)
      }
    } catch {
      // keep default error text
    }
    throw new ApiError(res.status, detail)
  }

  return (await res.json()) as T
}

export const api = {
  getHealth: () => requestJson<HealthResponse>('/health'),

  getPolicy: () => requestJson<PolicyRuleOut>('/api/v1/policy'),

  loadScenario: (scenarioId: Exclude<ScenarioId, 'CUSTOM'>, reset = true) =>
    requestJson<ScenarioLoadResponse>('/api/v1/scenarios/load', {
      method: 'POST',
      body: { scenario_id: scenarioId, reset },
    }),

  listOrders: (scenarioId?: ScenarioId) => {
    const query =
      scenarioId && scenarioId !== 'ALL' && scenarioId !== 'EXTENDED'
        ? `?scenario_id=${encodeURIComponent(scenarioId)}`
        : ''
    return requestJson<ExportOrderOut[]>(`/api/v1/orders${query}`)
  },

  createCustomOrder: (payload: CreateCustomOrderPayload) =>
    requestJson<ExportOrderOut>('/api/v1/orders/custom', {
      method: 'POST',
      body: payload,
    }),

  createBulkCustomOrders: (orders: CreateCustomOrderPayload[], resetCustom = false) =>
    requestJson<BulkCustomOrdersResponse>('/api/v1/orders/bulk', {
      method: 'POST',
      body: { orders, reset_custom: resetCustom },
    }),

  deleteOrder: (orderId: string) =>
    requestJson<{ deleted: boolean; order_id: string }>(
      `/api/v1/orders/${encodeURIComponent(orderId)}`,
      { method: 'DELETE' },
    ),

  listBatches: () => requestJson<ExportBatchOut[]>('/api/v1/batches'),

  listSettlements: () => requestJson<SettlementRecordOut[]>('/api/v1/settlements'),

  runAgent: (role: ActorRole, scenarioId: ScenarioId, instruction: string) =>
    requestJson<AgentRunResponse>('/api/v1/agent/run', {
      method: 'POST',
      role,
      body: { scenario_id: scenarioId, instruction },
    }),

  listAgentRuns: () => requestJson<AgentRunSummaryOut[]>('/api/v1/agent/runs'),

  getAgentRun: (runId: string) =>
    requestJson<AgentRunResponse>(`/api/v1/agent/runs/${encodeURIComponent(runId)}`),

  decideGate1: (
    role: ActorRole,
    batchId: string,
    decision: 'APPROVED' | 'REJECTED',
    note: string,
  ) =>
    requestJson<Gate1Response>(`/api/v1/batches/${encodeURIComponent(batchId)}/gate1`, {
      method: 'POST',
      role,
      withIdempotency: true,
      body: { decision, note },
    }),

  applySafeSplit: (role: ActorRole, batchId: string) =>
    requestJson<SafeSplitResponse>(
      `/api/v1/batches/${encodeURIComponent(batchId)}/apply-safe-split`,
      {
        method: 'POST',
        role,
        withIdempotency: true,
      },
    ),

  getDossierUrl: (batchId: string) =>
    `${API_BASE_URL}/api/v1/batches/${encodeURIComponent(batchId)}/dossier.pdf`,

  decideGate2: (
    role: ActorRole,
    settlementId: string,
    decision: 'APPROVED' | 'DISPUTE_CLAIM' | 'HOLD_MANUAL',
    note: string,
    webhookUrl: string,
  ) =>
    requestJson<Gate2Response>(`/api/v1/settlements/${encodeURIComponent(settlementId)}/gate2`, {
      method: 'POST',
      role,
      withIdempotency: true,
      body: {
        decision,
        note,
        webhook_url: webhookUrl.trim() || null,
      },
    }),

  listAuditLogs: (limit = 60) => requestJson<AuditLogOut[]>(`/api/v1/audit?limit=${limit}`),

  verifyAuditChain: () => requestJson<AuditVerifyResponse>('/api/v1/audit/verify'),
}
