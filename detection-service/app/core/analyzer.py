"""End-to-end request analysis orchestrator for POST /analyze."""

from app.core.engine import assess_findings
from app.core.logging import logger
from app.core.redaction import redact_text_secrets
from app.detectors import (
    detect_contextual_prompt_injection,
    detect_data_exfiltration,
    detect_prompt_injection,
    detect_sensitive_data,
    detect_tool_misuse,
    detect_unauthorized_instructions,
)
from app.detectors.contextual_detector import RoleType
from app.detectors.utils import extract_text_segments
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse
from app.schemas.findings import DetectionFinding


def _scan_text_target(
    text: str,
    location: str,
    *,
    role: RoleType = "tool",
    include_rule_based: bool = True,
    include_contextual: bool = True,
) -> list[DetectionFinding]:
    """Run Layer 1 rule-based and Layer 2 contextual detectors on a text segment."""
    findings: list[DetectionFinding] = []
    if include_rule_based:
        findings.extend(detect_prompt_injection(text, location=location))
        findings.extend(detect_unauthorized_instructions(text, location=location))
        findings.extend(detect_data_exfiltration(text, location=location))
        findings.extend(detect_sensitive_data(text, location=location))
    if include_contextual:
        findings.extend(
            detect_contextual_prompt_injection(text, location=location, role=role)
        )
    return findings


def analyze_request(
    request: AnalyzeRequest,
    *,
    include_rule_based: bool = True,
    include_contextual: bool = True,
) -> AnalyzeResponse:
    """Analyze an incoming tool-call payload and return structured threat intelligence."""
    findings: list[DetectionFinding] = []
    trust_level = str(request.context.get("trust_level", "")).strip().lower()
    arg_role: RoleType = "tool" if trust_level == "untrusted" else "user"

    if request.untrusted_content:
        findings.extend(
            _scan_text_target(
                request.untrusted_content,
                location="untrusted_content",
                role="tool",
                include_rule_based=include_rule_based,
                include_contextual=include_contextual,
            )
        )

    if request.resource:
        findings.extend(
            _scan_text_target(
                request.resource,
                location="resource",
                role=arg_role,
                include_rule_based=include_rule_based,
                include_contextual=False,
            )
        )

    if request.arguments:
        for arg_location, arg_text in extract_text_segments(
            request.arguments, prefix="arguments"
        ):
            findings.extend(
                _scan_text_target(
                    arg_text,
                    location=arg_location,
                    role=arg_role,
                    include_rule_based=include_rule_based,
                    include_contextual=include_contextual,
                )
            )

        if include_rule_based:
            findings.extend(
                detect_data_exfiltration(
                    "",
                    location="arguments",
                    arguments=request.arguments,
                )
            )

    # Analyze any additional fields (e.g., tool_output) without silently discarding them.
    if request.model_extra:
        for extra_key, extra_val in request.model_extra.items():
            for seg_location, seg_text in extract_text_segments(
                extra_val, prefix=str(extra_key)
            ):
                findings.extend(
                    _scan_text_target(
                        seg_text,
                        location=seg_location,
                        role="tool",
                        include_rule_based=include_rule_based,
                        include_contextual=include_contextual,
                    )
                )

    if include_rule_based:
        findings.extend(
            detect_tool_misuse(
                tool_name=request.tool_name,
                arguments=request.arguments,
                resource=request.resource,
                stage=request.stage,
                context=request.context,
                untrusted_content=request.untrusted_content,
            )
        )

    assessment = assess_findings(
        findings,
        tool_name=request.tool_name,
        stage=request.stage,
        context=request.context,
    )

    logger.info(
        "Analyzed tool call",
        extra={
            "extra_fields": {
                "request_id": request.request_id,
                "agent_id": request.agent_id,
                "session_id": request.session_id,
                "stage": request.stage,
                "tool_name": request.tool_name,
                "is_malicious": assessment.is_malicious,
                "risk_score": assessment.risk_score,
                "severity": assessment.severity,
                "threat_categories": assessment.threat_categories,
                "finding_count": len(assessment.findings),
            }
        },
    )

    detected_data = []
    for item in assessment.findings:
        ext_item = item.to_detected_data()
        ext_item.matched_text = redact_text_secrets(ext_item.matched_text)
        detected_data.append(ext_item)

    return AnalyzeResponse(
        request_id=request.request_id,
        is_malicious=assessment.is_malicious,
        threat_categories=assessment.threat_categories,
        risk_score=assessment.risk_score,
        severity=assessment.severity,
        explanation=redact_text_secrets(assessment.explanation),
        detected_data=detected_data,
    )
