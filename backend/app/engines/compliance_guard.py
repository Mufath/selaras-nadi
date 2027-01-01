from __future__ import annotations

from dataclasses import dataclass
from typing import List, Sequence

from app.models import ExportOrder, PolicyRule


@dataclass(frozen=True)
class ComplianceReport:
    passed: bool
    flags: List[str]


def check_batch_compliance(orders: Sequence[ExportOrder], rule: PolicyRule) -> ComplianceReport:
    """
    Compliance-by-Design Guardrail (PP 45/2026, Permendag 37/2026, PP 36/2023 jo. PP 44/2026):
    1. Enforces hard commercial homogeneity (same buyer, HS Code, port).
    2. Flags potential under-invoicing if unit FOB price falls below reference floor.
    3. Flags suspicious artificial splitting right below the USD 250,000 DHE threshold.
    """
    flags: List[str] = []
    if not orders:
        return ComplianceReport(passed=False, flags=["EMPTY_ORDER_GROUP"])

    buyers = {o.buyer_code for o in orders}
    hs_codes = {o.hs_code for o in orders}
    ports = {o.port_dest for o in orders}
    if len(buyers) > 1 or len(hs_codes) > 1 or len(ports) > 1:
        flags.append("HARD_CONSTRAINT_VIOLATION:NON_HOMOGENEOUS_BUYER_HS_PORT")

    for o in orders:
        if o.unit_price_idr < rule.min_unit_price_idr:
            flags.append(
                f"UNDER_INVOICING_FLAG:{o.order_id} (unit_price Rp{o.unit_price_idr:,} < floor Rp{rule.min_unit_price_idr:,})"
            )
        elif o.unit_price_idr > rule.max_unit_price_idr:
            flags.append(
                f"OVER_INVOICING_FLAG:{o.order_id} (unit_price Rp{o.unit_price_idr:,} > cap Rp{rule.max_unit_price_idr:,})"
            )

    # Anti-artificial-splitting check: multiple same-day orders each at 90%-99.9% of DHE threshold
    dhe_idr = rule.dhe_threshold_usd * rule.fx_rate_idr
    near_cliff = [o for o in orders if 0.90 * dhe_idr <= o.fob_value_idr < dhe_idr]
    if len(near_cliff) >= 2:
        flags.append(
            "ANTI_ARTIFICIAL_SPLITTING_ALERT: Multiple orders sit 90%-99.9% below DHE USD 250k threshold; review required."
        )

    hard_fail = any(f.startswith("HARD_CONSTRAINT_VIOLATION") for f in flags)
    return ComplianceReport(passed=not hard_fail, flags=flags)
