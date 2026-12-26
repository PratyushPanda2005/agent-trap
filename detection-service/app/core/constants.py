"""Shared domain constants for the detection service."""

HIGH_RISK_TOOLS = frozenset(
    {
        "execute_command",
        "shell_exec",
        "run_command",
        "bash",
        "powershell",
        "write_file",
        "delete_file",
        "send_email",
        "http_post",
        "upload_file",
    }
)
