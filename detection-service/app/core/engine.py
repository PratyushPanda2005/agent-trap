"""Centralized threat assessment combining classification, scoring, and explanation."""

from dataclasses import dataclass
from typing import Any

from app.core.classifier import classify_threats, deduplicate_findings
from app.core.explainer import generate_explanation
from app.core.scoring import SeverityLevel, calculate_risk_score, calculate_severity
from app.schemas.findings import DetectionFinding, ThreatCategory


@dataclass(frozen=True)
class ThreatAssessment:
    """Aggregated detection intelligence result (never includes policy decisions)."""

    is_malicious: bool
    threat_categories: list[ThreatCategory]
    risk_score: int
    severity: SeverityLevel
    explanation: str
    findings: list[DetectionFinding]


def assess_findings(
    findings: list[DetectionFinding],
    *,
    tool_name: str | None = None,
    stage: str = "pre_execution",
    context: dict[str, Any] | None = None,
) -> ThreatAssessment:
    """Deduplicate findings, classify threats, score risk, and explain results."""
    unique_findings = deduplicate_findings(findings)
    categories = classify_threats(unique_findings)
    risk_score = calculate_risk_score(
        unique_findings,
        tool_name=tool_name,
        stage=stage,
        context=context,
    )
    severity = calculate_severity(risk_score)
    is_malicious = risk_score >= 30
    explanation = generate_explanation(
        unique_findings,
        categories,
        risk_score,
        severity,
        stage=stage,
        tool_name=tool_name,
    )

    return ThreatAssessment(
        is_malicious=is_malicious,
        threat_categories=categories,
        risk_score=risk_score,
        severity=severity,
        explanation=explanation,
        findings=unique_findings,
    )
