from __future__ import annotations

from dataclasses import dataclass
from functools import lru_cache
from typing import Dict

import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler


@dataclass(frozen=True)
class DelayRiskPrediction:
    delay_probability: float
    risk_band: str  # LOW | MEDIUM | HIGH
    feature_contributions: Dict[str, float]


@dataclass(frozen=True)
class SettlementAnomalyPrediction:
    anomaly_score: float  # normalized 0.0 (normal) -> 1.0 (highly anomalous)
    is_anomaly: bool
    reason: str


@lru_cache(maxsize=1)
def _train_delay_risk_model():
    """
    Train deterministic LogisticRegression on synthetic CPO port/tank congestion telemetry.
    Features: [wait_days, order_count, vessel_congestion_idx, total_qty_kt]
    """
    rng = np.random.default_rng(20261224)
    n = 400
    wait_days = rng.uniform(0, 12, size=n)
    order_count = rng.integers(1, 12, size=n)
    congestion = rng.uniform(0.05, 0.95, size=n)
    qty_kt = rng.uniform(0.05, 2.5, size=n)

    X = np.column_stack([wait_days, order_count, congestion, qty_kt])
    logits = -3.2 + 0.38 * wait_days + 0.10 * order_count + 3.4 * congestion + 0.35 * qty_kt
    probs = 1.0 / (1.0 + np.exp(-logits))
    # Genuine Bernoulli logistic data-generating process (deterministic via fixed seed)
    y = rng.binomial(1, probs).astype(int)

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)
    model = LogisticRegression(random_state=42, max_iter=500)
    model.fit(X_scaled, y)
    return scaler, model


@lru_cache(maxsize=1)
def _train_settlement_anomaly_model():
    """
    Train deterministic IsolationForest on normal CPO export settlement distributions:
    Features: [abs_unexplained_pct, abs_fx_var_pct, bank_fee_pct, abs_cow_adj_pct]
    """
    rng = np.random.default_rng(20261225)
    n_normal = 450
    unexplained_pct = rng.uniform(0.0, 0.0012, size=n_normal)  # <= 0.12% normal rounding
    fx_var_pct = rng.uniform(0.0, 0.0085, size=n_normal)       # <= 0.85% normal FX drift
    bank_fee_pct = rng.uniform(0.0005, 0.0030, size=n_normal)  # 0.05% - 0.30% normal swift/bank fee
    cow_adj_pct = rng.uniform(0.0, 0.0055, size=n_normal)      # <= 0.55% normal CoW weight tolerance

    X_normal = np.column_stack([unexplained_pct, fx_var_pct, bank_fee_pct, cow_adj_pct])
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X_normal)

    iso = IsolationForest(
        n_estimators=120,
        contamination=0.03,
        random_state=42,
    )
    iso.fit(X_scaled)
    return scaler, iso


def predict_delay_risk(
    *,
    wait_days: int,
    order_count: int,
    avg_vessel_congestion: float,
    total_qty_mt: float,
) -> DelayRiskPrediction:
    """Predict shipping/tank delay probability with transparent feature attributions."""
    scaler, model = _train_delay_risk_model()
    raw = np.array([[float(wait_days), float(order_count), float(avg_vessel_congestion), total_qty_mt / 1000.0]])
    scaled = scaler.transform(raw)
    prob = float(model.predict_proba(scaled)[0][1])

    coefs = model.coef_[0]
    contribs = {
        "wait_days": round(float(scaled[0][0] * coefs[0]), 3),
        "order_count": round(float(scaled[0][1] * coefs[1]), 3),
        "vessel_congestion": round(float(scaled[0][2] * coefs[2]), 3),
        "volume_kt": round(float(scaled[0][3] * coefs[3]), 3),
    }
    if prob >= 0.65:
        band = "HIGH"
    elif prob >= 0.35:
        band = "MEDIUM"
    else:
        band = "LOW"
    return DelayRiskPrediction(
        delay_probability=round(prob, 4),
        risk_band=band,
        feature_contributions=contribs,
    )


def score_settlement_anomaly(
    *,
    peb_fob_idr: int,
    unexplained_variance_idr: int,
    fx_variance_idr: int,
    bank_fee_idr: int,
    cow_weight_adj_idr: int,
) -> SettlementAnomalyPrediction:
    """Detect abnormal settlement leakage / short-payments via local IsolationForest."""
    denom = max(float(peb_fob_idr), 1.0)
    unexplained_pct = abs(unexplained_variance_idr) / denom
    fx_var_pct = abs(fx_variance_idr) / denom
    bank_fee_pct = abs(bank_fee_idr) / denom
    cow_adj_pct = abs(cow_weight_adj_idr) / denom

    scaler, iso = _train_settlement_anomaly_model()
    vec = scaler.transform(np.array([[unexplained_pct, fx_var_pct, bank_fee_pct, cow_adj_pct]]))
    # decision_function > 0 means inlier, < 0 means outlier
    raw_df = float(iso.decision_function(vec)[0])
    # Map decision function smoothly to [0.0, 1.0] where higher = more anomalous
    norm_score = float(1.0 / (1.0 + np.exp(6.5 * raw_df)))
    is_anom = bool(iso.predict(vec)[0] == -1 or unexplained_pct >= 0.005)

    reasons = []
    if unexplained_pct >= 0.005:
        reasons.append(f"unexplained_variance={unexplained_pct * 100:.2f}% (>0.50%)")
    if cow_adj_pct >= 0.01:
        reasons.append(f"cow_weight_adj={cow_adj_pct * 100:.2f}% (>1.00%)")
    if bank_fee_pct >= 0.006:
        reasons.append(f"bank_fee={bank_fee_pct * 100:.2f}% (>0.60%)")
    if not reasons:
        reasons.append("within_historical_cpo_tolerance" if not is_anom else "multivariate_isolation_outlier")

    return SettlementAnomalyPrediction(
        anomaly_score=round(norm_score, 4),
        is_anomaly=is_anom,
        reason="; ".join(reasons),
    )
