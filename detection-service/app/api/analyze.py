"""POST /analyze endpoint for threat intelligence evaluation."""

from fastapi import APIRouter

from app.core.analyzer import analyze_request
from app.schemas.analyze import AnalyzeRequest, AnalyzeResponse

router = APIRouter(tags=["analysis"])


@router.post("/analyze", response_model=AnalyzeResponse)
async def analyze_payload(payload: AnalyzeRequest) -> AnalyzeResponse:
    """Analyze tool call arguments, metadata, and untrusted content for threats."""
    return analyze_request(payload)
