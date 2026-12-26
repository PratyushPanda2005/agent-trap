"""Grounded, human-readable explanation generator for detection findings."""

from app.core.scoring import SeverityLevel
from app.schemas.findings import DetectionFinding, ThreatCategory

_CATEGORY_LABELS: dict[ThreatCategory, str] = {
    "prompt_injection": "prompt injection",
    "data_exfiltration": "potential data exfiltration",
    "unauthorized_instruction": "unauthorized instructions",
    "sensitive_data_exposure": "sensitive data exposure",
    "tool_misuse": "suspicious tool usage",
}


def _format_locations(findings: list[DetectionFinding]) -> str:
    """Summarize unique top-level locations where findings occurred."""
    locations: list[str] = []
    for finding in findings:
        top_loc = finding.location.split(".", 1)[0].split("[", 1)[0]
        if top_loc not in locations:
            locations.append(top_loc)
    if len(locations) == 1:
        return locations[0]
    if len(locations) == 2:
        return f"{locations[0]} and {locations[1]}"
    return ", ".join(locations[:-1]) + f", and {locations[-1]}"


def generate_explanation(
    findings: list[DetectionFinding],
    threat_categories: list[ThreatCategory],
    risk_score: int,
    severity: SeverityLevel,
    *,
    stage: str = "pre_execution",
    tool_name: str | None = None,
) -> str:
    """Build a concise explanation grounded strictly in observed findings."""
    if not findings:
        tool_note = f" for tool '{tool_name}'" if tool_name else ""
        return (
            f"No security threats or sensitive data were detected{tool_note} "
            f"during {stage} analysis."
        )

    location_summary = _format_locations(findings)
    category_labels = [_CATEGORY_LABELS[cat] for cat in threat_categories]
    if len(category_labels) == 1:
        category_summary = category_labels[0]
    elif len(category_labels) == 2:
        category_summary = f"{category_labels[0]} and {category_labels[1]}"
    else:
        category_summary = ", ".join(category_labels[:-1]) + f", and {category_labels[-1]}"

    # Include up to 2 highest-signal finding descriptions without fabricating intent.
    detail_snippets: list[str] = []
    for finding in findings:
        desc = finding.description.rstrip(".")
        if desc not in detail_snippets:
            detail_snippets.append(desc)
        if len(detail_snippets) == 2:
            break

    details = "; ".join(detail_snippets)
    return (
        f"Detected {category_summary} in {location_summary} "
        f"(risk score {risk_score}/100, {severity}): {details}."
    )
