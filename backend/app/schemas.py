from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class StrictRequest(BaseModel):
    """Rejects unknown fields (OWASP API3 mass-assignment prevention)."""

    model_config = ConfigDict(extra="forbid")


class LoadScenarioRequest(StrictRequest):
    scenario_id: Literal["ALL", "SCN-01", "SCN-02", "SCN-03"] = "ALL"
    reset: bool = True


class AgentRunRequest(StrictRequest):
    instruction: str = Field(
        default="Optimalkan batch PO CPO bulan ini, periksa batas DHE SDA, dan rekonsiliasi settlement pasca-kirim.",
        min_length=5,
        max_length=1000,
    )
    scenario_id: Literal["ALL", "SCN-01", "SCN-02", "SCN-03"] = "ALL"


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
