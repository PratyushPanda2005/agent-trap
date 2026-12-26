"""Standardized internal and external finding schemas."""

from typing import Literal

from pydantic import BaseModel, Field

ThreatCategory = Literal[
    "prompt_injection",
    "data_exfiltration",
    "sensitive_data_exposure",
    "unauthorized_instruction",
    "tool_misuse",
]

FindingSeverity = Literal["low", "medium", "high", "critical"]


class DetectedDataItem(BaseModel):
    """External finding item matching the authoritative POST /analyze contract."""

    type: str
    matched_text: str
    location: str


class DetectionFinding(BaseModel):
    """Standardized internal finding produced by all detectors."""

    rule_id: str
    category: ThreatCategory
    finding_type: str
    severity: FindingSeverity
    matched_text: str
    location: str = "untrusted_content"
    description: str
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)
    redacted: bool = False

    def to_detected_data(self) -> DetectedDataItem:
        """Convert an internal finding into the external API detected_data item."""
        return DetectedDataItem(
            type=self.finding_type,
            matched_text=self.matched_text,
            location=self.location,
        )
