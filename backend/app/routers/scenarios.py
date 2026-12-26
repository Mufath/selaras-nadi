from __future__ import annotations

import json
import re
import uuid
from datetime import date
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import ExportBatch, ExportOrder, SettlementRecord
from app.schemas import BulkCustomOrdersRequest, CreateCustomOrderRequest, LoadScenarioRequest
from app.security.crypto import encrypt_secret
from app.services.audit_service import append_audit_event
from app.services.seed_scenarios import ensure_default_policy, seed_scenarios

router = APIRouter(prefix="/api/v1", tags=["Scenarios & Policy"])


def _serialize_order(o: ExportOrder) -> Dict[str, object]:
    return {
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


def _derive_buyer_code(buyer_name: str, port_dest: str) -> str:
    clean_name = re.sub(r"[^A-Za-z0-9]+", "", buyer_name.upper())[:4] or "CUST"
    clean_port = re.sub(r"[^A-Za-z0-9]+", "", port_dest.upper())[:3] or "PRT"
    return f"BYR-{clean_name}-{clean_port}"


def _build_custom_order(req: CreateCustomOrderRequest) -> ExportOrder:
    start_dt = date.fromisoformat(req.ship_window_start)
    end_dt = date.fromisoformat(req.ship_window_end)
    if end_dt < start_dt:
        raise HTTPException(
            status_code=422,
            detail="Tanggal akhir jadwal kapal harus sama atau setelah tanggal mulai.",
        )

    fob_value = int(round(req.qty_mt * req.unit_price_idr))
    buyer_code = (
        req.buyer_code.strip().upper()
        if req.buyer_code and req.buyer_code.strip()
        else _derive_buyer_code(req.buyer_name, req.port_dest)
    )
    order_id = f"PO-CUST-{uuid.uuid4().hex[:6].upper()}"

    return ExportOrder(
        order_id=order_id,
        scenario_id=req.scenario_id,
        buyer_code=buyer_code,
        buyer_name=req.buyer_name.strip(),
        buyer_tax_id_masked=req.buyer_tax_id_masked.strip(),
        encrypted_contract_ref=encrypt_secret(req.contract_ref.strip()),
        hs_code=req.hs_code.strip(),
        commodity_grade=req.commodity_grade.strip(),
        port_dest=req.port_dest.strip(),
        qty_mt=round(req.qty_mt, 2),
        unit_price_idr=req.unit_price_idr,
        fob_value_idr=fob_value,
        ship_window_start=start_dt,
        ship_window_end=end_dt,
        daily_delay_penalty_idr=req.daily_delay_penalty_idr,
        daily_storage_cost_idr=req.daily_storage_cost_idr,
        vessel_congestion_idx=req.vessel_congestion_idx,
        notes_untrusted=req.notes_untrusted.strip(),
        status="OPEN",
    )


def _seed_extended_corridors(db: Session) -> Dict[str, int]:
    """
    Append 15 additional realistic synthetic CPO export orders, 2 locked historical batches,
    and 2 post-shipment settlements (including a clean auto-matched settlement) on top of
    the 21-PO competition benchmark (total: 36 POs, 4 locked batches, 4 settlements).
    """
    rule = ensure_default_policy(db)
    orders_added = 0
    batches_added = 0
    settlements_added = 0

    # SCN-04: 5 compatible CPO orders to Nhava Sheva / Mumbai -> Safe consolidation saving Rp10M gross
    for idx in range(1, 6):
        fob = 240_000_000  # Rp240M x 5 = Rp1.2B (~USD 75k < USD 250k)
        qty = round(fob / 14_200_000, 2)
        db.add(
            ExportOrder(
                order_id=f"PO-SCN04-00{idx}",
                scenario_id="SCN-04",
                buyer_code="BYR-NSA-06",
                buyer_name="Deccan Palm Logistics Ltd (Sintetis)",
                buyer_tax_id_masked="06.441.229.5-811.000",
                encrypted_contract_ref=encrypt_secret(f"CTR-NSA-2027-00{idx}|ACCT-SBI-77001{idx}"),
                hs_code="1511.10.00",
                commodity_grade="CPO FFA<=4.5%",
                port_dest="Nhava Sheva Port (INNSA)",
                qty_mt=qty,
                unit_price_idr=14_200_000,
                fob_value_idr=fob,
                ship_window_start=date(2027, 1, 7 + (idx % 2)),
                ship_window_end=date(2027, 1, 17),
                daily_delay_penalty_idr=650_000,
                daily_storage_cost_idr=130_000,
                vessel_congestion_idx=0.22,
                notes_untrusted="Bulk CPO shipment via Belawan to Nhava Sheva, surveyor Intertek (dummy).",
                status="OPEN",
            )
        )
        orders_added += 1

    # SCN-05: 4 large RSPO parcels to Busan -> Rp4.32B (~USD 270k >= USD 250k) triggers DHE cliff + MILP Split
    for idx in range(1, 5):
        fob = 1_080_000_000
        qty = round(fob / 14_400_000, 2)
        db.add(
            ExportOrder(
                order_id=f"PO-SCN05-00{idx}",
                scenario_id="SCN-05",
                buyer_code="BYR-PUS-07",
                buyer_name="Hanbit Oleo Industries Co (Sintetis)",
                buyer_tax_id_masked="07.902.318.4-512.000",
                encrypted_contract_ref=encrypt_secret(f"CTR-PUS-2027-00{idx}|SWIFT-KR88DUMMY0{idx}"),
                hs_code="1511.10.00",
                commodity_grade="CPO RSPO SG",
                port_dest="Busan New Port (KRPUS)",
                qty_mt=qty,
                unit_price_idr=14_400_000,
                fob_value_idr=fob,
                ship_window_start=date(2027, 1, 8),
                ship_window_end=date(2027, 1, 19),
                daily_delay_penalty_idr=1_100_000,
                daily_storage_cost_idr=190_000,
                vessel_congestion_idx=0.21,
                notes_untrusted="RSPO segregated CPO parcel; review DHE USD 250k retention threshold.",
                status="OPEN",
            )
        )
        orders_added += 1

    # SCN-06: 3 urgent Karachi parcels with conflicting laycan & high congestion -> KEEP_SEPARATE_PENALTY
    k_starts = [date(2027, 1, 5), date(2027, 1, 8), date(2027, 1, 14)]
    k_ends = [date(2027, 1, 7), date(2027, 1, 10), date(2027, 1, 17)]
    for idx in range(3):
        fob = 210_000_000
        qty = round(fob / 13_900_000, 2)
        db.add(
            ExportOrder(
                order_id=f"PO-SCN06-00{idx + 1}",
                scenario_id="SCN-06",
                buyer_code="BYR-KHI-08",
                buyer_name="Indus Edible Fats Corp (Sintetis)",
                buyer_tax_id_masked="08.332.771.9-609.000",
                encrypted_contract_ref=encrypt_secret(f"CTR-KHI-2027-00{idx + 1}|ACCT-PK9910{idx}"),
                hs_code="1511.10.00",
                commodity_grade="CPO Standard",
                port_dest="Port Qasim Karachi (PKKHI)",
                qty_mt=qty,
                unit_price_idr=13_900_000,
                fob_value_idr=fob,
                ship_window_start=k_starts[idx],
                ship_window_end=k_ends[idx],
                daily_delay_penalty_idr=2_900_000,
                daily_storage_cost_idr=320_000,
                vessel_congestion_idx=0.81,
                notes_untrusted="Strict vessel berth window; high demurrage risk if held for consolidation.",
                status="OPEN",
            )
        )
        orders_added += 1

    # SCN-07: 2 locked historical batches + 3 historical POs + 2 settlements (1 CLEAN match + 1 short-pay anomaly)
    b_clean = ExportBatch(
        batch_id="BATCH-SCN07-CLEAN",
        scenario_id="SCN-07",
        rule_id=rule.rule_id,
        status="LOCKED_GATE1",
        commodity_group="CPO",
        buyer_code="BYR-OSA-09",
        buyer_name="Osaka Bio-Lipids KK (Sintetis)",
        hs_code="1511.10.00",
        port_dest="Port of Osaka (JPOSA)",
        order_count=2,
        total_qty_mt=34.28,
        total_fob_idr=480_000_000,
        separate_dsi_fee_idr=7_400_000,
        batched_dsi_fee_idr=4_900_000,
        gross_saving_idr=2_500_000,
        delay_penalty_idr=0,
        storage_cost_idr=180_000,
        dhe_lock_flag=False,
        dhe_liquidity_cost_idr=0,
        net_saving_idr=2_320_000,
        ml_delay_risk_score=0.11,
        recommendation="CONSOLIDATE_APPROVED_DRAFT",
        compliance_flags_json=json.dumps([]),
        rationale="Batch pasca-pengapalan terkunci di Gate 1; seluruh dokumen CoA, CoW, dan Invoice Final lengkap.",
        gate1_idempotency_key="seed-gate1-scn07-clean",
    )
    b_jea = ExportBatch(
        batch_id="BATCH-SCN07-SHORT",
        scenario_id="SCN-07",
        rule_id=rule.rule_id,
        status="LOCKED_GATE1",
        commodity_group="CPO",
        buyer_code="BYR-JEA-10",
        buyer_name="Jebel Ali Oils DMCC (Sintetis)",
        hs_code="1511.10.00",
        port_dest="Jebel Ali Port (AEJEA)",
        order_count=1,
        total_qty_mt=52.0,
        total_fob_idr=750_000_000,
        separate_dsi_fee_idr=6_250_000,
        batched_dsi_fee_idr=6_250_000,
        gross_saving_idr=0,
        delay_penalty_idr=0,
        storage_cost_idr=120_000,
        dhe_lock_flag=False,
        dhe_liquidity_cost_idr=0,
        net_saving_idr=-120_000,
        ml_delay_risk_score=0.17,
        recommendation="SINGLE_ORDER_AS_IS",
        compliance_flags_json=json.dumps([]),
        rationale="Batch pasca-pengapalan terkunci di Gate 1; menunggu verifikasi selisih pencairan bank.",
        gate1_idempotency_key="seed-gate1-scn07-short",
    )
    db.add_all([b_clean, b_jea])
    db.flush()
    batches_added += 2

    for idx in range(1, 3):
        db.add(
            ExportOrder(
                order_id=f"PO-SCN07A-0{idx}",
                scenario_id="SCN-07",
                batch_id=b_clean.batch_id,
                buyer_code=b_clean.buyer_code,
                buyer_name=b_clean.buyer_name,
                buyer_tax_id_masked="09.120.884.1-203.000",
                encrypted_contract_ref=encrypt_secret(f"CTR-OSA-2027-0{idx}|ACCT-BCA-552100"),
                hs_code="1511.10.00",
                commodity_grade="CPO RSPO MB",
                port_dest=b_clean.port_dest,
                qty_mt=17.14,
                unit_price_idr=14_000_000,
                fob_value_idr=240_000_000,
                ship_window_start=date(2027, 1, 2),
                ship_window_end=date(2027, 1, 9),
                daily_delay_penalty_idr=450_000,
                daily_storage_cost_idr=90_000,
                vessel_congestion_idx=0.11,
                notes_untrusted="Historical locked PO shipped cleanly to Port of Osaka.",
                status="LOCKED_IN_BATCH",
            )
        )
        orders_added += 1

    db.add(
        ExportOrder(
            order_id="PO-SCN07B-01",
            scenario_id="SCN-07",
            batch_id=b_jea.batch_id,
            buyer_code=b_jea.buyer_code,
            buyer_name=b_jea.buyer_name,
            buyer_tax_id_masked="10.654.321.7-904.000",
            encrypted_contract_ref=encrypt_secret("CTR-JEA-2027-01|ACCT-BRI-334411"),
            hs_code="1511.10.00",
            commodity_grade="CPO FFA<=5%",
            port_dest=b_jea.port_dest,
            qty_mt=52.0,
            unit_price_idr=14_423_077,
            fob_value_idr=750_000_000,
            ship_window_start=date(2027, 1, 3),
            ship_window_end=date(2027, 1, 11),
            daily_delay_penalty_idr=600_000,
            daily_storage_cost_idr=120_000,
            vessel_congestion_idx=0.17,
            notes_untrusted="Historical locked PO shipped to Jebel Ali; awaiting wire variance audit.",
            status="LOCKED_IN_BATCH",
        )
    )
    orders_added += 1

    # Clean matched settlement (zero unexplained variance!)
    s_clean = SettlementRecord(
        settlement_id="SET-SCN07-CLEAN",
        batch_id=b_clean.batch_id,
        scenario_id="SCN-07",
        peb_fob_idr=480_000_000,
        final_invoice_idr=479_200_000,
        coa_present=True,
        cow_present=True,
        final_invoice_present=True,
        cow_weight_adj_idr=-800_000,
        dsi_total_fee_idr=4_900_000,
        bank_fee_idr=750_000,
        fx_variance_idr=-1_150_000,
        expected_net_idr=472_400_000,
        received_net_idr=472_400_000,
        fx_rate_used=15_962,
        status="PENDING_RECONCILE",
        bank_remittance_note_untrusted="MT103 Osaka Bio-Lipids full wire settlement matched to PEB.",
        encrypted_bank_acct_ref=encrypt_secret("REK-BCA-DHE-5521009988"),
    )
    # Second anomaly settlement (short by Rp9,600,000)
    s_short = SettlementRecord(
        settlement_id="SET-SCN07-SHORT",
        batch_id=b_jea.batch_id,
        scenario_id="SCN-07",
        peb_fob_idr=750_000_000,
        final_invoice_idr=748_500_000,
        coa_present=True,
        cow_present=True,
        final_invoice_present=True,
        cow_weight_adj_idr=-1_500_000,
        dsi_total_fee_idr=6_250_000,
        bank_fee_idr=1_250_000,
        fx_variance_idr=-2_400_000,
        expected_net_idr=738_600_000,
        received_net_idr=729_000_000,
        fx_rate_used=15_949,
        status="PENDING_RECONCILE",
        bank_remittance_note_untrusted="Remittance REF-DXB-4102 partial settlement deduction without CoW addendum.",
        encrypted_bank_acct_ref=encrypt_secret("REK-BRI-DHE-3344112200"),
    )
    db.add_all([s_clean, s_short])
    settlements_added += 2

    append_audit_event(
        db,
        event_type="EXTENDED_SCENARIO_SEEDED",
        actor_role="SYSTEM",
        summary=(
            f"Appended extended CPO dataset ({orders_added} PO, {batches_added} locked batches, "
            f"{settlements_added} settlements across 5 additional export corridors)."
        ),
        payload={
            "orders_added": orders_added,
            "batches_added": batches_added,
            "settlements_added": settlements_added,
        },
    )
    db.commit()
    return {
        "orders_added": orders_added,
        "batches_added": batches_added,
        "settlements_added": settlements_added,
    }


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
    if req.scenario_id == "EXTENDED":
        base = seed_scenarios(db, scenario_id="ALL", reset=req.reset)
        extra = _seed_extended_corridors(db)
        return {
            "status": "loaded",
            "scenario_id": "EXTENDED",
            "orders_loaded": base["orders_loaded"] + extra["orders_added"],
            "batches_seeded": base["batches_seeded"] + extra["batches_added"],
            "settlements_loaded": base["settlements_loaded"] + extra["settlements_added"],
        }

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
    if scenario_id and scenario_id not in ("ALL", "EXTENDED"):
        q = q.filter(ExportOrder.scenario_id == scenario_id)
    rows = q.order_by(ExportOrder.order_id.asc()).all()
    return [_serialize_order(o) for o in rows]


@router.post("/orders/custom")
def create_custom_order(req: CreateCustomOrderRequest, db: Session = Depends(get_db)):
    ensure_default_policy(db)
    order = _build_custom_order(req)
    db.add(order)
    append_audit_event(
        db,
        event_type="CUSTOM_ORDER_CREATED",
        actor_role="COMMERCIAL_MANAGER",
        summary=f"Created custom PO {order.order_id} ({order.port_dest}, FOB Rp{order.fob_value_idr:,}).",
        payload={
            "order_id": order.order_id,
            "scenario_id": order.scenario_id,
            "port_dest": order.port_dest,
            "fob_value_idr": order.fob_value_idr,
        },
    )
    db.commit()
    db.refresh(order)
    return _serialize_order(order)


@router.post("/orders/bulk")
def create_bulk_custom_orders(req: BulkCustomOrdersRequest, db: Session = Depends(get_db)):
    ensure_default_policy(db)
    if req.reset_custom:
        db.query(ExportOrder).filter(
            ExportOrder.scenario_id == "CUSTOM",
            ExportOrder.status == "OPEN",
        ).delete()
        db.flush()

    created: List[ExportOrder] = []
    for item in req.orders:
        order = _build_custom_order(item)
        db.add(order)
        created.append(order)

    append_audit_event(
        db,
        event_type="CUSTOM_ORDERS_BULK_IMPORTED",
        actor_role="COMMERCIAL_MANAGER",
        summary=f"Imported {len(created)} custom CPO export order(s) for AI batch evaluation.",
        payload={"order_ids": [o.order_id for o in created], "count": len(created)},
    )
    db.commit()
    return {
        "created_count": len(created),
        "orders": [_serialize_order(o) for o in created],
    }


@router.delete("/orders/{order_id}")
def delete_custom_order(order_id: str, db: Session = Depends(get_db)):
    order = db.query(ExportOrder).filter(ExportOrder.order_id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail=f"Pesanan {order_id} tidak ditemukan.")
    if order.status != "OPEN":
        raise HTTPException(
            status_code=409,
            detail=f"Pesanan {order_id} sudah terikat pada batch ({order.status}) dan tidak bisa dihapus.",
        )

    db.delete(order)
    append_audit_event(
        db,
        event_type="CUSTOM_ORDER_DELETED",
        actor_role="COMMERCIAL_MANAGER",
        summary=f"Deleted open order {order_id} before batch lock.",
        payload={"order_id": order_id},
    )
    db.commit()
    return {"deleted": True, "order_id": order_id}
