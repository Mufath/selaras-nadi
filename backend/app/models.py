from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Optional

from sqlalchemy import (
    BigInteger,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PolicyRule(Base):
    """Configurable regulatory rules table (DSI tariffs + DHE SDA parameters)."""

    __tablename__ = "policy_rules"

    rule_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    commodity_code: Mapped[str] = mapped_column(String(32), index=True)
    regulation_ref: Mapped[str] = mapped_column(String(120))
    fixed_fee_idr: Mapped[int] = mapped_column(BigInteger, default=2_500_000)
    var_fee_pct: Mapped[float] = mapped_column(Float, default=0.005)
    min_var_fee_idr: Mapped[int] = mapped_column(BigInteger, default=10_000)
    dhe_threshold_usd: Mapped[int] = mapped_column(BigInteger, default=250_000)
    dhe_retention_pct: Mapped[float] = mapped_column(Float, default=1.0)
    dhe_retention_months: Mapped[int] = mapped_column(Integer, default=12)
    fx_rate_idr: Mapped[int] = mapped_column(Integer, default=16_000)
    dhe_opp_cost_rate: Mapped[float] = mapped_column(Float, default=0.035)
    min_unit_price_idr: Mapped[int] = mapped_column(BigInteger, default=11_500_000)  # IDR/MT floor
    max_unit_price_idr: Mapped[int] = mapped_column(BigInteger, default=18_500_000)  # IDR/MT cap
    confidence_threshold: Mapped[float] = mapped_column(Float, default=0.70)
    effective_date: Mapped[date] = mapped_column(Date, default=date(2027, 1, 1))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ExportBatch(Base):
    """Single Batch ID binding Stage 1 (Pre-Shipment) and Stage 2 (Post-Shipment)."""

    __tablename__ = "export_batches"

    batch_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    scenario_id: Mapped[str] = mapped_column(String(24), index=True)
    rule_id: Mapped[str] = mapped_column(String(40), ForeignKey("policy_rules.rule_id"))
    status: Mapped[str] = mapped_column(String(32), index=True, default="PENDING_GATE1")
    commodity_group: Mapped[str] = mapped_column(String(32), default="CPO")
    buyer_code: Mapped[str] = mapped_column(String(40))
    buyer_name: Mapped[str] = mapped_column(String(120))
    hs_code: Mapped[str] = mapped_column(String(20))
    port_dest: Mapped[str] = mapped_column(String(80))
    order_count: Mapped[int] = mapped_column(Integer)
    total_qty_mt: Mapped[float] = mapped_column(Float)
    total_fob_idr: Mapped[int] = mapped_column(BigInteger)
    separate_dsi_fee_idr: Mapped[int] = mapped_column(BigInteger)
    batched_dsi_fee_idr: Mapped[int] = mapped_column(BigInteger)
    gross_saving_idr: Mapped[int] = mapped_column(BigInteger)
    delay_penalty_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    storage_cost_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    dhe_lock_flag: Mapped[bool] = mapped_column(Boolean, default=False)
    dhe_liquidity_cost_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    net_saving_idr: Mapped[int] = mapped_column(BigInteger)
    ml_delay_risk_score: Mapped[float] = mapped_column(Float, default=0.0)
    recommendation: Mapped[str] = mapped_column(String(40))
    compliance_flags_json: Mapped[str] = mapped_column(Text, default="[]")
    rationale: Mapped[str] = mapped_column(Text, default="")
    gate1_idempotency_key: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class ExportOrder(Base):
    """Individual CPO purchase order; sensitive contract refs encrypted at rest."""

    __tablename__ = "export_orders"

    order_id: Mapped[str] = mapped_column(String(40), primary_key=True)
    scenario_id: Mapped[str] = mapped_column(String(24), index=True)
    batch_id: Mapped[Optional[str]] = mapped_column(
        String(48), ForeignKey("export_batches.batch_id"), nullable=True, index=True
    )
    buyer_code: Mapped[str] = mapped_column(String(40), index=True)
    buyer_name: Mapped[str] = mapped_column(String(120))
    buyer_tax_id_masked: Mapped[str] = mapped_column(String(40))
    encrypted_contract_ref: Mapped[str] = mapped_column(Text)  # Fernet encrypted L3 secret
    hs_code: Mapped[str] = mapped_column(String(20), index=True)
    commodity_grade: Mapped[str] = mapped_column(String(40), default="CPO FFA<=5%")
    port_dest: Mapped[str] = mapped_column(String(80), index=True)
    qty_mt: Mapped[float] = mapped_column(Float)
    unit_price_idr: Mapped[int] = mapped_column(BigInteger)
    fob_value_idr: Mapped[int] = mapped_column(BigInteger)
    ship_window_start: Mapped[date] = mapped_column(Date)
    ship_window_end: Mapped[date] = mapped_column(Date)
    daily_delay_penalty_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    daily_storage_cost_idr: Mapped[int] = mapped_column(BigInteger, default=150_000)
    vessel_congestion_idx: Mapped[float] = mapped_column(Float, default=0.25)
    notes_untrusted: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(32), default="OPEN")


