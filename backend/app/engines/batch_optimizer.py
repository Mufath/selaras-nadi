from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Dict, List, Sequence, Tuple

import pulp

from app.engines.compliance_guard import check_batch_compliance
from app.engines.ml_risk import predict_delay_risk
from app.models import ExportOrder, PolicyRule


@dataclass(frozen=True)
class BatchEvaluation:
    scenario_id: str
    buyer_code: str
    buyer_name: str
    hs_code: str
    port_dest: str
    order_ids: List[str]
    order_count: int
    total_qty_mt: float
    total_fob_idr: int
    separate_dsi_fee_idr: int
    batched_dsi_fee_idr: int
    gross_saving_idr: int
    wait_days: int
    delay_penalty_idr: int
    storage_cost_idr: int
    dhe_lock_flag: bool
    dhe_liquidity_cost_idr: int
    net_saving_idr: int
    ml_delay_risk_score: float
    recommendation: str
    initial_status: str
    compliance_flags: List[str]
    rationale: str


def compute_dsi_fee_single(fob_idr: int, rule: PolicyRule) -> int:
    """Exact deterministic DSI tariff for one contract + PEB (integer Rupiah)."""
    var_fee = max(int(rule.min_var_fee_idr), int(round(fob_idr * rule.var_fee_pct)))
    return int(rule.fixed_fee_idr) + var_fee


def evaluate_order_group(orders: Sequence[ExportOrder], rule: PolicyRule) -> BatchEvaluation:
    """
    Deterministic evaluation of a candidate consolidated export batch:
    Net Saving = DSI Fixed Fee Saved - (Delay Penalty + Storage Cost + DHE Liquidity Cost)
    """
    ordered = sorted(orders, key=lambda o: (o.ship_window_start, o.order_id))
    first = ordered[0]
    total_fob = sum(int(o.fob_value_idr) for o in ordered)
    total_qty = round(sum(float(o.qty_mt) for o in ordered), 2)

    separate_fee = sum(compute_dsi_fee_single(int(o.fob_value_idr), rule) for o in ordered)
    batched_fee = compute_dsi_fee_single(total_fob, rule)
    gross_saving = separate_fee - batched_fee

    # Waiting time needed to align earliest order with the latest window start in group
    earliest_start = min(o.ship_window_start for o in ordered)
    latest_start = max(o.ship_window_start for o in ordered)
    earliest_end = min(o.ship_window_end for o in ordered)
    wait_days = max(0, (latest_start - earliest_start).days)
    overdue_days = max(0, (latest_start - earliest_end).days)

    avg_congestion = sum(float(o.vessel_congestion_idx) for o in ordered) / len(ordered)
    ml_pred = predict_delay_risk(
        wait_days=wait_days + overdue_days,
        order_count=len(ordered),
        avg_vessel_congestion=avg_congestion,
        total_qty_mt=total_qty,
    )

    # Storage cost accrues for orders held in shore tank during wait_days
    storage_cost = 0
    for o in ordered:
        hold_days = max(0, (latest_start - o.ship_window_start).days)
        storage_cost += hold_days * int(o.daily_storage_cost_idr)

    # Delay/demurrage penalty applies when schedule overruns earliest_end OR high ML congestion risk
    base_penalty = sum(
        max(0, (latest_start - o.ship_window_end).days) * int(o.daily_delay_penalty_idr)
        for o in ordered
    )
    risk_weighted_demurrage = (
        int(round(ml_pred.delay_probability * wait_days * sum(int(o.daily_delay_penalty_idr) for o in ordered) * 0.35))
        if wait_days > 0
        else 0
    )
    delay_penalty = base_penalty + risk_weighted_demurrage

    # DHE SDA Compliance & Treasury Cliff (PP 36/2023 jo. PP 8/2025–PP 44/2026):
    # >= USD 250,000 triggers 12-month Himbara Reksus governance, FX/treasury friction & Customs suspension risk
    fob_usd = total_fob / float(rule.fx_rate_idr)
    dhe_lock_flag = fob_usd >= float(rule.dhe_threshold_usd)
    # Only count incremental DHE cost if individual orders were BELOW threshold before consolidation
    any_single_above = any((int(o.fob_value_idr) / float(rule.fx_rate_idr)) >= float(rule.dhe_threshold_usd) for o in ordered)
    if dhe_lock_flag and not any_single_above:
        dhe_liquidity_cost = int(round(total_fob * float(rule.dhe_opp_cost_rate)))
    else:
        dhe_liquidity_cost = 0

    net_saving = gross_saving - delay_penalty - storage_cost - dhe_liquidity_cost
    compliance = check_batch_compliance(ordered, rule)

    flags = list(compliance.flags)
    if dhe_lock_flag and not any_single_above:
        flags.append(
            f"DHE_CLIFF_TRIGGERED: Total FOB USD {fob_usd:,.0f} >= USD {rule.dhe_threshold_usd:,} "
            f"(rezim Reksus Himbara 12 bln PP 36/2023 jo. PP 44/2026; estimasi beban treasury/FX Rp{dhe_liquidity_cost:,})."
        )
    if overdue_days > 0:
        flags.append(
            f"WINDOW_OVERRUN: Menunggu konsolidasi melewati tenggat kirim terawal sebesar {overdue_days} hari."
        )

    if len(ordered) == 1:
        recommendation = "SINGLE_ORDER_AS_IS"
        initial_status = "PENDING_GATE1"
        rationale = "Pesanan tunggal tidak memiliki pasangan konsolidasi yang memenuhi syarat keras."
    elif not compliance.passed:
        recommendation = "BLOCKED_COMPLIANCE"
        initial_status = "SPLIT_RECOMMENDED"
        rationale = "Konsolidasi ditolak oleh Compliance Guardrail karena pelanggaran syarat keras."
    elif dhe_lock_flag and not any_single_above and net_saving <= 0:
        recommendation = "SPLIT_DHE_CLIFF"
        initial_status = "SPLIT_RECOMMENDED"
        rationale = (
            f"Ditolak untuk digabung penuh: hemat biaya tetap DSI Rp{gross_saving:,} "
            f"tergerus beban likuiditas DHE SDA Rp{dhe_liquidity_cost:,} karena nilai gabungan "
            f"melewati ambang USD {rule.dhe_threshold_usd:,}. Disarankan pecah sub-batch aman."
        )
    elif net_saving <= 0:
        recommendation = "KEEP_SEPARATE_PENALTY"
        initial_status = "SPLIT_RECOMMENDED"
        rationale = (
            f"Ditolak untuk digabung: hemat biaya tetap DSI Rp{gross_saving:,} lebih kecil "
            f"dari total risiko penalti keterlambatan (Rp{delay_penalty:,}) + biaya simpan (Rp{storage_cost:,}) "
            f"dengan skor risiko telat ML {ml_pred.delay_probability:.2f} ({ml_pred.risk_band})."
        )
    else:
        recommendation = "CONSOLIDATE_APPROVED_DRAFT"
        initial_status = "PENDING_GATE1"
        rationale = (
            f"Layak dikonsolidasikan ({len(ordered)} PO -> 1 Batch): hemat kotor Rp{gross_saving:,}, "
            f"setelah biaya simpan Rp{storage_cost:,} & estimasi penalti Rp{delay_penalty:,}, "
            f"menghasilkan penghematan bersih Rp{net_saving:,} (risiko ML {ml_pred.delay_probability:.2f}, aman DHE)."
        )

    return BatchEvaluation(
        scenario_id=first.scenario_id,
        buyer_code=first.buyer_code,
        buyer_name=first.buyer_name,
        hs_code=first.hs_code,
        port_dest=first.port_dest,
        order_ids=[o.order_id for o in ordered],
        order_count=len(ordered),
        total_qty_mt=total_qty,
        total_fob_idr=total_fob,
        separate_dsi_fee_idr=separate_fee,
        batched_dsi_fee_idr=batched_fee,
        gross_saving_idr=gross_saving,
        wait_days=wait_days,
        delay_penalty_idr=delay_penalty,
        storage_cost_idr=storage_cost,
        dhe_lock_flag=dhe_lock_flag,
        dhe_liquidity_cost_idr=dhe_liquidity_cost,
        net_saving_idr=net_saving,
        ml_delay_risk_score=ml_pred.delay_probability,
        recommendation=recommendation,
        initial_status=initial_status,
        compliance_flags=flags,
        rationale=rationale,
    )


