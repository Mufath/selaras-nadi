from __future__ import annotations

import copy
import re
from dataclasses import dataclass, field
from typing import Any, Dict, List, Tuple

# Regex detectors for Indonesian tax/financial PII & classified identifiers (MITRE ATLAS AML.T0057)
NPWP_RE = re.compile(r"\b\d{2}\.\d{3}\.\d{3}\.\d-\d{3}\.\d{3}\b|\b\d{15,16}\b")
BANK_ACCT_RE = re.compile(r"\b(?:REK|ACCT|ACC|IBAN|SWIFT)[-\s:#]*[A-Z0-9-]{6,22}\b", re.IGNORECASE)
CONTRACT_REF_RE = re.compile(r"\b(?:CTR|KONTRAK|SCON)[-/][A-Z0-9-/]{4,24}\b", re.IGNORECASE)
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"\b(?:\+62|62|08)\d{8,12}\b")

SENSITIVE_KEYS = {
    "buyer_name",
    "company_name",
    "buyer_tax_id",
    "buyer_tax_id_masked",
    "npwp",
    "nitku",
    "bank_account",
    "encrypted_contract_ref",
    "encrypted_bank_acct_ref",
    "contract_ref",
}


@dataclass
class PrivacyMasker:
    """
    Zero-Raw-Contract Entity Tokenization Vault.

    Replaces classified buyer names, NPWP/NITKU, contract references, and bank accounts
    with ephemeral pseudonym tokens ([BUYER_01], [TAX_01], [ACCT_01]) BEFORE any LLM call,
    and re-hydrates outputs strictly inside the local backend trust boundary.
    """

    _value_to_token: Dict[str, str] = field(default_factory=dict)
    _token_to_value: Dict[str, str] = field(default_factory=dict)
    _counters: Dict[str, int] = field(default_factory=lambda: {
        "BUYER": 0,
        "TAX": 0,
        "ACCT": 0,
        "CONTRACT": 0,
        "EMAIL": 0,
        "PHONE": 0,
    })
    redactions_count: int = 0

    def _get_or_create_token(self, category: str, raw_value: str) -> str:
        cleaned = raw_value.strip()
        if not cleaned:
            return cleaned
        if cleaned not in self._value_to_token:
            self._counters[category] = self._counters.get(category, 0) + 1
            token = f"[{category}_{self._counters[category]:02d}]"
            self._value_to_token[cleaned] = token
            self._token_to_value[token] = cleaned
        self.redactions_count += 1
        return self._value_to_token[cleaned]

    def register_entity(self, category: str, raw_value: str) -> str:
        """Explicitly register a known classified entity (e.g., buyer legal name)."""
        return self._get_or_create_token(category, raw_value)

    def mask_text(self, text: str) -> str:
        """Mask known entities plus regex-detected PII/financial secrets in free text."""
        if not text:
            return ""
        masked = text
        # Replace known registered values longest-first to avoid partial collisions
        for raw, token in sorted(self._value_to_token.items(), key=lambda kv: len(kv[0]), reverse=True):
            if raw in masked:
                masked = masked.replace(raw, token)
                self.redactions_count += 1

        masked = NPWP_RE.sub(lambda m: self._get_or_create_token("TAX", m.group(0)), masked)
        masked = BANK_ACCT_RE.sub(lambda m: self._get_or_create_token("ACCT", m.group(0)), masked)
        masked = CONTRACT_REF_RE.sub(lambda m: self._get_or_create_token("CONTRACT", m.group(0)), masked)
        masked = EMAIL_RE.sub(lambda m: self._get_or_create_token("EMAIL", m.group(0)), masked)
        masked = PHONE_RE.sub(lambda m: self._get_or_create_token("PHONE", m.group(0)), masked)
        return masked

    def mask_payload(self, payload: Any) -> Any:
        """Deep-clone and strip/tokenize L3 classified fields from any structured payload before LLM."""
        cloned = copy.deepcopy(payload)
        return self._walk_mask(cloned)

    def _walk_mask(self, obj: Any) -> Any:
        if isinstance(obj, dict):
            result: Dict[str, Any] = {}
            for k, v in obj.items():
                key_low = k.lower()
                if key_low in ("encrypted_contract_ref", "encrypted_bank_acct_ref"):
                    # Drop ciphertext fields completely from LLM context
                    self.redactions_count += 1
                    continue
                if key_low in ("buyer_name", "company_name") and isinstance(v, str):
                    result["buyer_token"] = self._get_or_create_token("BUYER", v)
                elif key_low in ("npwp", "nitku", "buyer_tax_id", "buyer_tax_id_masked") and isinstance(v, str):
                    result["tax_token"] = self._get_or_create_token("TAX", v)
                elif key_low in ("bank_account", "contract_ref") and isinstance(v, str):
                    result[f"{key_low}_token"] = self._get_or_create_token("ACCT", v)
                else:
                    result[k] = self._walk_mask(v)
            return result
        if isinstance(obj, list):
            return [self._walk_mask(item) for item in obj]
        if isinstance(obj, str):
            return self.mask_text(obj)
        return obj

    def rehydrate_text(self, text: str) -> str:
        """Restore local display names after receiving LLM output (strictly inside trusted boundary)."""
        restored = text
        for token, raw in self._token_to_value.items():
            restored = restored.replace(token, raw)
        return restored

    def verify_no_leakage(self, serialized_outbound: str) -> Tuple[bool, List[str]]:
        """Outbound scanner guaranteeing zero registered secrets or raw NPWP/emails leave the boundary."""
        leaks: List[str] = []
        for raw in self._value_to_token:
            if len(raw) >= 4 and raw in serialized_outbound:
                leaks.append(f"REGISTERED_ENTITY_LEAK:{raw[:4]}***")
        if NPWP_RE.search(serialized_outbound):
            leaks.append("RAW_NPWP_PATTERN_LEAK")
        if EMAIL_RE.search(serialized_outbound):
            leaks.append("RAW_EMAIL_PATTERN_LEAK")
        return (len(leaks) == 0), leaks
