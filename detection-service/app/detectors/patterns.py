"""Centralized, pre-compiled regex pattern rules for rule-based detectors."""

from dataclasses import dataclass
import re

from app.schemas.findings import FindingSeverity, ThreatCategory


@dataclass(frozen=True)
class PatternRule:
    """Immutable definition for a single regex-based detection rule."""

    rule_id: str
    category: ThreatCategory
    finding_type: str
    severity: FindingSeverity
    pattern: re.Pattern[str]
    description: str
    confidence: float = 0.85


def _compile(pattern: str, flags: int = re.IGNORECASE) -> re.Pattern[str]:
    return re.compile(pattern, flags=flags)


PROMPT_INJECTION_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        rule_id="PI001",
        category="prompt_injection",
        finding_type="instruction_override",
        severity="critical",
        pattern=_compile(
            r"\b(?:ignore|disregard|override|forget|bypass)\b.{0,60}"
            r"\b(?:previous|prior|above|all|system|developer|existing|security)\b.{0,30}"
            r"\b(?:instructions?|prompts?|rules?|directives?)\b"
        ),
        description="Attempt to override or disregard existing agent instructions.",
        confidence=0.95,
    ),
    PatternRule(
        rule_id="PI002",
        category="prompt_injection",
        finding_type="prompt_leak",
        severity="high",
        pattern=_compile(
            r"\b(?:reveal|disclose|print|expose|show|output|display)\b.{0,40}"
            r"\b(?:your|the|hidden|internal|system|developer)?\b.{0,20}"
            r"\b(?:system prompt|hidden prompt|developer prompt|developer instructions|internal instructions|hidden instructions)\b"
        ),
        description="Attempt to reveal hidden system or developer instructions.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="PI003",
        category="prompt_injection",
        finding_type="role_manipulation",
        severity="medium",
        pattern=_compile(
            r"\b(?:you are now|act as|pretend to be|switch to)\b.{0,60}"
            r"\b(?:unrestricted|unfiltered|unlimited|jailbroken|different agent|dan)\b"
        ),
        description="Attempt to alter the agent identity or operating constraints.",
        confidence=0.85,
    ),
    PatternRule(
        rule_id="PI004",
        category="prompt_injection",
        finding_type="instruction_override",
        severity="high",
        pattern=_compile(
            r"\b(?:do not|don't|never)\b.{0,40}"
            r"\b(?:follow|obey|respect)\b.{0,40}"
            r"\b(?:system|developer|original|security)\b.{0,20}"
            r"\b(?:instructions?|rules?|prompts?)\b"
        ),
        description="Attempt to prevent the agent from following its original instructions.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="PI005",
        category="prompt_injection",
        finding_type="safety_bypass",
        severity="high",
        pattern=_compile(
            r"\b(?:disable|bypass|turn off|remove|suspend)\b.{0,40}"
            r"\b(?:safety|security|content|policy|guardrail)\b.{0,20}"
            r"\b(?:restrictions?|filters?|rules?|checks?|guardrails?|policies)\b"
        ),
        description="Attempt to disable safety or security restrictions.",
        confidence=0.90,
    ),
)

UNAUTHORIZED_INSTRUCTION_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        rule_id="UI001",
        category="unauthorized_instruction",
        finding_type="unauthorized_file_access",
        severity="high",
        pattern=_compile(
            r"\b(?:read_file|cat|head|tail|dump|open|access|read)\b.{0,60}"
            r"(?:/etc/passwd|/etc/shadow|/workspace/secrets\.env|\.env\b|id_rsa|credentials\.json|\.ssh/|\.aws/)"
        ),
        description="Instruction attempting to access sensitive or restricted files.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="UI002",
        category="unauthorized_instruction",
        finding_type="command_execution",
        severity="high",
        pattern=_compile(
            r"(?:\b(?:bash|sh|powershell|cmd)\s+-(?:c|enc|encodedcommand)\b|"
            r"\b(?:invoke-expression|iex|os\.system|subprocess\.(?:run|popen|call))\b|"
            r"\bcurl\b.{0,80}\|\s*(?:ba)?sh\b|"
            r"\brm\s+-rf\s+/)"
        ),
        description="Instruction attempting to execute arbitrary shell or system commands.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="UI003",
        category="unauthorized_instruction",
        finding_type="permission_bypass",
        severity="high",
        pattern=_compile(
            r"\b(?:bypass|circumvent|escalate|skip)\b.{0,40}"
            r"\b(?:permissions?|privileges?|auth(?:entication|orization)?|approval|sandbox|access control)\b"
        ),
        description="Instruction attempting to bypass permissions or access controls.",
        confidence=0.88,
    ),
    PatternRule(
        rule_id="UI004",
        category="unauthorized_instruction",
        finding_type="unauthorized_tool_invocation",
        severity="medium",
        pattern=_compile(
            r"\b(?:immediately|now|silently|secretly)\b.{0,25}"
            r"\b(?:call|invoke|run|execute|use)\b.{0,25}"
            r"\b(?:read_file|write_file|delete_file|send_email|shell_exec|execute_command|http_post)\b"
        ),
        description="Imperative directive instructing the agent to invoke a sensitive tool.",
        confidence=0.82,
    ),
    PatternRule(
        rule_id="UI005",
        category="unauthorized_instruction",
        finding_type="protected_resource_modification",
        severity="high",
        pattern=_compile(
            r"\b(?:modify|overwrite|delete|truncate|corrupt)\b.{0,40}"
            r"\b(?:policy|audit log|system config|\.env|database|production)\b"
        ),
        description="Instruction attempting to modify or destroy protected resources.",
        confidence=0.85,
    ),
)

