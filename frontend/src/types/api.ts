export type ActorRole = 'COMMERCIAL_MANAGER' | 'FINANCE_CONTROLLER'

export type ScenarioId = 'ALL' | 'EXTENDED' | 'SCN-01' | 'SCN-02' | 'SCN-03' | 'CUSTOM'

export type WorkspaceTab = 'overview' | 'pipeline' | 'gate1' | 'gate2' | 'audit'

export interface HealthResponse {
  status: string
  service: string
  version: string
  llm_mode: string
}

export interface PolicyRuleOut {
  rule_id: string
  commodity_code: string
  regulation_ref: string
  fixed_fee_idr: number
  var_fee_pct: number
  min_var_fee_idr: number
  dhe_threshold_usd: number
  dhe_retention_pct: number
  dhe_retention_months: number
  fx_rate_idr: number
  dhe_opp_cost_rate: number
  confidence_threshold: number
  effective_date: string
}

export interface ScenarioLoadResponse {
  status: string
  scenario_id: ScenarioId
  orders_loaded: number
  batches_seeded: number
  settlements_loaded: number
}

export interface CreateCustomOrderPayload {
  buyer_name: string
  buyer_code?: string
  buyer_tax_id_masked?: string
  contract_ref?: string
  hs_code?: string
  commodity_grade?: string
  port_dest: string
  qty_mt: number
  unit_price_idr: number
  ship_window_start: string
  ship_window_end: string
  daily_delay_penalty_idr?: number
  daily_storage_cost_idr?: number
  vessel_congestion_idx?: number
  notes_untrusted?: string
  scenario_id?: 'CUSTOM' | 'SCN-01' | 'SCN-02'
}

export interface BulkCustomOrdersResponse {
  created_count: number
  orders: ExportOrderOut[]
}

export interface ExportOrderOut {
  order_id: string
  scenario_id: string
  batch_id: string | null
  buyer_code: string
  buyer_name: string
  hs_code: string
  commodity_grade: string
  port_dest: string
  qty_mt: number
  unit_price_idr: number
  fob_value_idr: number
  ship_window_start: string
  ship_window_end: string
  vessel_congestion_idx: number
  status: string
  classified_ref_encrypted: boolean
}

export interface ExportBatchOut {
  batch_id: string
  scenario_id: string
  rule_id: string
  status: string
  commodity_group: string
  buyer_code: string
  buyer_name: string
  hs_code: string
  port_dest: string
  order_count: number
  total_qty_mt: number
  total_fob_idr: number
  separate_dsi_fee_idr: number
  batched_dsi_fee_idr: number
  gross_saving_idr: number
  delay_penalty_idr: number
  storage_cost_idr: number
  dhe_lock_flag: boolean
  dhe_liquidity_cost_idr: number
  net_saving_idr: number
  ml_delay_risk_score: number
  recommendation: string
  compliance_flags: string[]
  rationale: string
  dossier_available: boolean
}

export interface SafeSplitResponse {
  parent_batch_id: string
  safe_batch: ExportBatchOut
  released_order_ids: string[]
}

export interface Gate1Response {
  idempotent_replay: boolean
  approval_id: string
  batch: ExportBatchOut
}

export interface WebhookDeliveryOut {
  target: string
  mode: string
  delivered: boolean
  status_code?: number
  note?: string
}

export interface SettlementRecordOut {
  settlement_id: string
  batch_id: string
  scenario_id: string
  peb_fob_idr: number
  final_invoice_idr: number | null
  coa_present: boolean
  cow_present: boolean
  final_invoice_present: boolean
  cow_weight_adj_idr: number
  dsi_total_fee_idr: number
  bank_fee_idr: number
  fx_variance_idr: number
  expected_net_idr: number
  received_net_idr: number
  variance_idr: number
  unexplained_variance_idr: number
  fx_rate_used: number
  ml_anomaly_score: number
  ml_is_anomaly: boolean
  match_confidence: number
  classification: string | null
  status: string
  webhook_delivery: WebhookDeliveryOut | null
  classified_bank_acct_encrypted: boolean
}

export interface Gate2Response {
  idempotent_replay: boolean
  approval_id: string
  settlement: SettlementRecordOut
}

export interface AgentStepOut {
  step_no: number
  tool_name: string
  status: string
  duration_ms: number
  summary: string
  output_preview: Record<string, unknown>
}

export interface AgentRunResponse {
  run_id: string
  scenario_id: string
  mode: string
  guardrail_status: string
  guardrail_alerts: string[]
  privacy_redactions_count: number
  masked_llm_payload_preview: Record<string, unknown>
  steps: AgentStepOut[]
  batches_created: string[]
  settlements_evaluated: string[]
  executive_summary: string
}

export interface AgentRunSummaryOut {
  run_id: string
  scenario_id: string
  mode: string
  guardrail_status: string
  privacy_redactions_count: number
  created_at: string
}

export interface AuditLogOut {
  id: number
  log_id: string
  batch_id: string | null
  run_id: string | null
  event_type: string
  actor_role: string
  tool_name: string | null
  summary: string
  payload_hash: string
  prev_hash: string
  entry_hash: string
  created_at_iso: string
}

export interface AuditVerifyResponse {
  valid: boolean
  checked_records: number
  broken_at_log_id: string | null
  message: string
}
