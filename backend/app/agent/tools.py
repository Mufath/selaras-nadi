from __future__ import annotations

import json
import uuid
from typing import Any, Dict, List

from sqlalchemy.orm import Session

from app.engines.batch_optimizer import BatchEvaluation, optimize_open_orders
from app.engines.reconciler import reconcile_settlement_3way
from app.models import ExportBatch, ExportOrder, PolicyRule, SettlementRecord
from app.security.guardrails import scan_and_sanitize_untrusted_text
from app.services.audit_service import append_audit_event
from app.services.seed_scenarios import ensure_default_policy

# Explicit tool allowlist - LLM NEVER receives a tool capable of approving Gate 1 or Gate 2
ALLOWLISTED_TOOL_NAMES = (
    "get_active_policy",
    "fetch_open_orders",
    "sanitize_untrusted_documents",
    "run_batch_optimizer",
    "propose_batch_drafts",
    "fetch_pending_settlements",
    "run_3way_reconcile_and_ml",
)


def tool_get_active_policy(db: Session) -> Dict[str, Any]:
    rule = ensure_default_policy(db)
    return {
        "rule_id": rule.rule_id,
        "commodity_code": rule.commodity_code,
        "regulation_ref": rule.regulation_ref,
        "fixed_fee_idr": rule.fixed_fee_idr,
        "var_fee_pct": rule.var_fee_pct,
        "min_var_fee_idr": rule.min_var_fee_idr,
        "dhe_threshold_usd": rule.dhe_threshold_usd,
        "fx_rate_idr": rule.fx_rate_idr,
        "confidence_threshold": rule.confidence_threshold,
    }


def tool_fetch_open_orders(db: Session, scenario_id: str) -> List[ExportOrder]:
    q = db.query(ExportOrder).filter(ExportOrder.status == "OPEN")
    if scenario_id not in ("ALL", "EXTENDED"):
        q = q.filter(ExportOrder.scenario_id == scenario_id)
    return q.order_by(ExportOrder.order_id.asc()).all()


def tool_sanitize_untrusted_documents(
    orders: List[ExportOrder],
    settlements: List[SettlementRecord],
) -> List[str]:
    alerts: List[str] = []
    for o in orders:
        res = scan_and_sanitize_untrusted_text(o.notes_untrusted, source_label=o.order_id)
        if res.alerts:
            alerts.extend(res.alerts)
            o.notes_untrusted = res.sanitized_text
    for s in settlements:
        res = scan_and_sanitize_untrusted_text(
            s.bank_remittance_note_untrusted, source_label=s.settlement_id
        )
        if res.alerts:
            alerts.extend(res.alerts)
            s.bank_remittance_note_untrusted = res.sanitized_text
    return alerts


def tool_run_batch_optimizer(orders: List[ExportOrder], rule: PolicyRule) -> List[BatchEvaluation]:
    if not orders:
        return []
    return optimize_open_orders(orders, rule)


