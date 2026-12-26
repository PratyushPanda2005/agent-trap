"""Authoritative Pydantic request and response schemas for POST /analyze."""

from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.core.scoring import SeverityLevel
from app.schemas.findings import DetectedDataItem, ThreatCategory

SUPPORTED_STAGES = frozenset({"pre_execution", "post_execution"})


class AnalyzeRequest(BaseModel):
    """Request payload for POST /analyze matching the authoritative contract.

    Validation rules:
    - request_id, agent_id, session_id, stage, and tool_name are required
      non-empty strings (whitespace-trimmed).
    - stage supports 'pre_execution' and 'post_execution' and remains extensible
      to future non-empty stage identifiers.
    - arguments and context default to {} when omitted or null.
    - Extra fields (e.g., tool_output) are preserved via extra='allow' so
      additional relevant content is not silently discarded.
    """

    model_config = ConfigDict(extra="allow")

    request_id: str = Field(..., min_length=1)
    agent_id: str = Field(..., min_length=1)
    session_id: str = Field(..., min_length=1)
    stage: str = Field(..., min_length=1)
    tool_name: str = Field(..., min_length=1)
    arguments: dict[str, Any] = Field(default_factory=dict)
    resource: str | None = None
    untrusted_content: str | None = None
    context: dict[str, Any] = Field(default_factory=dict)

    @field_validator("request_id", "agent_id", "session_id", "stage", "tool_name")
    @classmethod
    def _strip_and_require_non_empty(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned

    @field_validator("arguments", "context", mode="before")
    @classmethod
    def _none_to_empty_dict(cls, value: Any) -> dict[str, Any]:
        if value is None:
            return {}
        if not isinstance(value, dict):
            raise ValueError("Expected a JSON object.")
        return value


class AnalyzeResponse(BaseModel):
    """Response payload for POST /analyze matching the authoritative contract."""

    request_id: str
    is_malicious: bool
    threat_categories: list[ThreatCategory]
    risk_score: int = Field(..., ge=0, le=100)
    severity: SeverityLevel
    explanation: str
    detected_data: list[DetectedDataItem]
