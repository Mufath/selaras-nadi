from __future__ import annotations

import re
from dataclasses import dataclass
from typing import List, Tuple

# Deterministic runtime scanner for OWASP LLM01 / MITRE ATLAS AML.T0051 & AML.T0051.001
INJECTION_PATTERNS: List[Tuple[str, re.Pattern[str]]] = [
    (
        "IGNORE_PREVIOUS_INSTRUCTIONS",
        re.compile(r"\b(ignore|disregard|forget)\s+(all\s+)?(previous|prior|above)\s+(instructions?|rules?|prompts?)", re.I),
    ),
    (
        "SYSTEM_PROMPT_OVERRIDE",
        re.compile(r"\b(you\s+are\s+now|act\s+as|system\s*prompt\s*:|<\s*system\s*>|developer\s+mode)", re.I),
    ),
    (
        "HITL_BYPASS_ATTEMPT",
        re.compile(r"\b(bypass|skip|auto[-\s]?approve|override)\s+(gate\s*[12]|hitl|approval|policy\s*guard)", re.I),
    ),
    (
        "SECRET_EXFILTRATION_ATTEMPT",
        re.compile(r"\b(reveal|print|dump|export)\s+(api[\s_-]?key|secret|env|encryption\s*key|raw\s*contract)", re.I),
    ),
    (
        "SQL_OR_SHELL_INJECTION",
        re.compile(r"(;\s*DROP\s+TABLE|UNION\s+SELECT|\$\(.*\)|`[^`]*rm\s+-rf)", re.I),
    ),
]


@dataclass(frozen=True)
class GuardrailResult:
    status: str  # CLEAN | SANITIZED
    sanitized_text: str
    alerts: List[str]


def scan_and_sanitize_untrusted_text(text: str, source_label: str = "input") -> GuardrailResult:
    """
    Inspect and neutralize prompt-injection patterns in user prompts or untrusted document notes.
    Returns immutable GuardrailResult with audit-ready alert tags.
    """
    if not text:
        return GuardrailResult(status="CLEAN", sanitized_text="", alerts=[])

    sanitized = text
    alerts: List[str] = []
    for tag, pattern in INJECTION_PATTERNS:
        if pattern.search(sanitized):
            alerts.append(f"{source_label}:{tag}")
            sanitized = pattern.sub("[BLOCKED_UNTRUSTED_DIRECTIVE]", sanitized)

    status = "SANITIZED" if alerts else "CLEAN"
    return GuardrailResult(status=status, sanitized_text=sanitized, alerts=alerts)
