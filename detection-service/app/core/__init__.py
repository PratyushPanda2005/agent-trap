"""Core configuration, redaction, logging, classification, scoring, and explanation modules."""

from app.core.classifier import classify_threats, deduplicate_findings
from app.core.config import settings
from app.core.engine import ThreatAssessment, assess_findings
from app.core.explainer import generate_explanation
from app.core.logging import get_logger, logger
from app.core.redaction import redact_secret, redact_text_secrets, sanitize_log_data
from app.core.scoring import SeverityLevel, calculate_risk_score, calculate_severity

__all__ = [
    "SeverityLevel",
    "ThreatAssessment",
    "assess_findings",
    "calculate_risk_score",
    "calculate_severity",
    "classify_threats",
    "deduplicate_findings",
    "generate_explanation",
    "get_logger",
    "logger",
    "redact_secret",
    "redact_text_secrets",
    "sanitize_log_data",
    "settings",
]