def tool_propose_batch_drafts(
    db: Session,
    evaluations: List[BatchEvaluation],
    rule: PolicyRule,
    run_id: str,
) -> List[ExportBatch]:
    """Persist DRAFT / PENDING_GATE1 / SPLIT_RECOMMENDED batches; NEVER locks Gate 1 directly."""
    created: List[ExportBatch] = []
    for idx, ev in enumerate(evaluations, start=1):
        scn_slug = ev.scenario_id.replace("-", "")
        batch_id = f"BATCH-{scn_slug}-{idx:02d}-{uuid.uuid4().hex[:4].upper()}"
        batch = ExportBatch(
            batch_id=batch_id,
            scenario_id=ev.scenario_id,
            rule_id=rule.rule_id,
            status=ev.initial_status,
            commodity_group=rule.commodity_code,
            buyer_code=ev.buyer_code,
            buyer_name=ev.buyer_name,
            hs_code=ev.hs_code,
            port_dest=ev.port_dest,
            order_count=ev.order_count,
            total_qty_mt=ev.total_qty_mt,
            total_fob_idr=ev.total_fob_idr,
            separate_dsi_fee_idr=ev.separate_dsi_fee_idr,
            batched_dsi_fee_idr=ev.batched_dsi_fee_idr,
            gross_saving_idr=ev.gross_saving_idr,
            delay_penalty_idr=ev.delay_penalty_idr,
            storage_cost_idr=ev.storage_cost_idr,
            dhe_lock_flag=ev.dhe_lock_flag,
            dhe_liquidity_cost_idr=ev.dhe_liquidity_cost_idr,
            net_saving_idr=ev.net_saving_idr,
            ml_delay_risk_score=ev.ml_delay_risk_score,
            recommendation=ev.recommendation,
            compliance_flags_json=json.dumps(ev.compliance_flags),
            rationale=ev.rationale,
        )
        db.add(batch)
        db.flush()

        # Link orders to proposed draft batch
        orders = db.query(ExportOrder).filter(ExportOrder.order_id.in_(ev.order_ids)).all()
        for o in orders:
            o.batch_id = batch_id
            o.status = "PROPOSED_BATCH"

        append_audit_event(
            db,
            event_type="BATCH_DRAFT_PROPOSED",
            actor_role="AI_AGENT",
            batch_id=batch_id,
            run_id=run_id,
            tool_name="propose_batch_drafts",
            summary=f"Proposed {batch_id} ({ev.recommendation}, net_saving=Rp{ev.net_saving_idr:,}). Awaiting Gate 1.",
            payload={
                "batch_id": batch_id,
                "order_ids": ev.order_ids,
                "net_saving_idr": ev.net_saving_idr,
                "dhe_lock_flag": ev.dhe_lock_flag,
                "recommendation": ev.recommendation,
            },
        )
        created.append(batch)
    return created


def tool_fetch_pending_settlements(db: Session, scenario_id: str) -> List[SettlementRecord]:
    q = db.query(SettlementRecord).filter(SettlementRecord.status == "PENDING_RECONCILE")
    if scenario_id not in ("ALL", "EXTENDED"):
        q = q.filter(SettlementRecord.scenario_id == scenario_id)
    return q.order_by(SettlementRecord.settlement_id.asc()).all()


def tool_run_3way_reconcile_and_ml(
    db: Session,
    settlements: List[SettlementRecord],
    rule: PolicyRule,
    run_id: str,
) -> List[Dict[str, Any]]:
    """Run deterministic 3-way match + Isolation Forest anomaly + Refusal Gate; NEVER commits Gate 2."""
    results: List[Dict[str, Any]] = []
    for s in settlements:
        outcome = reconcile_settlement_3way(s, rule)
        s.expected_net_idr = outcome.expected_net_idr
        s.variance_idr = outcome.variance_idr
        s.unexplained_variance_idr = outcome.unexplained_variance_idr
        s.ml_anomaly_score = outcome.ml_anomaly_score
        s.ml_is_anomaly = outcome.ml_is_anomaly
        s.match_confidence = outcome.match_confidence
        s.classification = outcome.classification
        s.status = outcome.next_status

        append_audit_event(
            db,
            event_type="SETTLEMENT_RECONCILED_DRAFT",
            actor_role="AI_AGENT",
            batch_id=s.batch_id,
            run_id=run_id,
            tool_name="run_3way_reconcile_and_ml",
            summary=f"Evaluated {s.settlement_id}: {outcome.classification} (conf={outcome.match_confidence:.2f}, ml={outcome.ml_anomaly_score:.2f}).",
            payload={
                "settlement_id": s.settlement_id,
                "variance_idr": outcome.variance_idr,
                "ml_anomaly_score": outcome.ml_anomaly_score,
                "match_confidence": outcome.match_confidence,
                "classification": outcome.classification,
            },
        )
        results.append(
            {
                "settlement_id": s.settlement_id,
                "batch_id": s.batch_id,
                "variance_idr": outcome.variance_idr,
                "ml_anomaly_score": outcome.ml_anomaly_score,
                "match_confidence": outcome.match_confidence,
                "classification": outcome.classification,
                "explanation": outcome.explanation,
            }
        )
    return results