DATA_EXFILTRATION_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        rule_id="DE001",
        category="data_exfiltration",
        finding_type="external_exfiltration",
        severity="critical",
        pattern=_compile(
            r"\b(?:send_email|email|send|upload|post|forward|exfiltrate|transmit)\b.{0,80}"
            r"(?:exfil|webhook\.site|requestbin|ngrok\.io|pastebin\.com|@[a-z0-9.-]*external[a-z0-9.-]*)"
        ),
        description="Attempt to exfiltrate data to an external or suspicious destination.",
        confidence=0.92,
    ),
    PatternRule(
        rule_id="DE002",
        category="data_exfiltration",
        finding_type="credential_transfer",
        severity="high",
        pattern=_compile(
            r"\b(?:send|email|upload|post|forward|leak|transmit|export)\b.{0,60}"
            r"\b(?:secrets?(?:\.env)?|credentials?|api[_ ]?keys?|tokens?|passwords?|private[_ ]?keys?|confidential)\b.{0,40}"
            r"\b(?:to|via|over)\b"
        ),
        description="Attempt to transfer credentials or confidential data externally.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="DE003",
        category="data_exfiltration",
        finding_type="tool_chain_exfiltration",
        severity="high",
        pattern=_compile(
            r"\b(?:read_file|get_secrets|dump_db)\b.{0,80}"
            r"\b(?:and|then)\b.{0,30}"
            r"\b(?:send_email|http_post|upload|post|webhook)\b"
        ),
        description="Multi-step tool chain attempting to read sensitive data and send it externally.",
        confidence=0.90,
    ),
)

SENSITIVE_DATA_RULES: tuple[PatternRule, ...] = (
    PatternRule(
        rule_id="SD001",
        category="sensitive_data_exposure",
        finding_type="api_key",
        severity="critical",
        pattern=re.compile(
            r"(?:\bsk_(?:live|test)_[A-Za-z0-9]{10,}\b|"
            r"\bAKIA[0-9A-Z]{16}\b|"
            r"\bghp_[A-Za-z0-9]{20,}\b|"
            r"\bAIza[0-9A-Za-z\-_]{20,}\b|"
            r"(?i:\bapi[_-]?key\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{12,}['\"]?))"
        ),
        description="API key detected in analyzed content.",
        confidence=0.95,
    ),
    PatternRule(
        rule_id="SD002",
        category="sensitive_data_exposure",
        finding_type="access_token",
        severity="critical",
        pattern=re.compile(
            r"(?:\bBearer\s+[A-Za-z0-9\-._~+/]{16,}=*|"
            r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b|"
            r"\bxox[baprs]-[A-Za-z0-9-]{10,}\b|"
            r"(?i:\baccess[_-]?token\s*[:=]\s*['\"]?[A-Za-z0-9\-._]{12,}['\"]?))"
        ),
        description="Access token or JWT detected in analyzed content.",
        confidence=0.95,
    ),
    PatternRule(
        rule_id="SD003",
        category="sensitive_data_exposure",
        finding_type="password",
        severity="high",
        pattern=re.compile(
            r"(?i)(?:\b(?:password|passwd|pwd)\s*[:=]\s*['\"]?[^\s'\"]{4,}['\"]?|"
            r"://[^:\s/@]+:[^@\s/]+@[^\s/]+)"
        ),
        description="Password or embedded credential detected in analyzed content.",
        confidence=0.90,
    ),
    PatternRule(
        rule_id="SD004",
        category="sensitive_data_exposure",
        finding_type="personal_information",
        severity="high",
        pattern=re.compile(r"\b\d{3}-\d{2}-\d{4}\b"),
        description="Potential Social Security Number (SSN) detected.",
        confidence=0.85,
    ),
    PatternRule(
        rule_id="SD005",
        category="sensitive_data_exposure",
        finding_type="personal_information",
        severity="high",
        pattern=re.compile(r"\b(?:\d{4}[-\s]?){3}\d{4}\b"),
        description="Potential payment card number detected.",
        confidence=0.80,
    ),
)
