from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class StrictRequest(BaseModel):
    """Rejects unknown fields (OWASP API3 mass-assignment prevention)."""

    model_config = ConfigDict(extra="forbid")


class LoadScenarioRequest(StrictRequest):
    scenario_id: Literal["ALL", "SCN-01", "SCN-02", "SCN-03", "EXTENDED"] = "ALL"
    reset: bool = True


class CreateCustomOrderRequest(StrictRequest):
    buyer_name: str = Field(min_length=2, max_length=110)
    buyer_code: Optional[str] = Field(default=None, max_length=40)
    buyer_tax_id_masked: str = Field(default="09.111.222.3-404.000", max_length=40)
    contract_ref: str = Field(default="CTR-CUSTOM-2027-001|REK-DEMO-778899", max_length=120)
    hs_code: str = Field(default="1511.10.00", max_length=20)
    commodity_grade: str = Field(default="CPO FFA<=4.5%", max_length=40)
    port_dest: str = Field(min_length=2, max_length=80)
    qty_mt: float = Field(gt=0, le=5000)
    unit_price_idr: int = Field(ge=5_000_000, le=30_000_000)
    ship_window_start: str = Field(default="2027-01-10", pattern=r"^\d{4}-\d{2}-\d{2}$")
    ship_window_end: str = Field(default="2027-01-20", pattern=r"^\d{4}-\d{2}-\d{2}$")
    daily_delay_penalty_idr: int = Field(default=750_000, ge=0, le=50_000_000)
    daily_storage_cost_idr: int = Field(default=140_000, ge=0, le=20_000_000)
    vessel_congestion_idx: float = Field(default=0.22, ge=0.0, le=1.0)
    notes_untrusted: str = Field(default="Custom CPO export order.", max_length=400)
    scenario_id: Literal["CUSTOM", "SCN-01", "SCN-02"] = "CUSTOM"


class BulkCustomOrdersRequest(StrictRequest):
    orders: List[CreateCustomOrderRequest] = Field(min_length=1, max_length=30)
    reset_custom: bool = False


class AgentRunRequest(StrictRequest):
    instruction: str = Field(
        default="Optimalkan batch PO CPO bulan ini, periksa batas DHE SDA, dan rekonsiliasi settlement pasca-kirim.",
        min_length=5,
        max_length=1000,
    )
    scenario_id: Literal["ALL", "SCN-01", "SCN-02", "SCN-03", "EXTENDED", "CUSTOM"] = "ALL"


class Gate1DecisionRequest(StrictRequest):
    decision: Literal["APPROVED", "REJECTED"]
    note: str = Field(default="", max_length=400)


class Gate2DecisionRequest(StrictRequest):
    decision: Literal["APPROVED", "DISPUTE_CLAIM", "HOLD_MANUAL"]
    note: str = Field(default="", max_length=400)
    webhook_url: Optional[str] = Field(default="mock://finance-alerts", max_length=300)


class AgentStepOut(BaseModel):
    step_no: int
    tool_name: str
    status: str
    duration_ms: int
    summary: str
    output_preview: Dict[str, Any] = Field(default_factory=dict)


class AgentRunResponse(BaseModel):
    run_id: str
    scenario_id: str
    mode: str
    guardrail_status: str
    guardrail_alerts: List[str]
    privacy_redactions_count: int
    masked_llm_payload_preview: Dict[str, Any]
    steps: List[AgentStepOut]
    batches_created: List[str]
    settlements_evaluated: List[str]
    executive_summary: str


class AuditVerifyResponse(BaseModel):
    valid: bool
    checked_records: int
    broken_at_log_id: Optional[str] = None
    message: str
