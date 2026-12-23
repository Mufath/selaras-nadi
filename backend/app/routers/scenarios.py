from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ExportOrder
from app.schemas import LoadScenarioRequest
from app.services.seed_scenarios import ensure_default_policy, seed_scenarios

router = APIRouter(prefix="/api/v1", tags=["Scenarios & Policy"])


@router.get("/policy")
def get_active_policy(db: Session = Depends(get_db)):
    rule = ensure_default_policy(db)
    return {
        "rule_id": rule.rule_id,
        "commodity_code": rule.commodity_code,
        "regulation_ref": rule.regulation_ref,
        "fixed_fee_idr": rule.fixed_fee_idr,
        "var_fee_pct": rule.var_fee_pct,
        "min_var_fee_idr": rule.min_var_fee_idr,
        "dhe_threshold_usd": rule.dhe_threshold_usd,
        "dhe_retention_pct": rule.dhe_retention_pct,
        "dhe_retention_months": rule.dhe_retention_months,
        "fx_rate_idr": rule.fx_rate_idr,
        "dhe_opp_cost_rate": rule.dhe_opp_cost_rate,
        "confidence_threshold": rule.confidence_threshold,
        "effective_date": str(rule.effective_date),
    }


@router.post("/scenarios/load")
def load_sample_scenario(req: LoadScenarioRequest, db: Session = Depends(get_db)):
    stats = seed_scenarios(db, scenario_id=req.scenario_id, reset=req.reset)
    return {
        "status": "loaded",
        "scenario_id": req.scenario_id,
        **stats,
    }


@router.get("/orders")
def list_orders(
    scenario_id: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    q = db.query(ExportOrder)
    if scenario_id and scenario_id != "ALL":
        q = q.filter(ExportOrder.scenario_id == scenario_id)
    rows = q.order_by(ExportOrder.order_id.asc()).all()
    return [
        {
            "order_id": o.order_id,
            "scenario_id": o.scenario_id,
            "batch_id": o.batch_id,
            "buyer_code": o.buyer_code,
            "buyer_name": o.buyer_name,
            "hs_code": o.hs_code,
            "commodity_grade": o.commodity_grade,
            "port_dest": o.port_dest,
            "qty_mt": o.qty_mt,
            "unit_price_idr": o.unit_price_idr,
            "fob_value_idr": o.fob_value_idr,
            "ship_window_start": str(o.ship_window_start),
            "ship_window_end": str(o.ship_window_end),
            "vessel_congestion_idx": o.vessel_congestion_idx,
            "status": o.status,
            # Notice: encrypted_contract_ref & buyer_tax_id_masked intentionally NOT exposed raw here
            "classified_ref_encrypted": bool(o.encrypted_contract_ref),
        }
        for o in rows
    ]
