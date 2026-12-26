"""Rule-based and contextual detector modules for AgentTrap."""

from app.detectors.contextual_detector import (
    ContextualDetector,
    contextual_detector,
    detect_contextual_prompt_injection,
)
from app.detectors.data_exfiltration import detect_data_exfiltration
from app.detectors.malicious_instruction import detect_unauthorized_instructions
from app.detectors.prompt_injection import detect_prompt_injection
from app.detectors.sensitive_data import detect_sensitive_data
from app.detectors.tool_misuse import detect_tool_misuse

__all__ = [
    "ContextualDetector",
    "contextual_detector",
    "detect_contextual_prompt_injection",
    "detect_data_exfiltration",
    "detect_prompt_injection",
    "detect_sensitive_data",
    "detect_tool_misuse",
    "detect_unauthorized_instructions",
]