class SettlementRecord(Base):
    """Post-shipment 3-way reconciliation record linked to Batch ID."""

    __tablename__ = "settlements"

    settlement_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    batch_id: Mapped[str] = mapped_column(String(48), ForeignKey("export_batches.batch_id"), index=True)
    scenario_id: Mapped[str] = mapped_column(String(24), index=True)
    peb_fob_idr: Mapped[int] = mapped_column(BigInteger)
    final_invoice_idr: Mapped[Optional[int]] = mapped_column(BigInteger, nullable=True)
    coa_present: Mapped[bool] = mapped_column(Boolean, default=True)
    cow_present: Mapped[bool] = mapped_column(Boolean, default=True)
    final_invoice_present: Mapped[bool] = mapped_column(Boolean, default=True)
    cow_weight_adj_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    dsi_total_fee_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    bank_fee_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    fx_variance_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    expected_net_idr: Mapped[int] = mapped_column(BigInteger)
    received_net_idr: Mapped[int] = mapped_column(BigInteger)
    variance_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    unexplained_variance_idr: Mapped[int] = mapped_column(BigInteger, default=0)
    fx_rate_used: Mapped[int] = mapped_column(Integer, default=16_000)
    ml_anomaly_score: Mapped[float] = mapped_column(Float, default=0.0)
    ml_is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False)
    match_confidence: Mapped[float] = mapped_column(Float, default=0.0)
    classification: Mapped[str] = mapped_column(String(48), default="UNPROCESSED")
    status: Mapped[str] = mapped_column(String(32), default="PENDING_RECONCILE")
    bank_remittance_note_untrusted: Mapped[str] = mapped_column(Text, default="")
    encrypted_bank_acct_ref: Mapped[str] = mapped_column(Text, default="")
    gate2_idempotency_key: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    webhook_delivery_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now)


class HITLApproval(Base):
    """Explicit record of Gate 1 (Commercial) and Gate 2 (Finance) decisions."""

    __tablename__ = "hitl_approvals"

    approval_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    batch_id: Mapped[str] = mapped_column(String(48), index=True)
    settlement_id: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    gate_type: Mapped[str] = mapped_column(String(16))  # GATE1 | GATE2
    actor_role: Mapped[str] = mapped_column(String(32))
    actor_name: Mapped[str] = mapped_column(String(80))
    decision: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(Text, default="")
    idempotency_key: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    decided_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)


class AuditLog(Base):
    """Append-only tamper-evident SHA-256 hash-chained audit trail (zero plaintext secrets)."""

    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    log_id: Mapped[str] = mapped_column(String(48), unique=True, index=True)
    batch_id: Mapped[Optional[str]] = mapped_column(String(48), nullable=True, index=True)
    run_id: Mapped[Optional[str]] = mapped_column(String(48), nullable=True)
    event_type: Mapped[str] = mapped_column(String(64), index=True)
    actor_role: Mapped[str] = mapped_column(String(32))
    tool_name: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    summary: Mapped[str] = mapped_column(String(300))
    payload_hash: Mapped[str] = mapped_column(String(64))
    prev_hash: Mapped[str] = mapped_column(String(64))
    entry_hash: Mapped[str] = mapped_column(String(64))
    created_at_iso: Mapped[str] = mapped_column(String(40))


class AgentRun(Base):
    """Persisted Live Agent Trace & Privacy Payload Preview for UI inspection."""

    __tablename__ = "agent_runs"

    run_id: Mapped[str] = mapped_column(String(48), primary_key=True)
    scenario_id: Mapped[str] = mapped_column(String(24))
    mode: Mapped[str] = mapped_column(String(32))
    instruction_sanitized: Mapped[str] = mapped_column(Text)
    guardrail_status: Mapped[str] = mapped_column(String(32))
    guardrail_alerts_json: Mapped[str] = mapped_column(Text, default="[]")
    privacy_redactions_count: Mapped[int] = mapped_column(Integer, default=0)
    masked_llm_payload_json: Mapped[str] = mapped_column(Text, default="{}")
    steps_json: Mapped[str] = mapped_column(Text, default="[]")
    executive_summary: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now)
