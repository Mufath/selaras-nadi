from __future__ import annotations

from datetime import date

from app.engines.batch_optimizer import (
    compute_dsi_fee_single,
    evaluate_order_group,
    optimize_open_orders,
    solve_dhe_safe_subset_milp,
)
from app.engines.compliance_guard import check_batch_compliance
from app.models import ExportOrder
from app.services.seed_scenarios import ensure_default_policy, seed_scenarios


def _make_order(idx: int, fob: int, unit_price: int = 14_000_000, start_day: int = 5, end_day: int = 15):
    return ExportOrder(
        order_id=f"PO-UNIT-{idx:02d}",
        scenario_id="UNIT",
        buyer_code="BYR-TEST",
        buyer_name="Test Buyer Synthetic",
        buyer_tax_id_masked="01.111.222.3-444.000",
        encrypted_contract_ref="enc",
        hs_code="1511.10.00",
        port_dest="Port Klang",
        qty_mt=round(fob / unit_price, 2),
        unit_price_idr=unit_price,
        fob_value_idr=fob,
        ship_window_start=date(2027, 1, start_day),
        ship_window_end=date(2027, 1, end_day),
        daily_delay_penalty_idr=0,
        daily_storage_cost_idr=0,
        vessel_congestion_idx=0.10,
        status="OPEN",
    )


def test_dsi_exact_fee_example_ten_orders_saves_22_5m(db_session):
    """Exact verification of the proposal math: 10 x Rp100M separate = Rp30M vs 1 x Rp1B = Rp7.5M."""
    rule = ensure_default_policy(db_session)
    orders = [_make_order(i, fob=100_000_000) for i in range(1, 11)]
    ev = evaluate_order_group(orders, rule)

    assert ev.total_fob_idr == 1_000_000_000
    assert ev.separate_dsi_fee_idr == 30_000_000
    assert ev.batched_dsi_fee_idr == 7_500_000
    assert ev.gross_saving_idr == 22_500_000
    assert ev.dhe_lock_flag is False
    assert ev.net_saving_idr == 22_500_000
    assert ev.recommendation == "CONSOLIDATE_APPROVED_DRAFT"


def test_dsi_minimum_variable_fee_floor(db_session):
    rule = ensure_default_policy(db_session)
    # 0.5% of Rp1,000,000 = Rp5,000 -> must clamp up to min_var_fee_idr Rp10,000
    fee = compute_dsi_fee_single(1_000_000, rule)
    assert fee == 2_510_000


def test_dhe_usd_250k_cliff_triggers_split_and_pulp_safe_subset(db_session):
    """SCN-02A: 4 x Rp1.15B = Rp4.6B (~USD 287.5k >= USD 250k) must trigger SPLIT_DHE_CLIFF."""
    seed_scenarios(db_session, scenario_id="SCN-02", reset=True)
    rule = ensure_default_policy(db_session)
    orders = db_session.query(ExportOrder).filter(ExportOrder.scenario_id == "SCN-02").all()

    results = optimize_open_orders(orders, rule)
    by_buyer = {r.buyer_code: r for r in results}

    # Rotterdam group triggers DHE cliff
    rtm = by_buyer["BYR-RTM-02"]
    assert rtm.dhe_lock_flag is True
    assert rtm.dhe_liquidity_cost_idr > rtm.gross_saving_idr
    assert rtm.net_saving_idr < 0
    assert rtm.recommendation == "SPLIT_DHE_CLIFF"
    assert rtm.initial_status == "SPLIT_RECOMMENDED"

    # PuLP MILP finds safe 3-order subset strictly below USD 250k (Rp4.0B)
    rtm_orders = [o for o in orders if o.buyer_code == "BYR-RTM-02"]
    safe_ids = solve_dhe_safe_subset_milp(rtm_orders, rule)
    assert len(safe_ids) == 3
    safe_fob = sum(o.fob_value_idr for o in rtm_orders if o.order_id in safe_ids)
    assert safe_fob < rule.dhe_threshold_usd * rule.fx_rate_idr

    # Chennai group rejected due to high demurrage/penalty + congestion
    maa = by_buyer["BYR-MAA-03"]
    assert maa.recommendation == "KEEP_SEPARATE_PENALTY"
    assert maa.net_saving_idr < 0
    assert maa.ml_delay_risk_score > 0.50


def test_compliance_guard_flags_under_invoicing_and_artificial_splitting(db_session):
    rule = ensure_default_policy(db_session)
    # Two orders each Rp3.9B (~USD 243.75k, right below USD 250k) and low unit price
    o1 = _make_order(1, fob=3_900_000_000, unit_price=9_500_000)
    o2 = _make_order(2, fob=3_900_000_000, unit_price=14_000_000)
    report = check_batch_compliance([o1, o2], rule)

    assert any("UNDER_INVOICING_FLAG" in f for f in report.flags)
    assert any("ANTI_ARTIFICIAL_SPLITTING_ALERT" in f for f in report.flags)
