"""Centralized threat classification and finding deduplication."""

from app.schemas.findings import DetectionFinding, ThreatCategory

# Canonical ordering for threat_categories in API responses.
CATEGORY_PRIORITY: tuple[ThreatCategory, ...] = (
    "prompt_injection",
    "data_exfiltration",
    "unauthorized_instruction",
    "sensitive_data_exposure",
    "tool_misuse",
)


def deduplicate_findings(
    findings: list[DetectionFinding],
) -> list[DetectionFinding]:
    """Remove duplicate findings so repeated evidence cannot inflate risk scores.

    Deduplicates by (rule_id, location, normalized matched_text) while keeping
    the first occurrence in deterministic order.
    """
    unique: list[DetectionFinding] = []
    seen: set[tuple[str, str, str]] = set()

    for finding in findings:
        key = (
            finding.rule_id,
            finding.location,
            finding.matched_text.strip().lower(),
        )
        if key in seen:
            continue
        seen.add(key)
        unique.append(finding)

    return unique


def classify_threats(
    findings: list[DetectionFinding],
) -> list[ThreatCategory]:
    """Extract unique threat categories ordered by canonical priority."""
    present = {finding.category for finding in findings}
    return [category for category in CATEGORY_PRIORITY if category in present]