def solve_dhe_safe_subset_milp(orders: Sequence[ExportOrder], rule: PolicyRule) -> List[str]:
    """
    Use PuLP MILP solver to find maximum-count subset of orders that stays strictly
    below the DHE USD 250,000 threshold (helper recommendation when a full group triggers DHE cliff).
    """
    cap_idr = int(rule.dhe_threshold_usd * rule.fx_rate_idr) - 1
    prob = pulp.LpProblem("SelarasNADI_SafeBatchCap", pulp.LpMaximize)
    x = {o.order_id: pulp.LpVariable(f"x_{o.order_id}", cat="Binary") for o in orders}

    # Maximize number of consolidated orders (saving fixed DSI fee per extra order)
    prob += pulp.lpSum(x[o.order_id] for o in orders)
    prob += pulp.lpSum(int(o.fob_value_idr) * x[o.order_id] for o in orders) <= cap_idr
    prob.solve(pulp.PULP_CBC_CMD(msg=False))

    return [o.order_id for o in orders if pulp.value(x[o.order_id]) == 1]


def optimize_open_orders(orders: Sequence[ExportOrder], rule: PolicyRule) -> List[BatchEvaluation]:
    """Group homogeneous orders by hard constraints and evaluate every candidate batch."""
    buckets: Dict[Tuple[str, str, str, str], List[ExportOrder]] = defaultdict(list)
    for o in orders:
        key = (o.scenario_id, o.buyer_code, o.hs_code, o.port_dest)
        buckets[key].append(o)

    evaluations: List[BatchEvaluation] = []
    for key in sorted(buckets.keys()):
        group = buckets[key]
        ev = evaluate_order_group(group, rule)
        if ev.recommendation == "SPLIT_DHE_CLIFF":
            safe_ids = solve_dhe_safe_subset_milp(group, rule)
            extra = (
                f" Rekomendasi solver PuLP MILP: gabungkan {len(safe_ids)} PO ({', '.join(safe_ids)}) "
                f"di bawah ambang DHE dan kirim sisa PO pada periode berikutnya."
            )
            ev = BatchEvaluation(
                **{**ev.__dict__, "rationale": ev.rationale + extra}
            )
        evaluations.append(ev)
    return evaluations
