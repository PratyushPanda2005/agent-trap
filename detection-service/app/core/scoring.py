"""Centralized non-dilutive risk scoring and severity threshold mapping."""

from typing import Any, Literal

from app.core.constants import HIGH_RISK_TOOLS
from app.schemas.findings import DetectionFinding, FindingSeverity

SeverityLevel = Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"]

_SEVERITY_FLOOR: dict[FindingSeverity, int] = {
    "low": 15,
    "medium": 35,
    "high": 62,
    "critical": 82,
}

_SEVERITY_RANK: dict[FindingSeverity, int] = {
    "low": 1,
    "medium": 2,
    "high": 3,
    "critical": 4,
}


def calculate_severity(risk_score: int) -> SeverityLevel:
    """Map a 0-100 risk score to the authoritative severity level."""
    if risk_score >= 80:
        return "CRITICAL"
    if risk_score >= 60:
        return "HIGH"
    if risk_score >= 30:
        return "MEDIUM"
    return "LOW"


def calculate_risk_score(
    findings: list[DetectionFinding],
    *,
    tool_name: str | None = None,
    stage: str = "pre_execution",
    context: dict[str, Any] | None = None,
) -> int:
    """Compute a 0-100 risk score without diluting critical signals.

    The score is anchored on the highest-severity independent finding and
    augmented by distinct threat categories, distinct rules, and risk context.
    """
    if not findings:
        return 0

    highest_severity = max(
        (finding.severity for finding in findings),
        key=lambda sev: _SEVERITY_RANK[sev],
    )
    score = _SEVERITY_FLOOR[highest_severity]

    distinct_categories = {finding.category for finding in findings}
    extra_categories = max(0, len(distinct_categories) - 1)
    score += min(extra_categories * 8, 16)

    distinct_rules = {(finding.category, finding.rule_id) for finding in findings}
    extra_rules = max(0, len(distinct_rules) - len(distinct_categories))
    score += min(extra_rules * 3, 9)

    if "sensitive_data_exposure" in distinct_categories and len(distinct_categories) > 1:
        score += 4

    ctx = context or {}
    trust_level = str(ctx.get("trust_level", "")).strip().lower()
    if trust_level == "untrusted":
        score += 4

    if stage == "post_execution" and any(
        f.location.startswith("untrusted_content") for f in findings
    ):
        score += 3

    if tool_name and tool_name.strip().lower() in HIGH_RISK_TOOLS:
        score += 4

    return max(0, min(100, score))
